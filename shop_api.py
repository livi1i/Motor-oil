import datetime as dt
import functools
import hashlib
import hmac
import json
import logging
import math
import os
import pathlib
import re
import secrets
import smtplib
import sqlite3
import ssl
import time
from contextlib import closing, contextmanager
from email.message import EmailMessage
from html import escape
from http.cookies import SimpleCookie
from urllib.parse import urlencode, urlsplit

ROOT = pathlib.Path(__file__).resolve().parent
DATA = ROOT / 'public' / 'data'
MSK = dt.timezone(dt.timedelta(hours=3))
PENDING = 'Заказ получен'
CONFIRMED = 'Подтверждён'
ORDER_OUTCOMES = {'confirm': CONFIRMED, 'declined': 'Отклонён', 'delivered': 'Доставлен'}
CONSENT_VERSION = '2026-12-08'
DELIVERY_CONSENT_VERSION = 'delivery-v1'
DB = pathlib.Path(os.environ.get('MOTOR_SHOP_DB', str(pathlib.Path(os.environ.get('LOCALAPPDATA', pathlib.Path.home())) / 'MotorPskov' / 'shop.sqlite3')))

@contextmanager
def connect():
    DB.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(DB, timeout=10)) as conn, conn:
        conn.row_factory = sqlite3.Row
        yield conn

def setup():
    with connect() as db:
        db.executescript('''
        CREATE TABLE IF NOT EXISTS accounts (id INTEGER PRIMARY KEY, login TEXT UNIQUE, email TEXT UNIQUE, phone TEXT UNIQUE, password TEXT, role TEXT DEFAULT 'customer');
        CREATE TABLE IF NOT EXISTS registration_consents (account INTEGER PRIMARY KEY, version TEXT NOT NULL, accepted_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, account INTEGER, expires INTEGER);
        CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, customer INTEGER NOT NULL, request_id TEXT NOT NULL, created TEXT, details TEXT, UNIQUE(customer, request_id));
        CREATE TABLE IF NOT EXISTS events (day TEXT, visitor TEXT, views INTEGER DEFAULT 0, products INTEGER DEFAULT 0, clicks INTEGER DEFAULT 0, PRIMARY KEY(day, visitor));
        CREATE TABLE IF NOT EXISTS attempts (actor TEXT PRIMARY KEY, window INTEGER, count INTEGER);
        CREATE TABLE IF NOT EXISTS privacy_queue (
          kind TEXT NOT NULL, target TEXT NOT NULL, due TEXT NOT NULL,
          PRIMARY KEY(kind, target)
        );
        CREATE TABLE IF NOT EXISTS privacy_log (
          kind TEXT NOT NULL, target TEXT NOT NULL, removed_at TEXT NOT NULL
        );
        ''')

def password_hash(password, salt=None):
    salt = salt or secrets.token_hex(16)
    return salt + ':' + hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1).hex()

def credentials(obj):
    login = field(obj, 'login', 32).lower()
    email = field(obj, 'email', 200).lower()
    phone = normalize_phone(field(obj, 'phone', 24))
    password = field(obj, 'password', 128, trim=False)
    if not re.fullmatch(r'[\w.-]{3,32}', login) or not re.fullmatch(r'[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+', email) or len(password) < 10:
        raise ValueError('Укажите логин от 3 символов, корректную почту и пароль от 10 символов.')
    return login, email, phone, password_hash(password)

def field(obj, key, limit, trim=True):
    val = obj.get(key)
    if not isinstance(val, str) or not val.strip() or len(val) > limit:
        raise ValueError('Проверьте заполнение полей.')
    return val.strip() if trim else val

def normalize_phone(value):
    phone = re.sub(r'\D', '', value)
    if re.fullmatch(r'[78][3489]\d{9}', phone) and len(set(phone[1:])) > 2:
        return '+7' + phone[1:]
    raise ValueError('Укажите корректный российский номер телефона в формате +7 (___) ___-__-__.')

