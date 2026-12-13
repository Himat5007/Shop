import express from 'express';
import { createClient } from '@libsql/client';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const db = createClient({
  url: process.env.TURSO_DATABASE_URL || 'file:shop.db',
  authToken: process.env.TURSO_AUTH_TOKEN,
});

const q = (sql, args = []) => db.execute({ sql, args });
const get = async k => (await q('SELECT value FROM settings WHERE key=?', [k])).rows[0]?.value;
const set = async (k, v) => await q('INSERT OR REPLACE INTO settings VALUES(?,?)', [k, v]);
const getList = async (k, fallback = []) => {
  try { const v = await get(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
};
const setList = async (k, v) => await set(k, JSON.stringify(v));
const hash = (p, salt = randomBytes(16).toString('hex')) => salt + ':' + scryptSync(p, salt, 32).toString('hex');
const check = async p => {
  const stored = await get('password');
  const salt = stored.split(':')[0];
  return timingSafeEqual(Buffer.from(hash(p, salt)), Buffer.from(stored));
};

const products = async () => (await q('SELECT * FROM products ORDER BY id')).rows.map(r => ({ ...JSON.parse(r.data), id: r.id, stock: r.stock }));
const bad = m => { throw Object.assign(Error(m), { status: 400 }); };
const sessions = new Set();
const auth = (q, r, next) => sessions.has(q.headers.authorization) ? next() : r.status(401).json({ error: 'Please log in' });

const app = express();
app.use(express.json({ limit: '25mb' }));

(async () => {
  await q(`CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT)`);
  await q(`CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, data TEXT, stock INTEGER)`);
  await q(`CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, data TEXT, status TEXT, created INTEGER, sent INTEGER)`);
  
  if (!(await get('password'))) {
    await set('username', 'admin');
    await set('password', hash(process.env.ADMIN_PASSWORD || 'admin123'));
    await set('name', 'My Shop'); await set('logo', ''); await set('currency', '€');
  }
  if (!(await get('units'))) await setList('units', ['pcs', 'kg', 'g', 'L', 'pack', 'box']);
  if (!(await get('categories'))) await setList('categories', []);
  console.log('✅ Database connected and ready');
})();

app.get('/api/data', async (q, r) => r.json({
  settings: { name: await get('name'), logo: await get('logo'), currency: await get('currency') },
  products: await products(),
  units: await getList('units'),
  categories: await getList('categories')
}));

app.post('/api/login', async (req, res) => {
  try {
    if (req.body.username !== await get('username') || !(await check(String(req.body.password)))) bad('Wrong username or password');
    const token = randomBytes(24).toString('hex'); sessions.add(token); res.json({ token });
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});

app.put('/api/settings', auth, async (req, res) => {
  try {
    for (const k of ['name', 'logo', 'currency', 'username']) {
      if (typeof req.body[k] === 'string' && (req.body[k] || k === 'logo')) await set(k, req.body[k]);
    }
    const clean = a => [...new Set(a.map(x => String(x).trim()).filter(Boolean))];
    if (Array.isArray(req.body.units)) await setList('units', clean(req.body.units));
    if (Array.isArray(req.body.categories)) await setList('categories', clean(req.body.categories));
    if (req.body.password) {
      if (req.body.password.length < 8) bad('Password needs at least 8 characters');
      await set('password', hash(req.body.password));
    }
    res.json({});
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});

app.post('/api/products', auth, async (req, res) => {
  try {
    const { id, stock, name, category, description, price, oldPrice, images, unit } = req.body;
    if (!name || !category || !(price > 0) || !Number.isInteger(stock) || stock < 0 || !images?.length) bad('Name, category, price, stock and an image are required');
    const data = JSON.stringify({ name, category, description, price, oldPrice, unit: unit || '', images });
    if (id) await q('UPDATE products SET data=?, stock=? WHERE id=?', [data, stock, id]);
    else await q('INSERT INTO products(data,stock) VALUES(?,?)', [data, stock]);
    res.json({});
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});

app.delete('/api/products/:id', auth, async (req, res) => {
  try { await q('DELETE FROM products WHERE id=?', [req.params.id]); res.json({}); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/products', auth, async (req, res) => {
  try {
    // ۱. دلته باید buyPrice هم اضافه شي:
    const { id, stock, name, category, description, price, oldPrice, buyPrice, images, unit } = req.body;
    
    if (!name || !category || !(price > 0) || !Number.isInteger(stock) || stock < 0 || !images?.length) bad('Name, category, price, stock and an image are required');
    
    // ۲. دلته هم buyPrice ته اړتیا ده ترڅو ډیټابیس ته ولیږي:
    const data = JSON.stringify({ name, category, description, price, oldPrice, buyPrice: buyPrice || 0, unit: unit || '', images });
    
    if (id) await q('UPDATE products SET data=?, stock=? WHERE id=?', [data, stock, id]);
    else await q('INSERT INTO products(data,stock) VALUES(?,?)', [data, stock]);
    res.json({});
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});
app.post('/api/orders', auth, async (req, res) => {
  try {
    const { shopkeeper, phone, address, items } = req.body;
    const all = await products();
    if (!shopkeeper || !address || !items?.length) bad('Shopkeeper, address and items are required');
    const lines = items.map(i => {
      const p = all.find(x => x.id === i.id);
      if (!p || !Number.isInteger(i.qty) || i.qty < 1) bad('Invalid item');
      return { id: p.id, name: p.name, price: p.price, qty: i.qty, unit: p.unit || '' };
    });
    await q("INSERT INTO orders(data,status,created) VALUES(?,'pending',?)", [JSON.stringify({ shopkeeper, phone, address, items: lines }), Date.now()]);
    res.json({});
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});
app.get('/api/orders', auth, async (req, res) => {
  try {
    const rows = (await q('SELECT * FROM orders ORDER BY id DESC')).rows;
    res.json(rows.map(o => ({ ...JSON.parse(o.data), id: o.id, status: o.status, created: o.created, sent: o.sent })));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/orders/:id/:status', auth, async (req, res) => {
  try {
    const { id, status } = req.params;
    const oRes = await q("SELECT * FROM orders WHERE id=?", [id]);
    const o = oRes.rows[0];
    if (!o) bad('Order not found');
    if (!['sent', 'cancelled'].includes(status)) bad('Invalid status');
    if (o.status === status) bad('Already ' + status);

    const items = JSON.parse(o.data).items;
    const statements = [];

    if (status === 'sent' && o.status === 'pending') {
      // Deduct stock
      for (const i of items) {
        statements.push({ sql: 'UPDATE products SET stock=stock-? WHERE id=? AND stock>=?', args: [i.qty, i.id, i.qty] });
      }
    } else if (status === 'cancelled' && o.status === 'sent') {
      // Return stock (Add back)
      for (const i of items) {
        statements.push({ sql: 'UPDATE products SET stock=stock+? WHERE id=?', args: [i.qty, i.id] });
      }
    } else if (status === 'cancelled' && o.status === 'pending') {
      // Pending cancelled - do nothing to stock
    } else {
      bad('Cannot change from ' + o.status + ' to ' + status);
    }

    statements.push({ sql: 'UPDATE orders SET status=?, sent=? WHERE id=?', args: [status, status === 'sent' ? Date.now() : o.sent, id] });

    const results = await db.batch(statements, "write");
    
    // Check if stock deduction failed
    if (status === 'sent') {
      for (let i = 0; i < results.length - 1; i++) {
        if (results[i].rowsAffected === 0) bad('Not enough stock');
      }
    }
    res.json({});
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});
app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found: ' + req.originalUrl }));
app.use(express.static('dist'));
app.use((e, q, r, next) => r.status(e.status || 500).json({ error: e.message }));
app.listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));
