import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const DB_PATH = process.env.DB_PATH || 'shop.db';
mkdirSync(dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);

db.exec(`CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, data TEXT, stock INTEGER);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, data TEXT, status TEXT, created INTEGER, sent INTEGER);`);
const get = k => db.prepare('SELECT value FROM settings WHERE key=?').get(k)?.value;
const set = (k, v) => db.prepare('INSERT OR REPLACE INTO settings VALUES(?,?)').run(k, v);
const getList = (k, fallback = []) => { try { const v = get(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } };
const setList = (k, v) => set(k, JSON.stringify(v));
const hash = (p, salt = randomBytes(16).toString('hex')) => salt + ':' + scryptSync(p, salt, 32).toString('hex');
const check = p => timingSafeEqual(Buffer.from(hash(p, get('password').split(':')[0])), Buffer.from(get('password')));
if (!get('password')) {
  set('username', 'admin'); set('password', hash(process.env.ADMIN_PASSWORD || 'admin123'));
  set('name', 'My Shop'); set('logo', ''); set('currency', '€');
}
if (!get('units')) setList('units', ['pcs', 'kg', 'g', 'L', 'pack', 'box']);
if (!get('categories')) setList('categories', []);
const products = () => db.prepare('SELECT * FROM products ORDER BY id').all().map(r => ({ ...JSON.parse(r.data), id: r.id, stock: r.stock }));
const bad = m => { throw Object.assign(Error(m), { status: 400 }); };
const sessions = new Set();
const auth = (q, r, next) => sessions.has(q.headers.authorization) ? next() : r.status(401).json({ error: 'Please log in' });
const app = express();
app.use(express.json({ limit: '25mb' }));

app.get('/api/data', (q, r) => r.json({
  settings: { name: get('name'), logo: get('logo'), currency: get('currency') },
  products: products(),
  units: getList('units'),
  categories: getList('categories')
}));
app.post('/api/login', (q, r) => {
  if (q.body.username !== get('username') || !check(String(q.body.password))) bad('Wrong username or password');
  const token = randomBytes(24).toString('hex'); sessions.add(token); r.json({ token });
});
app.put('/api/settings', auth, (q, r) => {
  for (const k of ['name', 'logo', 'currency', 'username']) if (typeof q.body[k] === 'string' && (q.body[k] || k === 'logo')) set(k, q.body[k]);
  const clean = a => [...new Set(a.map(x => String(x).trim()).filter(Boolean))];
  if (Array.isArray(q.body.units)) setList('units', clean(q.body.units));
  if (Array.isArray(q.body.categories)) setList('categories', clean(q.body.categories));
  if (q.body.password) {
    if (q.body.password.length < 8) bad('Password needs at least 8 characters');
    set('password', hash(q.body.password));
  }
  r.json({});
});
app.post('/api/products', auth, (q, r) => {
  const { id, stock, name, category, description, price, oldPrice, images, unit } = q.body;
  if (!name || !category || !(price > 0) || !Number.isInteger(stock) || stock < 0 || !images?.length) bad('Name, category, price, stock and an image are required');
  const data = JSON.stringify({ name, category, description, price, oldPrice, unit: unit || '', images });
  if (id) db.prepare('UPDATE products SET data=?, stock=? WHERE id=?').run(data, stock, id);
  else db.prepare('INSERT INTO products(data,stock) VALUES(?,?)').run(data, stock);
  r.json({});
});
app.delete('/api/products/:id', auth, (q, r) => { db.prepare('DELETE FROM products WHERE id=?').run(q.params.id); r.json({}); });
app.post('/api/orders', auth, (q, r) => {
  const { shopkeeper, phone, address, items } = q.body, all = products();
  if (!shopkeeper || !address || !items?.length) bad('Shopkeeper, address and items are required');
  const lines = items.map(i => {
    const p = all.find(x => x.id === i.id);
    if (!p || !Number.isInteger(i.qty) || i.qty < 1) bad('Invalid item');
    return { id: p.id, name: p.name, price: p.price, qty: i.qty, unit: p.unit || '' };
  });
  db.prepare("INSERT INTO orders(data,status,created) VALUES(?,'pending',?)").run(JSON.stringify({ shopkeeper, phone, address, items: lines }), Date.now());
  r.json({});
});
app.get('/api/orders', auth, (q, r) => r.json(db.prepare('SELECT * FROM orders ORDER BY id DESC').all().map(o => ({ ...JSON.parse(o.data), id: o.id, status: o.status, created: o.created, sent: o.sent }))));
app.post('/api/orders/:id/:status', auth, (q, r) => {
  const { id, status } = q.params, o = db.prepare("SELECT * FROM orders WHERE id=? AND status='pending'").get(id);
  if (!o || !['sent', 'cancelled'].includes(status)) bad('Order cannot be changed');
  db.exec('BEGIN');
  try {
    if (status === 'sent') for (const i of JSON.parse(o.data).items)
      if (!db.prepare('UPDATE products SET stock=stock-? WHERE id=? AND stock>=?').run(i.qty, i.id, i.qty).changes) bad('Not enough stock: ' + i.name);
    db.prepare('UPDATE orders SET status=?, sent=? WHERE id=?').run(status, Date.now(), id);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  r.json({});
});
app.use(express.static('dist'));
app.use((e, q, r, next) => r.status(e.status || 500).json({ error: e.message }));
app.listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));