def provision():
    import getpass
    setup()
    entry = dict(login=input('Логин: '), email=input('Почта: '), phone=input('Телефон: '), password=getpass.getpass('Пароль: '))
    with connect() as db:
        db.execute("INSERT INTO accounts(login,email,phone,password,role) VALUES(?,?,?,?,'owner')", credentials(entry))

@functools.lru_cache(maxsize=1)
def catalogue():
    items = {}
    for feed in ('inventory-catalogue.json', 'oils-catalogue.json'):
        for item in json.loads((DATA / feed).read_text(encoding='utf8'))['items']:
            items[item['id']] = item
    return items

@functools.lru_cache(maxsize=1)
def zone():
    geo = json.loads((DATA/'delivery-zone.json').read_text(encoding='utf8'))
    return geo['coordinates'] if geo['type']=='MultiPolygon' else [geo['coordinates']]

def ring_contains(lon, lat, ring):
    inside = False
    for (a,b),(c,d) in zip(ring, ring[1:]):
        if (b>lat)!=(d>lat) and lon < a+(c-a)*(lat-b)/(d-b):
            inside = not inside
    return inside

def in_pskov(lat, lon):
    return any(ring_contains(lon,lat,rings[0]) and not any(ring_contains(lon,lat,r) for r in rings[1:]) for rings in zone())


def address_key(value):
    value = value.casefold().replace('ё', 'е')
    value = re.sub(r'\b(?:корпус|корп|к)\.?\s*(?=\d)', 'к', value)
    value = re.sub(r'\b(?:строение|стр)\.?\s*(?=\d)', 'с', value)
    value = re.sub(r'\b(?:улица|ул|проспект|просп|переулок|пер|проезд|площадь|пл|набережная|наб|шоссе|дом|д)\b', '', value)
    value = re.sub(r'[\s,.]+', '', value)
    return re.sub(r'(?<=\d)[abcehkmoptx](?=\d|[а-я]|$)', lambda m: m[0].translate(str.maketrans('abcehkmoptx', 'авсенкмортх')), value)


@functools.lru_cache(maxsize=1)
def osm_address_rows():
    source = ROOT / 'data' / 'delivery-addresses-osm.json'
    return json.loads(source.read_text(encoding='utf-8'))['records']


@functools.lru_cache(maxsize=1)
def osm_address_index():
    index = {}
    for row in osm_address_rows():
        _, street, house, _, _, _ = row
        index.setdefault(address_key(f'{street} {house}'), []).append(row)
    return index


@functools.lru_cache(maxsize=1)
def pskov_corner_address_index():
    index = {}
    for row in osm_address_rows():
        _, street, house, lat, lon, _ = row
        if re.fullmatch(r'\d+/\d+[а-яa-z]?', house, re.I) and in_pskov(lat, lon):
            number = house.split('/', 1)[0]
            index.setdefault(address_key(f'{street} {number}'), []).append(row)
    return index


