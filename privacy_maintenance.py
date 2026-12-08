"""Private maintenance commands for the shop's data retention policy."""
import argparse
import datetime as dt
import json
import os
import time

import shop_api


TERMINAL = {'Доставлен', 'Отклонён'}
DELIVERY_FIELDS = {'name', 'phone', 'address', 'lat', 'lon'}


def has_active_orders(db, customer):
    rows = db.execute('SELECT details FROM orders WHERE customer=?', (customer,))
    return any(json.loads(row['details']).get('status') not in TERMINAL for row in rows)


def schedule(db, kind, target, now):
    if kind == 'order':
        row = db.execute('SELECT details FROM orders WHERE id=?', (target,)).fetchone()
        if not row or json.loads(row['details']).get('status') not in TERMINAL:
            raise ValueError('Укажите завершённый или отклонённый заказ.')
    else:
        row = db.execute("SELECT id FROM accounts WHERE id=? AND role='customer'", (target,)).fetchone()
        if not row or has_active_orders(db, target):
            raise ValueError('Нужен кабинет покупателя без активных заказов.')
        db.execute('DELETE FROM sessions WHERE account=?', (target,))
    # Keep the first deadline if an operator repeats a request.
    # A daily job still removes the records within 30 days.
    deadline = (now + dt.timedelta(days=29)).isoformat()
    db.execute('INSERT OR IGNORE INTO privacy_queue VALUES (?,?,?)', (kind, target, deadline))


def sweep(db, now):
    removed = {'order': 0, 'account': 0}
    for row in db.execute('SELECT kind,target FROM privacy_queue WHERE due<=? ORDER BY kind DESC', (now.isoformat(),)).fetchall():
        kind, target = row['kind'], row['target']
        if kind == 'order':
            order = db.execute('SELECT details FROM orders WHERE id=?', (target,)).fetchone()
            if order:
                details = json.loads(order['details'])
                if details.get('status') not in TERMINAL:
                    continue
                for key in DELIVERY_FIELDS:
                    details.pop(key, None)
                db.execute('UPDATE orders SET details=? WHERE id=?', (json.dumps(details, ensure_ascii=False), target))
        else:
            if has_active_orders(db, target):
                continue
            account = db.execute("SELECT id FROM accounts WHERE id=? AND role='customer'", (target,)).fetchone()
            if account:
                db.execute('UPDATE orders SET customer=0,request_id=id WHERE customer=?', (target,))
                db.execute('DELETE FROM sessions WHERE account=?', (target,))
                db.execute('DELETE FROM registration_consents WHERE account=?', (target,))
                db.execute('DELETE FROM attempts WHERE actor=?', (f'account:{target}',))
                db.execute("DELETE FROM accounts WHERE id=? AND role='customer'", (target,))
        db.execute('INSERT INTO privacy_log VALUES (?,?,?)', (kind, target, now.isoformat()))
        db.execute('DELETE FROM privacy_queue WHERE kind=? AND target=?', (kind, target))
        removed[kind] += 1
    db.execute('DELETE FROM sessions WHERE expires<=?', (int(now.timestamp()),))
    db.execute('DELETE FROM attempts WHERE window<?', (int(now.timestamp())//900 - 1,))
    removed['analytics'] = db.execute('DELETE FROM events WHERE day<=?', ((now.date()-dt.timedelta(days=30)).isoformat(),)).rowcount
    return removed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    for action in ('schedule', 'hold'):
        item = commands.add_parser(action)
        item.add_argument('kind', choices=('order', 'account'))
        item.add_argument('target', help='Order number or numeric customer account ID')
        if action == 'schedule':
            item.add_argument('--since', type=dt.date.fromisoformat, required=True,
                              help='Actual closure or purpose completion date in YYYY-MM-DD')
    cleanup = commands.add_parser('sweep')
    cleanup.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    if not os.environ.get('MOTOR_SHOP_DB') or not shop_api.DB.is_file():
        parser.error('Укажите существующую базу сайта через MOTOR_SHOP_DB.')
    if args.command in ('schedule', 'hold') and args.kind == 'account':
        if not args.target.isascii() or not args.target.isdigit() or int(args.target) < 1:
            parser.error('Нужен числовой ID покупателя.')
        args.target = str(int(args.target))
    shop_api.setup()
    now = dt.datetime.now(shop_api.MSK).replace(microsecond=0)
    with shop_api.connect() as db:
        db.execute('PRAGMA secure_delete=ON')
        db.execute('BEGIN IMMEDIATE')
        if args.command == 'schedule':
            if args.since > now.date():
                parser.error('Дата завершения не может быть в будущем.')
            schedule(db, args.kind, args.target, dt.datetime.combine(args.since, dt.time.min, shop_api.MSK))
        elif args.command == 'hold':
            db.execute('DELETE FROM privacy_queue WHERE kind=? AND target=?', (args.kind, args.target))
        else:
            counts = sweep(db, now)
            if not args.apply:
                db.rollback()
            print(json.dumps({'applied': args.apply, **counts}))


if __name__ == '__main__':
    main()
