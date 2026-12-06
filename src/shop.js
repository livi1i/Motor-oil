import { mountCategoryMenu } from './category-menu.js';
const header = document.querySelector('.header-contact');
const pagesPreview = location.hostname.endsWith('.github.io');
const money = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 });
const dates = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Moscow' });

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

async function api(path, body) {
  const response = await fetch('./api/shop/' + path, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const result = await response.json().catch(() => null);
  if (!result) throw new Error('Сервис заказов недоступен. Попробуйте позже.');
  if (!response.ok) throw new Error(result.error);
  return result;
}

const cookiePreferenceKey = 'motor-cookie-choice-v1';
let cookiePreference;
try { cookiePreference = localStorage.getItem(cookiePreferenceKey); } catch {}
let events = Promise.resolve();
function track(kind) {
  if (pagesPreview || cookiePreference !== "analytics") return;
  events = events.then(() => cookiePreference === 'analytics' && api('event', { kind })).catch(() => {});
}

function dialog(id) {
  const box = el('dialog', '', 'oil-dialog shop-dialog');
  box.setAttribute('aria-labelledby', id);
  const closeForm = el('form', '', 'dialog-dismiss');
  closeForm.method = 'dialog';
  const close = el('button', '×', 'oil-dialog-close');
  close.setAttribute('aria-label', 'Закрыть окно');
  closeForm.append(close);
  const content = el('div', '', 'shop-dialog-content');
  box.append(closeForm, content);
  document.body.append(box);
  return { box, content, id };
}

function heading(view, title) {
  const node = el('h2', title);
  node.id = view.id;
  view.content.replaceChildren(node);
}

function button(text, fn, primary = false) {
  const node = el('button', text, primary ? 'shop-button shop-primary' : 'shop-button');
  node.type = 'button';
  node.addEventListener('click', fn);
  return node;
}

function input(form, name, title, type = 'text', autocomplete = '') {
  const label = el('label', title);
  const field = el('input');
  field.type = type;
  field.name = name;
  field.required = true;
  if (autocomplete) field.autocomplete = autocomplete;
  label.append(field);
  form.append(label);
  return field;
}

function russianPhone(form, name, title, initial = '') {
  const field = input(form, name, title, 'tel', 'tel');
  field.inputMode = 'tel';
  field.placeholder = '+7 (___) ___-__-__';
  field.pattern = String.raw`\+7 \([3489]\d{2}\) \d{3}-\d{2}-\d{2}`;
  function format() {
    const raw = field.value.replace(/\D/g,'');
    const digits = (raw.length >= 11 || field.value.startsWith('+7') || raw.startsWith('8') && raw.length === 1
      ? raw.replace(/^[78]/,'') : raw).slice(0,10);
    field.value = digits ? '+7 ('+digits.slice(0,3)+(digits.length>3 ? ') '+digits.slice(3,6) : '')+
      (digits.length>6 ? '-'+digits.slice(6,8) : '')+(digits.length>8 ? '-'+digits.slice(8) : '') : '';
  }
  field.value = initial;
  if (initial) format();
  field.addEventListener('input', format);
  return field;
}

function deliverySchedule(form) {
  const group = el('div', '', 'shop-schedule');
  const timestamp = el('input');
  timestamp.type = 'hidden';
  timestamp.name = 'when';
  const dateLabel = new Intl.DateTimeFormat('ru-RU',{day:'numeric', month:'long', timeZone:'UTC'});
  const moscowNow = new Date(Date.now()+3*3600000);
  const from = Math.ceil((moscowNow.getTime()+3600000)/60000)*60000;
  const dayStart = Date.UTC(moscowNow.getUTCFullYear(),moscowNow.getUTCMonth(),moscowNow.getUTCDate());
  function selectField(key,label) {
    const wrapper = el('div','', 'shop-schedule-field');
    const caption = el('label',label);
    caption.id = key+'-label';
    caption.htmlFor = key;
    const select = el('select');
    select.id = key;
    wrapper.append(caption,select);
    group.append(wrapper);
    return select;
  }
  const day = selectField('shop-delivery-day','Дата доставки');
  const time = selectField('shop-delivery-time','Время по Пскову');
  for (let offset=0;offset<7;offset++) {
    const date = new Date(dayStart+offset*86400000);
    if (date.getTime()+86400000>from) day.add(new Option(dateLabel.format(date),date.toISOString().slice(0,10)));
  }
  const syncDay = mountCategoryMenu(day,'shop-delivery-day-label');
  const syncTime = mountCategoryMenu(time,'shop-delivery-time-label');
  const update = () => { timestamp.value = day.value+'T'+time.value; };
  function updateTimes() {
    const midnight = Date.parse(day.value+'T00:00:00Z');
    const first = Math.max(midnight,from);
    time.replaceChildren();
    for(let ms=first;ms<midnight+86400000;ms+=900000) {
      const hour = new Date(ms).toISOString().slice(11,16);
      time.add(new Option(hour,hour));
    }
    syncTime();
    update();
  }
  day.addEventListener('change',updateTimes);
  time.addEventListener('change',update);
  syncDay();
  updateTimes();
  group.append(timestamp);
  form.append(group);
}

function status() {
  const node = el('p', '', 'shop-status');
  node.setAttribute('role', 'status');
  return node;
}

let user = null;
const account = dialog('shop-account-title');
const checkout = dialog('shop-checkout-title');
const storePhones = dialog('shop-store-phones-title');
storePhones.box.classList.add('shop-phone-dialog');

const directionPhones = {
  oils: [
    ['Леона Поземского, 9', '+7 (953) 243-90-09'],
    ['Киселёва, 16', '+7 (953) 243-32-32']
  ],
  sto: [
    ['Шиномонтаж · Инженерная улица, 102', '+7 (953) 243-74-74'],
    ['СТО · Советская улица, 21в', '+7 (953) 243-38-38']
  ],
  wash: [['Инженерная улица, 102', '+7 (921) 002-77-79']]
};
const phoneHref = number => 'tel:+' + number.replace(/\D/g, '');
const headerPhone = header?.querySelector('.header-phone');
let phoneDirection = 'oils';

export function updateDirectionPhone(direction) {
  phoneDirection = direction;
  const [address, number] = directionPhones[direction][0];
  if (!headerPhone) return;
  headerPhone.href = phoneHref(number);
  headerPhone.setAttribute('aria-label', direction === 'wash'
    ? 'Позвонить на автомойку: ' + number
    : direction === 'sto' ? 'Выбрать телефон СТО' : 'Выбрать телефон магазина');
  if (direction === 'wash') headerPhone.removeAttribute('aria-haspopup');
  else headerPhone.setAttribute('aria-haspopup', 'dialog');
}

updateDirectionPhone('oils');
headerPhone?.addEventListener('click', event => {
  if (phoneDirection === 'wash') return;
  event.preventDefault();
  showStorePhones(phoneDirection);
});

function showStorePhones(direction = 'oils') {
  heading(storePhones, direction === 'sto' ? 'Позвонить в СТО' : 'Позвонить в магазин');
  const list = el('div', '', 'shop-phone-list');
  for (const [address, number] of directionPhones[direction]) {
    const link = el('a', '', 'shop-button');
    link.href = phoneHref(number);
    link.append(el('strong', address), el('span', number));
    list.append(link);
  }
  storePhones.content.append(list);
  storePhones.box.showModal();
}
const accountButton = button('Личный кабинет', () => openAccount());
accountButton.classList.add('shop-header-account');
header?.append(accountButton);
const stock = header && document.querySelector('#oil-dialog')
  ? fetch('./public/data/delivery-stock.json').then(r => r.ok ? r.json() : {}).catch(() => ({}))
  : Promise.resolve({});

function mountCookieNotice() {
  const panel = el('aside', '', 'cookie-notice');
  panel.setAttribute('aria-labelledby', 'cookie-notice-title');
  panel.hidden = true;
  const title = el('h2','Файлы cookie');
  title.id = 'cookie-notice-title';
  const info = el('p','Необходимые cookie помогают сохранять вход. С вашего согласия мы также считаем посещения сайта.');
  const policy = el('a','Политика конфиденциальности');
  policy.href = './privacy.html';
  const controls = el('div','', 'cookie-notice-actions');
  const footer = document.querySelector('footer .legal');
  const settings = button('Настройки cookie', () => {
    panel.hidden = false;
    controls.querySelector('button').focus();
  });
  settings.className = 'cookie-settings';
  footer?.append(settings);

  function choose(value) {
    const changed = cookiePreference !== value;
    cookiePreference = value;
    try { localStorage.setItem(cookiePreferenceKey, value); } catch {}
    if(changed && value === 'analytics') track('view');
    if(value === 'necessary' && !pagesPreview) events=events.then(()=>api('disable-analytics',{})).catch(()=>{});
    const focusInside = panel.contains(document.activeElement);
    panel.hidden = true;
    if(focusInside) settings.focus({preventScroll:true});
  }
  controls.append(button('Только необходимые', () => choose('necessary')),
    button('Принять все', () => choose('analytics'), true));
  panel.append(title, info, policy, controls);
  document.body.append(panel);
  panel.hidden = cookiePreference === 'necessary' || cookiePreference === 'analytics';
}

if (header) {
  track('view');
  mountCookieNotice();
}
document.addEventListener('click', event => {
  if (event.target instanceof Element && event.target.closest('button, a')) track('action');
});

function auth(mode, done) {
  heading(account, mode === 'register' ? 'Регистрация' : 'Вход в личный кабинет');
  const layout = el('div', '', 'shop-auth');
  layout.dataset.mode = mode;
  const portrait = el('div', '', 'shop-auth-portrait');
  const mascot = el('img', '', 'shop-mascot');
  mascot.src = './assets/images/' + (mode === 'register' ? 'mascot-register.webp' : 'mascot-login.webp') + '?v=2';
  mascot.alt = '';
  const column = el('div');
  const form = el('form', '', 'shop-form');
  const register = mode === 'register';
  const login = input(form, 'login', register ? 'Логин или никнейм' : 'Логин, почта или телефон', 'text', 'username');
  login.maxLength = register ? 32 : 200;
  if (register) {
    input(form, 'email', 'Электронная почта', 'email', 'email').maxLength = 200;
    russianPhone(form, 'phone', 'Номер телефона');
  }
  const password = input(form, 'password', 'Пароль', 'password', register ? 'new-password' : 'current-password');
  password.maxLength = 128;
  if (register) password.minLength = 10;
  if (register) {
    const row = el('label', '', 'shop-consent');
    const check = el('input');
    check.type = 'checkbox';
    check.name = 'consent';
    check.value = '2026-12-01';
    check.required = true;
    row.append(check, el('span', 'Согласен на обработку персональных данных'));
    const documents = el('div', '', 'shop-consent-documents');
    for (const [url, title] of [['consent.html', 'Текст согласия'], ['privacy.html', 'Политика конфиденциальности']]) {
      const link = el('a', title);
      link.href = './' + url;
      link.target = '_blank';
      link.rel = 'noopener';
      documents.append(link);
    }
    form.append(row, documents);
  }
  const message = status();
  const submit = el('button', register ? 'Зарегистрироваться' : 'Войти', 'shop-button shop-primary');
  if (pagesPreview) {
    submit.disabled = true;
    message.textContent = 'Предпросмотр. Вход и регистрация доступны в версии сайта с сервером.';
  }
  form.append(submit, message);
  column.append(form, button(register ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт', () => auth(register ? 'login' : 'register', done)));
  portrait.append(mascot);
  layout.append(portrait, column);
  account.content.append(layout);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    submit.disabled = true;
    try {
      ({ user } = await api(mode, Object.fromEntries(new FormData(form))));
      if (done) { account.box.close(); done(); }
      else dashboard();
    } catch (error) {
      message.textContent = error.message;
    } finally { submit.disabled = false; }
  });
  login.focus();
}

async function openAccount(done) {
  heading(account, 'Личный кабинет');
  const message = status();
  account.content.append(message);
  if (!account.box.open) account.box.showModal();
  if (pagesPreview) return auth('login');
  try {
    ({ user } = await api('me'));
    if (!account.box.open) return;
    if (!user) auth('login', done);
    else if (done) { account.box.close(); done(); }
    else dashboard();
  } catch (error) { message.textContent = error.message; }
}

const orderOutcome = { 'Доставлен': 'delivered', 'Отклонён': 'declined' };
const orderGroup = order => orderOutcome[order.status] || 'pending';

function orderCard(order, owner, onUpdate) {
  const card = el('article', '', 'shop-order');
  card.dataset.status = orderGroup(order);
  card.append(el('span', 'Заказ № ' + order.id + ' · ' + order.status, 'shop-order-status'),
    el('h3', order.product), el('p', 'Желаемое время: ' + dates.format(new Date(order.when))),
    el('p', 'Адрес: ' + order.address),
    el('p', (order.total == null ? 'Цена товара уточняется' : money.format(order.total)) + ' · доставка ' + money.format(order.delivery)),
    el('p', 'Оформлен ' + dates.format(new Date(order.created)), 'shop-muted'));
  if (owner) {
    const pin = el('a', 'Точка доставки на карте', 'shop-button');
    pin.href = 'https://www.openstreetmap.org/?mlat=' + order.lat + '&mlon=' + order.lon + '#map=17/' + order.lat + '/' + order.lon;
    pin.target = '_blank';
    pin.rel = 'noopener noreferrer';
    card.append(el('p', order.name + ' · ' + order.phone), pin);
    if (orderGroup(order) === 'pending') {
      const actions = el('div', '', 'shop-order-actions');
      const message = status();
      async function change(action) {
        if (action === 'declined' && !window.confirm('Отклонить этот заказ? Покупатель увидит статус «Отклонён».')) return;
        for (const control of actions.querySelectorAll('button')) control.disabled = true;
        message.textContent = '';
        try {
          const updated = await api('order-status',{id:order.id,action});
          onUpdate(updated);
        } catch (error) {
          message.textContent = error.message;
          for (const control of actions.querySelectorAll('button')) control.disabled = false;
        }
      }
      actions.append(button('Подтвердить доставку', () => change('delivered'), true),
        button('Отклонить заказ', () => change('declined')));
      card.append(actions,message);
    }
  }
  return card;
}

function chart(data, panel) {
  const totals = data.series.reduce((t, d) => [t[0]+d.views,t[1]+d.products,t[2]+d.clicks], [0,0,0]);
  const metrics = el('div', '', 'shop-metrics');
  ['Посетители','Просмотры страниц','Открытия товаров','Нажатия'].forEach((label, i) => {
    const item = el('div', label);
    item.prepend(el('strong', String([data.unique, ...totals][i])));
    metrics.append(item);
  });
  const graph = el('div', '', 'shop-chart');
  const max = Math.max(1,...data.series.map(day => day.visitors));
  for (const day of data.series) {
    const col = el('div', '', 'shop-chart-col');
    col.setAttribute('aria-label', day.day + ': ' + day.visitors + ' посетителей');
    const bar = el('span', String(day.visitors));
    bar.style.setProperty('--bar-height', (day.visitors/max*85) + 'px');
    col.append(bar, el('small',day.day.slice(5).split('-').reverse().join('.')));
    graph.append(col);
  }
  panel.append(metrics, el('h3','Посещения по дням'), graph);
}

function dashboard() {
  const owner = user.role === 'owner';
  heading(account, owner ? 'Кабинет владельца' : 'Личный кабинет');
  const panel = el('div', '', 'shop-panel');
  const controls = el('div', '', 'shop-tabs');
  let loadId = 0;
  let filter = 'all';
  function renderOrders(orders) {
    panel.replaceChildren();
    if (owner) {
      const filters = el('div', '', 'shop-order-filters');
      for (const [key,label] of [['all','Все'],['pending','Открытые'],['delivered','Доставленные'],['declined','Отклонённые']]) {
        const node = button(label, () => { filter=key; renderOrders(orders); });
        node.setAttribute('aria-pressed',String(filter===key));
        filters.append(node);
      }
      panel.append(filters);
    }
    const shown = orders.filter(order => filter==='all' || orderGroup(order)===filter);
    if (!shown.length) panel.append(el('p','Заказов в этом списке пока нет.','shop-muted'));
    panel.append(...shown.map(order => orderCard(order,owner,updated => {
      Object.assign(order,updated);
      if (controls.querySelector('[data-section="orders"]').getAttribute('aria-pressed')==='true') renderOrders(orders);
    })));
  }
  async function show(section) {
    const id = ++loadId;
    for (const tab of controls.querySelectorAll('[data-section]')) tab.setAttribute('aria-pressed', String(tab.dataset.section === section));
    panel.replaceChildren(el('p', 'Загрузка…', 'shop-muted'));
    try {
      const result = await api(section);
      if (id !== loadId) return;
      panel.replaceChildren();
      if (section === 'orders') {
        renderOrders(result.orders);
      } else {
        panel.append(el('p', 'За последние 7 дней', 'shop-muted'));
        chart(result, panel);
      }
    } catch (error) { if (id === loadId) panel.textContent = error.message; }
  }
  function tab(label, section) {
    const node = button(label, () => show(section));
    node.dataset.section = section;
    controls.append(node);
  }
  tab(owner ? 'Заказы' : 'Мои заказы', 'orders');
  if (owner) tab('Посещаемость', 'stats');
  controls.append(button('Выйти', async () => {
    try { await api('logout', {}); user = null; auth('login'); }
    catch (error) { panel.textContent = error.message; }
  }));
  if (owner) panel.classList.add('shop-owner-panel');
  account.content.append(controls, panel);
  show('orders');
}

async function loadMap() {
  if (!window.L) {
    const css = el('link');
    css.rel = 'stylesheet';
    css.href = './public/vendor/leaflet.css';
    document.head.append(css);
    const script = el('script');
    script.src = './public/vendor/leaflet.js';
    await new Promise((resolve,reject) => {
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  }
  return window.L;
}

async function loadYandexMap() {
  if (pagesPreview) return null;
  const config = await api('maps');
  if (!config.key) return null;
  const params = new URLSearchParams({lang:'ru_RU',apikey:config.key});
  if (config.suggest) params.set('suggest_apikey',config.suggest);
  const script = el('script');
  script.src = 'https://api-maps.yandex.ru/2.1/?'+params;
  await new Promise((resolve,reject) => {
    script.onerror = reject;
    script.onload = () => window.ymaps?.ready(resolve,reject);
    document.head.append(script);
  });
  return config;
}

let yandexLoad;
let mapLoad;
let currentMap;
checkout.box.addEventListener('close', () => {
  currentMap?.remove();
  currentMap = null;
});

function openCheckout(item, title) {
  heading(checkout, 'Доставка автотовара');
  checkout.content.append(el('p', title, 'shop-product-title'));
  const form = el('form', '', 'shop-form shop-checkout-form');
  input(form,'name','ФИО','text','name').maxLength = 150;
  russianPhone(form,'phone','Телефон получателя',user?.phone);
  const address = input(form,'address','Адрес доставки','text','street-address');
  address.maxLength = 260;
  deliverySchedule(form);
  const mapWrap = el('div', '', 'shop-map-wrap');
  const map = el('div', '', 'shop-map');
  map.setAttribute('aria-label','Карта доставки');
  const mapInfo = el('p','Укажите адрес и отметьте точку доставки.','shop-muted');
  mapWrap.append(mapInfo,map);
  const totals = status();
  totals.classList.add('shop-totals');
  const totalDetails = el('span','Товар: '+money.format(item.price_rub)+' · доставка по Пскову 300 ₽');
  const totalAmount = el('strong','Выберите адрес доставки');
  totals.append(totalDetails,totalAmount);
  const message = status();
  const submit = el('button','Перейти к оплате','shop-button shop-primary');
  submit.disabled = true;
  form.append(mapWrap,totals,el('small',pagesPreview ? 'Предпросмотр. Для расчёта доставки и оформления заказа требуется серверная версия сайта.' : 'Заказ сохранится в личном кабинете. Онлайн-оплата пока недоступна.', 'shop-muted'),submit,message);
  checkout.content.append(form);
  if (!checkout.box.open) checkout.box.showModal();

  const requestId = crypto.randomUUID();
  let point;
  let quoteId = 0;
  let addressRevision = 0;
  let autofilledAddress = '';
  let saving = false;

  async function place(latitude, longitude) {
    const id = ++quoteId;
    point = { lat:latitude, lon:longitude };
    submit.disabled = true;
    message.textContent = '';
    try {
      const quote = await api('quote', { product:item.id, ...point });
      if (id !== quoteId) return;
      const outside = quote.inCity ? '' : ' · '+quote.kilometers+' км за границей города по прямой';
      totalDetails.textContent = 'Товар '+money.format(quote.price)+' · доставка '+money.format(quote.delivery)+outside;
      totalAmount.textContent = 'Итого '+money.format(quote.price + quote.delivery);
      submit.disabled = saving;
    } catch (error) { if (id === quoteId) message.textContent = error.message; }
  }

  async function selectMapPoint(lat, lon) {
    const revision = ++addressRevision;
    resetDeliveryPoint();
    if (isAddingAddressDetails()) address.value = '';
    autofilledAddress = '';
    mapInfo.textContent = 'Точка выбрана. Ищем адрес…';
    const result = await api('address-at-point', {lat,lon}).catch(() => null);
    if (revision !== addressRevision || !map.isConnected || !checkout.box.open) return;
    if (result?.address) {
      autofilledAddress = result.address;
      address.value = autofilledAddress;
      mapInfo.textContent = 'Адрес заполнен по точке. При необходимости уточните его в поле.';
    } else {
      mapInfo.textContent = 'Точка отмечена. Точный адрес рядом не определён — укажите его вручную.';
    }
    place(lat,lon);
  }

  function manualMap() {
    map.replaceChildren();
    mapInfo.textContent = 'Отметьте точку вручную для расчёта доставки.';
    (mapLoad ??= loadMap().catch(error => { mapLoad = null; throw error; })).then(async L => {
    if (!map.isConnected || !checkout.box.open) return;
    const instance = L.map(map).setView([57.815,28.335],12);
    currentMap = instance;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(instance);
    const circle = L.circleMarker([57.815,28.335], { color:'#ff525b',fillColor:'#f32f3a',fillOpacity:1,radius:8 });
    const setPoint = latLng => {
      circle.setLatLng(latLng).addTo(instance);
      selectMapPoint(latLng.lat,latLng.lng);
    };
    instance.on('click', event => setPoint(event.latlng));
    mapWrap.append(button('Поставить точку в центре карты', () => setPoint(instance.getCenter())));
    const response = await fetch('./public/data/delivery-zone.json');
    if (response.ok && map.isConnected && checkout.box.open) {
      const boundary = await response.json();
      if (map.isConnected && checkout.box.open) L.geoJSON(boundary, { interactive:false, style:{color:'#bb292b',weight:2,fillOpacity:.05} }).addTo(instance);
    }
  }).catch(() => { message.textContent = 'Не удалось загрузить карту. Откройте оформление ещё раз.'; });
  }
  function previewMap() {
    const frame = el('iframe');
    frame.title = 'Яндекс Карты — адрес доставки';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    const preview = () => {
      const query = pagesPreview ? '' : address.value.trim().replace(
        /(\d)\s*([ABCEHKMOPTX])\b/gi,
        (_, number, letter) => number + 'АВСЕНКМОРТХ'['ABCEHKMOPTX'.indexOf(letter.toUpperCase())],
      );
      const params = query
        ? {mode:'search',z:'17',text: /псков/i.test(query) ? query : 'Псков, '+query}
        : {ll:'28.335,57.815',z:'12',l:'map'};
      const url = 'https://yandex.ru/map-widget/v1/?'+new URLSearchParams(params);
      if (frame.src !== url) frame.src = url;
    };
    map.append(frame);
    address.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      preview();
    });
    address.addEventListener('change', preview);
    if (!pagesPreview) mapWrap.append(button('Указать точку для расчёта', event => {
      event.currentTarget.remove();
      manualMap();
    }));
    preview();
  }

  function resetDeliveryPoint() {
    quoteId++;
    point = null;
    submit.disabled = true;
    totalAmount.textContent = 'Выберите адрес доставки';
    totalDetails.textContent = 'Товар: '+money.format(item.price_rub)+' · доставка по Пскову 300 ₽';
  }
  function isAddingAddressDetails() {
    return autofilledAddress && address.value.startsWith(autofilledAddress)
      && /^(?:$|[,\s])/.test(address.value.slice(autofilledAddress.length));
  }
  address.addEventListener('input', () => {
    if (isAddingAddressDetails()) return;
    addressRevision++;
    resetDeliveryPoint();
  });
  (yandexLoad ??= loadYandexMap().catch(() => { yandexLoad = null; return null; })).then(config => {
    if (!map.isConnected || !checkout.box.open) return;
    if (!config) return previewMap();
    const ymaps = window.ymaps;
    const instance = new ymaps.Map(map,{center:[57.815,28.335],zoom:12,controls:['zoomControl']});
    mapInfo.textContent = 'Нажмите на Яндекс Карту, чтобы поставить точку и рассчитать доставку.';
    const source = el('a','Адресные данные © OpenStreetMap','shop-muted');
    source.href = 'https://www.openstreetmap.org/copyright';
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    mapWrap.append(source);
    currentMap = {remove: () => {suggest?.destroy();instance.destroy();}};
    const pin = new ymaps.Placemark([57.815,28.335],{}, {
      preset:'islands#redDotIcon', interactivityModel:'default#transparent',
    });
    let suggest;
    function showPin(coords, preset) {
      pin.geometry.setCoordinates(coords);
      pin.options.set('preset',preset);
      if (!instance.geoObjects.getLength()) instance.geoObjects.add(pin);
    }
    address.addEventListener('input', () => {
      if (isAddingAddressDetails()) return;
      instance.geoObjects.remove(pin);
      mapInfo.textContent = 'Нажмите Enter для поиска адреса или отметьте точку на карте.';
    });
    async function findAddress(query) {
      if (!query.trim()) return;
      const revision = ++addressRevision;
      resetDeliveryPoint();
      instance.geoObjects.remove(pin);
      mapInfo.textContent = 'Ищем адрес…';
      try {
        const {match} = await api('address',{query});
        if (revision !== addressRevision || !map.isConnected || !checkout.box.open) return;
        if (!match) {
          mapInfo.textContent = 'Точный адрес не найден. Уточните населённый пункт и номер дома или поставьте метку вручную.';
          return;
        }
        const coords = [match.lat,match.lon];
        showPin(coords,'islands#redDotIcon');
        instance.setCenter(coords,16);
        mapInfo.textContent = 'Найден адрес: '+match.address+'. При необходимости поправьте точку на карте.';
        place(...coords);
      } catch {
        if (revision === addressRevision && map.isConnected && checkout.box.open) mapInfo.textContent = 'Поиск по адресу недоступен. Отметьте точку доставки на Яндекс Карте.';
      }
    }
    const searchAddress = () => {
      const query = address.value;
      findAddress(query);
    };
    address.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing || !address.value.trim()) return;
      event.preventDefault();
      searchAddress();
    });
    instance.events.add('click', event => {
      const coords = event.get('coords');
      showPin(coords,'islands#redDotIcon');
      selectMapPoint(...coords);
    });
    if (config.suggest) {
      suggest = new ymaps.SuggestView(address,{boundedBy:[[57.68,27.98],[58.05,28.65]]});
      suggest.events.add('select', event => findAddress(event.get('item').value));
    }
  });


  async function save() {
    if (saving || !point || submit.disabled || !form.reportValidity()) return;
    saving = true;
    submit.disabled = true;
    message.textContent = '';
    try {
      const order = await api('order', { ...Object.fromEntries(new FormData(form)), ...point, product:item.id, requestId });
      currentMap?.remove();
      currentMap = null;
      heading(checkout,'Оплата заказа');
      checkout.content.append(orderCard(order,false), el('p','Онлайн-оплата пока недоступна. Заказ сохранён в личном кабинете со статусом «Ожидает оплаты».','shop-muted'),
        button('Открыть мои заказы', () => { checkout.box.close(); openAccount(); }, true));
    } catch (error) {
      message.textContent = error.message;
    } finally {
      saving = false;
      submit.disabled = false;
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (pagesPreview || saving || !point) return;
    if (!user) openAccount(save);
    else if (user.role === 'owner') message.textContent = 'Оформление доступно из аккаунта покупателя.';
    else save();
  });
}

export function deliveryAvailable(item, entries) {
  return entries[item.id] === true && item.price_rub > 0;
}

export const deliveryStock = stock;

export function catalogueAction(item, title, entries, inquire) {
  const actions = el('div', '', 'shop-product-action');
  if (deliveryAvailable(item, entries)) {
    actions.append(button('Заказать доставку', () => openCheckout(item, title), true));
  } else if (!(item.price_rub > 0)) {
    const inStock = entries[item.id] === true;
    const label = inStock ? 'Уточнить цену' : 'Уточнить наличие и цену';
    const question = inStock ? 'Подскажите, пожалуйста, цену этого товара.' : 'Подскажите, пожалуйста, есть ли этот товар в наличии и сколько он стоит.';
    actions.append(button(label, () => inquire(question)));
    const phone = button('☎', () => showStorePhones());
    phone.classList.add('shop-product-phone');
    phone.setAttribute('aria-label', 'Позвонить в магазин');
    phone.setAttribute('aria-haspopup', 'dialog');
    actions.append(phone);
  } else {
    actions.append(button('Уточнить наличие', () => inquire('Подскажите, пожалуйста, есть ли этот товар в наличии.')));
  }
  return actions;
}

export function trackProduct() { track('product'); }