def find_delivery_address(query):
    parts = [part.strip() for part in query.split(',') if part.strip()]
    parts = [part for part in parts if not re.match(r'^(?:кв(?:артира)?|офис|подъезд|этаж)\b', part, re.I)]
    if not parts:
        return None
    parts[0] = re.sub(r'^\s*(?:г(?:ород)?\.?\s+)?псков\b\s*', '', parts[0], flags=re.I)
    parts = [part for part in parts if part]
    key = address_key(' '.join(parts))
    # Colloquial street names are accepted only in the Pskov search.
    key = re.sub(r'^кузбасская(?=\d)', 'кузбасскойдивизии', key)
    candidates = osm_address_index().get(key, ())
    matches = [
        ('Псков', street, house, lat, lon, building)
        for _, street, house, lat, lon, building in candidates if in_pskov(lat, lon)
    ]
    if not matches:
        corners = pskov_corner_address_index().get(key, ())
        # A short house number can resolve to a corner address only if unique.
        if len({address_key(row[2]) for row in corners}) == 1:
            matches = [('Псков', street, house, lat, lon, building)
                       for _, street, house, lat, lon, building in corners]
    if not matches and len(parts) > 1:
        locality = re.sub(r'^(?:деревня|пос[её]лок|село|д\.|п\.)\s*', '', parts[0], flags=re.I).casefold().replace('ё', 'е')
        candidates = osm_address_index().get(address_key(' '.join(parts[1:])), ())
        matches = [
            (city, street, house, lat, lon, building)
            for city, street, house, lat, lon, building in candidates
            if city.casefold().replace('ё', 'е') == locality and not in_pskov(lat, lon)
        ]
    if not matches:
        return None
    buildings = [match for match in matches if match[-1]]
    matches = buildings or matches
    city, street, house, lat, lon, _ = matches[0]
    # A building and its address node may both be present. Reject distant duplicates.
    if any((lat-y)**2 + ((lon-x)*0.53)**2 > 0.00055**2 for _, _, _, y, x, _ in matches[1:]):
        return None
    return dict(address=f'{city}, {street}, {house}', lat=lat, lon=lon)


def delivery_coords(obj):
    lat,lon = float(obj.get('lat','nan')),float(obj.get('lon','nan'))
    if not (56.5 <= lat <= 58.8 and 26.4 <= lon <= 30.0):
        raise ValueError('Поставьте точку на карте Пскова или окрестностей.')
    return lat,lon


def address_for_point(obj):
    lat, lon = delivery_coords(obj)
    north = 111195
    east = north * math.cos(math.radians(lat))
    nearby = {}
    for city, street, house, y, x, _ in osm_address_rows():
        if abs(y-lat) > 35 / north or abs(x-lon) > 35 / east:
            continue
        distance = math.hypot((y-lat)*north, (x-lon)*east)
        if distance > 35:
            continue
        locality = 'Псков' if in_pskov(y, x) else city
        if not locality:
            continue
        key = (locality.casefold(), address_key(f'{street} {house}'))
        previous = nearby.get(key)
        if previous is None or distance < previous[0]:
            nearby[key] = (distance, f'{locality}, {street}, {house}')
    matches = sorted(nearby.values())
    if not matches or (len(matches) > 1 and matches[1][0] - matches[0][0] < 5):
        return None
    return matches[0][1]


def delivery(obj):
    lat,lon = delivery_coords(obj)
    if in_pskov(lat, lon):
        return dict(delivery=300, kilometers=0, inCity=True)
    scale = 111.195 * math.cos(math.radians(lat))
    distance = math.inf
    for polygon in zone():
        ring = polygon[0]
        for (a,b),(c,d) in zip(ring,ring[1:]):
            x,y = (a-lon)*scale,(b-lat)*111.195
            dx,dy = (c-a)*scale,(d-b)*111.195
            denom = dx*dx+dy*dy
            t = max(0,min(1,-(x*dx+y*dy)/denom)) if denom else 0
            distance = min(distance, math.hypot(x+t*dx,y+t*dy))
    km = math.ceil(distance)
    return dict(delivery=350+20*km,kilometers=km,inCity=False)

def product(obj):
    sku = field(obj,'product',80)
    available = delivery_stock()
    item = catalogue().get(sku)
    if not available.get(sku) or not item or (item.get('price_rub') or 0) <= 0:
        raise ValueError('Доставка для этого товара пока недоступна.')
    return item


@functools.lru_cache(maxsize=1)
def delivery_stock():
    return json.loads((DATA/'delivery-stock.json').read_text(encoding='utf8'))

def cookie_value(handler, name):
    cookie = SimpleCookie(handler.headers.get('Cookie',''))
    return cookie[name].value if name in cookie else ''

def set_cookie(handler, name, value, age):
    secure = '; Secure' if os.environ.get('MOTOR_SECURE_COOKIE')=='1' or handler.headers.get('Host') in ('motor-pskov.ru', 'www.motor-pskov.ru') else ''
    return f'{name}={value}; Path=/; Max-Age={age}; HttpOnly; SameSite=Lax{secure}'


def allow_post(handler):
    host = handler.headers.get('Host', '')
    scheme = 'http' if re.fullmatch(r'(?:localhost|127\.0\.0\.1)(?::\d+)?', host) else 'https'
    if not host or handler.headers.get('Sec-Fetch-Site') in ('cross-site', 'same-site'):
        raise PermissionError()
    if handler.headers.get('Origin') != f'{scheme}://{host}':
        raise PermissionError()


class RateLimited(Exception):
    pass


def limit_attempts(db, actor, window, limit):
    db.execute('''INSERT INTO attempts VALUES(?,?,1)
        ON CONFLICT(actor) DO UPDATE SET count=CASE WHEN window=excluded.window THEN min(count+1, ?) ELSE 1 END,
        window=excluded.window''', (actor, window, limit+1))
    count = db.execute('SELECT count FROM attempts WHERE actor=?', (actor,)).fetchone()[0]
    db.commit()
    if count > limit:
        raise RateLimited()


ORDER_MAILBOX = 'motor.pskov@yandex.ru'

def rubles(amount):
    return f'{amount:,.2f}'.replace(',', ' ').replace('.', ',') + ' ₽'

def notify_owner_of_order(order):
    password = os.environ.get('MOTOR_ORDER_SMTP_PASSWORD')
    sender = os.environ.get('MOTOR_ORDER_SMTP_SENDER')
    if not password or not sender:
        return
    recipient = os.environ.get('MOTOR_ORDER_MAIL_RECIPIENT', ORDER_MAILBOX)
    try:
        when = dt.datetime.fromisoformat(order['when']).astimezone(MSK)
        message = EmailMessage()
        message['From'] = sender
        message['To'] = recipient
        message['Subject'] = f"Мотор — новая заявка на доставку № {order['id']}"
        order_url = 'https://motor-pskov.ru/avtotovary/?' + urlencode({'order': order['id']})
        summary = (
            f"Заказ № {order['id']}\n"
            f"Товар — {order['product']}\n"
            f"ФИО получателя — {order['name']}\n"
            f"Телефон — {order['phone']}\n"
            f"Адрес — {order['address']}\n"
            f"Дата и время доставки — {when:%d.%m.%Y в %H:%M} МСК\n\n"
            f"Стоимость товара — {rubles(order['price'])}\n"
            f"Стоимость доставки — {rubles(order['delivery'])}\n"
            f"Итого — {rubles(order['total'])}"
        )
        message.set_content(f'{summary}\n\nПосмотреть заказ: {order_url}\n')
        summary_html = escape(summary).replace('\n', '<br>')
        message.add_alternative(
            '<html lang="ru"><body style="font:16px Arial,sans-serif;line-height:1.55">'
            f'<p>{summary_html}</p>'
            f'<p><a href="{escape(order_url)}" style="display:inline-block;background:#b51c2b;'
            'color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">'
            'Посмотреть заказ</a></p></body></html>', subtype='html'
        )
        with smtplib.SMTP_SSL('smtp.timeweb.ru', 465, timeout=5,
                              context=ssl.create_default_context()) as mail:
            mail.login(sender, password)
            mail.send_message(message)
    except (OSError, smtplib.SMTPException, ValueError) as error:
        logging.warning('Order notification failed for %s (%s)', order['id'], type(error).__name__)

def api(handler):
    cookies = []
    new_orders = []
    code = 200
    try:
        path = urlsplit(handler.path).path
        if handler.command == 'POST':
            allow_post(handler)
            size = int(handler.headers.get('Content-Length',0))
            if handler.headers.get_content_type() != 'application/json' or not 1<=size<=8192:
                raise ValueError('Некорректный запрос.')
            obj = json.loads(handler.rfile.read(size))
            if not isinstance(obj,dict):
                raise ValueError('Некорректный запрос.')
        else:
            obj = {}
        with connect() as db:
            payload = dispatch(handler,path,obj,db,cookies,new_orders)
    except PermissionError:
        code,payload = 403,{'error':'Войдите в аккаунт, чтобы продолжить.'}
    except RateLimited:
        code,payload = 429,{'error':'Слишком много попыток. Попробуйте через несколько минут.'}
    except (ValueError,TypeError) as error:
        code,payload = 400,{'error':str(error) if isinstance(error,ValueError) and type(error) != json.JSONDecodeError else 'Проверьте данные.'}
    except sqlite3.IntegrityError:
        code,payload = 409,{'error':'Логин, почта или телефон уже используются.'}
    except LookupError:
        code,payload = 404,{'error':'Раздел недоступен.'}
    except Exception:
        logging.exception('Shop API request failed')
        code,payload = 500,{'error':'Сервис временно недоступен. Попробуйте позже.'}
    raw = json.dumps(payload,ensure_ascii=False).encode()
    handler.send_response(code)
    handler.send_header('Content-Type','application/json; charset=utf-8')
    handler.send_header('Cache-Control','no-store')
    handler.send_header('X-Content-Type-Options','nosniff')
    handler.send_header('X-Frame-Options','DENY')
    if code == 429:
        handler.send_header('Retry-After', '900')
    handler.send_header('Content-Length',str(len(raw)))
    for cookie in cookies:
        handler.send_header('Set-Cookie',cookie)
    handler.end_headers()
    try:
        handler.wfile.write(raw)
    finally:
        if code == 200 and new_orders:
            notify_owner_of_order(new_orders[0])

def dispatch(handler,path,obj,db,cookies,new_orders):
    post = handler.command == 'POST'
    raw_token = cookie_value(handler,'motor_session')
    token = hashlib.sha256(raw_token.encode()).hexdigest()
    now = dt.datetime.now(MSK)
    user = db.execute('SELECT accounts.id,login,email,phone,role FROM sessions JOIN accounts ON accounts.id=sessions.account WHERE token=? AND expires>?',(token,int(time.time()))).fetchone()
    if not post and path=='/api/shop/maps':
        return {'key': os.environ.get('MOTOR_YANDEX_MAPS_KEY', ''), 'suggest': os.environ.get('MOTOR_YANDEX_SUGGEST_KEY', '')}
    if not post and path=='/api/shop/me':
        return {'user':dict(user) if user else None}
    if post and path in ('/api/shop/register','/api/shop/login'):
        window = int(time.time())//900
        actor = handler.client_address[0]
        db.execute('DELETE FROM attempts WHERE window < ?', (window-1,))
        limit_attempts(db, actor, window, 25)
        if path.endswith('/register'):
            if obj.get('consent') != CONSENT_VERSION:
                raise ValueError('Подтвердите согласие на обработку персональных данных.')
            uid = db.execute("INSERT INTO accounts(login,email,phone,password,role) VALUES(?,?,?,?,'customer')",credentials(obj)).lastrowid
            db.execute('INSERT INTO registration_consents VALUES(?,?,?)', (uid, CONSENT_VERSION, now.isoformat()))
        else:
            login = field(obj,'login',200).lower()
            password = field(obj,'password',128,trim=False)
            try:
                phone = normalize_phone(login)
            except ValueError:
                phone = ''
            record = db.execute('SELECT id,password FROM accounts WHERE login=? OR email=? OR phone=?',(login,login,phone)).fetchone()
            if record:
                account_actor = f"account:{record['id']}"
                limit_attempts(db, account_actor, window, 12)
            expected = record['password'] if record else '00'*16+':'+'0'*128
            if not hmac.compare_digest(expected,password_hash(password,expected.split(':')[0])):
                raise ValueError('Проверьте логин и пароль.')
            uid = record['id']
            if db.execute("SELECT 1 FROM privacy_queue WHERE kind='account' AND target=?", (str(uid),)).fetchone():
                raise ValueError('Этот личный кабинет закрыт.')
            db.execute('DELETE FROM attempts WHERE actor=?', (account_actor,))
        new = secrets.token_urlsafe(32)
        db.execute('DELETE FROM sessions WHERE token=? OR expires<=?',(token,int(time.time())))
        db.execute('INSERT INTO sessions VALUES(?,?,?)',(hashlib.sha256(new.encode()).hexdigest(),uid,int(time.time())+604800))
        cookies.append(set_cookie(handler,'motor_session',new,604800))
        return {'user':dict(db.execute('SELECT id,login,email,phone,role FROM accounts WHERE id=?',(uid,)).fetchone())}
    if post and path=='/api/shop/logout':
        db.execute('DELETE FROM sessions WHERE token=?',(token,))
        cookies.append(set_cookie(handler,'motor_session','',0))
        return {}
    if post and path=='/api/shop/disable-analytics':
        visitor = cookie_value(handler,'motor_visit')
        if visitor:
            db.execute('DELETE FROM events WHERE visitor=?', (visitor,))
        cookies.append(set_cookie(handler,'motor_visit','',0))
        return {}
    if post and path=='/api/shop/event':
        column = {'view':'views','product':'products','action':'clicks'}.get(obj.get('kind'))
        if not column:
            raise ValueError('Неизвестное событие.')
        visitor = cookie_value(handler,'motor_visit')
        if not re.fullmatch(r'[A-Za-z0-9_-]{22}',visitor):
            visitor = secrets.token_urlsafe(16)
            cookies.append(set_cookie(handler,'motor_visit',visitor,604800))
        db.execute(f'INSERT INTO events(day,visitor,{column}) VALUES(?,?,1) ON CONFLICT(day,visitor) DO UPDATE SET {column}={column}+1',(now.date().isoformat(),visitor))
        return {}
    if post and path=='/api/shop/quote':
        item = product(obj)
        return {**delivery(obj),'price':item['price_rub']}
    if post and path=='/api/shop/address':
        return {'match': find_delivery_address(field(obj, 'query', 260))}
    if post and path=='/api/shop/address-at-point':
        return {'address': address_for_point(obj)}
    if post and path=='/api/shop/order':
        if not user or user['role']!='customer':
            raise PermissionError()
        request_id=field(obj,'requestId',80)
        db.execute('BEGIN IMMEDIATE')
        if not db.execute('SELECT 1 FROM sessions WHERE token=? AND account=? AND expires>?', (token, user['id'], int(time.time()))).fetchone():
            raise PermissionError()
        existing=db.execute('SELECT id,created,details FROM orders WHERE customer=? AND request_id=?',(user['id'],request_id)).fetchone()
        if existing:
            return dict(id=existing['id'],created=existing['created'],**json.loads(existing['details']))
        if obj.get('deliveryConsent') != DELIVERY_CONSENT_VERSION:
            raise ValueError('Подтвердите согласие на обработку персональных данных для доставки.')
        item = product(obj)
        when = dt.datetime.strptime(field(obj,'when',16),'%Y-%m-%dT%H:%M').replace(tzinfo=MSK)
        if when < now+dt.timedelta(hours=1) or not 0 <= (when.date()-now.date()).days < 7:
            raise ValueError('Выберите доставку на ближайшие 7 дней, не раньше чем через час по времени Пскова.')
        if not dt.time(10) <= when.time() <= dt.time(19):
            raise ValueError('Выберите время доставки с 10:00 до 19:00 МСК.')
        quote = delivery(obj)
        price = item['price_rub']
        order = dict(product=item['name'],productId=item['id'],price=price,**quote,total=round(price+quote['delivery'],2), status=PENDING,
                     name=field(obj,'name',150), phone=normalize_phone(field(obj,'phone',24)), address=field(obj,'address',260),
                     lat=float(obj['lat']),lon=float(obj['lon']),when=when.isoformat(),
                     deliveryConsentVersion=DELIVERY_CONSENT_VERSION)
        oid = secrets.token_hex(6).upper()
        created = now.isoformat()
        db.execute('INSERT INTO orders VALUES(?,?,?,?,?)',(oid,user['id'],request_id,created,json.dumps(order,ensure_ascii=False)))
        result = dict(id=oid,created=created,**order)
        new_orders.append(result)
        return result
    if post and path=='/api/shop/repeat-order':
        if not user or user['role'] != 'customer':
            raise PermissionError()
        row = db.execute('SELECT details FROM orders WHERE id=? AND customer=?',
                         (field(obj, 'id', 80), user['id'])).fetchone()
        if row is None:
            raise LookupError()
        order = json.loads(row['details'])
        sku = order.get('productId')
        if not sku:
            matches = [item['id'] for item in catalogue().values() if item['name'] == order['product']]
            if len(matches) != 1:
                raise ValueError('Откройте каталог, чтобы выбрать этот товар заново.')
            sku = matches[0]
        item = product({'product': sku})
        return {'id': item['id'], 'name': item['name'], 'price_rub': item['price_rub']}
    if post and path=='/api/shop/order-status':
        if not user or user['role']!='owner':
            raise PermissionError()
        oid = field(obj,'id',80)
        action = field(obj,'action',16)
        outcome = ORDER_OUTCOMES.get(action)
        if outcome is None:
            raise ValueError('Выберите действие с заказом.')
        db.execute('BEGIN IMMEDIATE')
        row = db.execute('SELECT details FROM orders WHERE id=?',(oid,)).fetchone()
        if row is None:
            raise LookupError()
        details = json.loads(row['details'])
        if details['status'] == outcome:
            return {'id':oid,'status':outcome}
        status = details['status']
        allowed = {
            PENDING: {'confirm', 'declined'},
            'Ожидает оплаты': {'confirm', 'declined'},
            CONFIRMED: {'delivered', 'declined'},
        }
        if action not in allowed.get(status, ()):
            raise ValueError('Статус заказа изменился. Обновите список.')
        details['status'] = outcome
        details['statusUpdatedAt'] = now.isoformat()
        db.execute('UPDATE orders SET details=? WHERE id=?',(json.dumps(details,ensure_ascii=False),oid))
        return {'id':oid,'status':outcome}
    if not post and path=='/api/shop/orders':
        if not user or user['role'] not in ('customer', 'owner'):
            raise PermissionError()
        rows = db.execute('SELECT id,created,details FROM orders ORDER BY created DESC') if user['role']=='owner' else db.execute('SELECT id,created,details FROM orders WHERE customer=? ORDER BY created DESC',(user['id'],))
        return {'orders':[dict(id=r['id'],created=r['created'],**json.loads(r['details'])) for r in rows]}
    if not post and path=='/api/shop/stats':
        if not user or user['role']!='owner':
            raise PermissionError()
        since=(now.date()-dt.timedelta(days=6)).isoformat()
        series=[dict(r) for r in db.execute('SELECT day,COUNT(*) AS visitors,SUM(views) AS views,SUM(products) AS products,SUM(clicks) AS clicks FROM events WHERE day>=? GROUP BY day ORDER BY day',(since,))]
        unique=db.execute('SELECT COUNT(DISTINCT visitor) FROM events WHERE day>=?',(since,)).fetchone()[0]
        return dict(series=series,unique=unique)
    raise LookupError()

if __name__=='__main__':
    provision()
