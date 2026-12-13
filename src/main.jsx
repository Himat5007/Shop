import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

let token = localStorage.getItem('token') || '';


async function api(url, method = 'GET', body) {
  const r = await fetch('/api/' + url, { method, headers: { 'Content-Type': 'application/json', Authorization: token }, body: body && JSON.stringify(body) });
  
  const text = await r.text();
  let d = {};
  try {
    d = text ? JSON.parse(text) : {};
  } catch (err) {
    throw Error(`Server returned HTML instead of JSON (Status: ${r.status}). Check if the API route exists on Render.`);
  }

  if (!r.ok) {
    if (r.status === 401) {
      localStorage.removeItem('token');
      token = '';
      window.dispatchEvent(new Event('unauthorized'));
      const err = Error(d.error || 'Please log in');
      err.status = 401;
      throw err;
    }
    throw Error(d.error || `Request failed (${r.status})`);
  }
  return d;
}





const shrink = async (file, max = 900) => {
  const b = await createImageBitmap(file), k = Math.min(1, max / Math.max(b.width, b.height));
  const c = Object.assign(document.createElement('canvas'), { width: b.width * k, height: b.height * k });
  c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
  return c.toDataURL('image/webp', 0.8);
};

const run = fn => async (...a) => { try { await fn(...a); } catch (e) { alert(e.message); } };
const withUnit = (qty, unit) => unit ? `${qty} ${unit}` : `${qty}`;

function Gallery({ images }) {
  const ref = useRef(), [i, setI] = useState(0);
  const go = n => ref.current.scrollTo({ left: n * ref.current.clientWidth, behavior: 'smooth' });
  return <div>
    <div className="slides" ref={ref} onScroll={e => setI(Math.round(e.target.scrollLeft / e.target.clientWidth))}>
      {images.map((s, n) => <img key={n} src={s} alt="" />)}
    </div>
    {images.length > 1 && <div className="row center">
      <button disabled={!i} onClick={() => go(i - 1)}>‹</button>
      {images.map((s, n) => <img key={n} className={'thumb' + (n === i ? ' on' : '')} src={s} alt="" onClick={() => go(n)} />)}
      <button disabled={i === images.length - 1} onClick={() => go(i + 1)}>›</button>
    </div>}
  </div>;
}

function Product({ p, money, close, add }) {
  const [qty, setQty] = useState(1);
  const off = p.oldPrice > p.price && Math.round(100 - p.price / p.oldPrice * 100);
  return <div className="sheet"><div>
    <button className="close" onClick={close}>✕</button>
    <Gallery images={p.images} />
    <h3 className="tab">Overview</h3>
    <h2>{p.name}</h2>
    {off > 0 && <p className="off">{off}% off</p>}
    <p>{p.description}</p><p className="mute">{p.stock} {p.unit || 'pcs'} in stock</p>
    <div className="row center qty"><button disabled={qty < 2} onClick={() => setQty(qty - 1)}>−</button><b>{withUnit(qty, p.unit)}</b><button onClick={() => setQty(qty + 1)}>+</button></div>
    <button className="cta" onClick={() => add(p, qty)}>Add for {money(p.price * qty)} {off > 0 && <s>{money(p.oldPrice * qty)}</s>}</button>
  </div></div>;
}

function Login({ done }) {
  return <form className="box" onSubmit={run(async e => {
    e.preventDefault();
    token = (await api('login', 'POST', Object.fromEntries(new FormData(e.target)))).token;
    localStorage.setItem('token', token); done();
  })}><h2>Log in</h2><input name="username" placeholder="Username" required /><input name="password" type="password" placeholder="Password" required /><button className="cta">Log in</button></form>;
}

function OrderInvoice({ order, settings, money, close }) {
  const subtotal = order.items.reduce((sum, i) => sum + i.qty * i.price, 0);
  
  return (
    <div className="invoice-overlay">
      <div className="invoice-document">
        <button className="invoice-close" onClick={close}>✕</button>
        
        {/* پورتنۍ آبي کرښه */}
        <div className="invoice-top-line"></div>

        {/* سر برخه */}
        <div className="invoice-header">
          <h1>Order Form</h1>
          {settings.logo ? (
            <img className="invoice-logo" src={settings.logo} alt="Logo" />
          ) : (
            <div className="invoice-logo-placeholder">Logo</div>
          )}
        </div>
        <div className="invoice-divider"></div>

        {/* د معلوماتو برخه (دوه ستونزه) */}
        <div className="invoice-grid">
          {/* کیڼ اړخ */}
          <div className="invoice-col">
            <h3>Customer Details:</h3>
            <p>{order.shopkeeper || 'Customer Name'}</p>
            <p className="mute">{order.address || 'Address Line 1'}</p>
            <p className="mute">City, Postcode</p>
            <p className="mute">email: supplier@email.co.uk</p>
            <p className="mute">phone: {order.phone || '1234 567 89'}</p>

            <h3 style={{marginTop: '25px'}}>Delivery Information:</h3>
            <p>Ship to</p>
            <label><input type="checkbox" defaultChecked /> Customer address OR</label>
            <label><input type="checkbox" /> Delivery address</label>
            <p className="italic" style={{marginTop: '10px'}}>Attn: {order.shopkeeper}</p>
            <p className="mute">{order.address}</p>
            <p className="mute">City, Postcode</p>

            <h3 style={{marginTop: '25px'}}>Order Notes</h3>
            <p className="mute">Add any additional instructions or requests here</p>
          </div>

          {/* ښي اړخ */}
          <div className="invoice-col">
            {/* د معلوماتو جدول */}
            <table className="invoice-meta-table">
              <tbody>
                <tr><td>Date:</td><td>{new Date(order.created).toLocaleDateString()}</td></tr>
                <tr><td>Order Number:</td><td>#{order.id}</td></tr>
                <tr><td>Est. Delivery Date:</td><td>{order.sent ? new Date(order.sent).toLocaleDateString() : 'DD/MM/YYYY'}</td></tr>
              </tbody>
            </table>

            <h3 style={{marginTop: '25px'}}>Delivery Method:</h3>
            <label><input type="checkbox" /> Express (48 hours) (£5.95 fee)</label>
            <label><input type="checkbox" /> Tracked (2-3 working days) (£3.50 fee)</label>
            <label><input type="checkbox" defaultChecked /> Standard (4-5 working days) (free)</label>
            <label><input type="checkbox" /> Other: ....................................</label>

            <h3 style={{marginTop: '25px'}}>Payment Details:</h3>
            <label><input type="checkbox" /> Cash</label>
            <label><input type="checkbox" /> Card</label>
            <label><input type="checkbox" /> Paypal</label>
            <label><input type="checkbox" /> Other: ....................................</label>
          </div>
        </div>

        {/* د جنس جدول */}
        <table className="invoice-items-table">
          <thead>
            <tr>
              <th>Item #</th>
              <th>Description</th>
              <th>Qty</th>
              <th>Unit</th>
              <th>Unit Price</th>
              <th style={{textAlign: 'right'}}>Total</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item, index) => (
              <tr key={index}>
                <td>Item {index + 1}</td>
                <td>{item.name}</td>
                <td>{item.qty}</td>
                <td>{item.unit || 'pcs'}</td>
                <td>{money(item.price)}</td>
                <td style={{textAlign: 'right'}}>{money(item.qty * item.price)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* د ټول مقدار برخه */}
        <div className="invoice-totals-wrapper">
          <div className="invoice-totals">
            <div><span>Subtotal:</span> <span>{money(subtotal)}</span></div>
            <div><span>Tax:</span> <span>{money(0)}</span></div>
            <div><span>Shipping:</span> <span>{money(0)}</span></div>
            <div><span>Discount/other:</span> <span>{money(0)}</span></div>
            <div className="grand-total"><span>TOTAL:</span> <span>{money(subtotal)}</span></div>
          </div>
        </div>

        {/* د فورمې پای */}
        <div className="invoice-footer">
          <p>Thank you for your custom! We'd love to know how you heard about us.</p>
          <p className="mute">(optional) Let us know here: ......................................................</p>
        </div>

        {/* پای ته آبي کرښه */}
        <div className="invoice-bottom-line"></div>
      </div>
    </div>
  );
}





function Dashboard({ products, money, settings }) {
  const [orders, setOrders] = useState([]);
  const [invoice, setInvoice] = useState(null);
  
  // د نن ورځې نیټه په ساده بڼه
  const [startDate, setStartDate] = useState(new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);

  const load = run(async () => setOrders(await api('orders')));
  useEffect(() => { load(); }, []);

  const today = t => t && new Date(t).toDateString() === new Date().toDateString();
  const sentToday = orders.filter(o => o.status === 'sent' && today(o.sent));
  const allSent = orders.filter(o => o.status === 'sent'); 
  const pending = orders.filter(o => o.status === 'pending');
  const ordersToday = orders.filter(o => today(o.created) && o.status !== 'cancelled').length;

  const deliveredMap = {};
  sentToday.forEach(o => o.items.forEach(i => {
    if (!deliveredMap[i.id]) deliveredMap[i.id] = { id: i.id, name: i.name, unit: i.unit || '', qty: 0 };
    deliveredMap[i.id].qty += i.qty;
  }));
  const delivered = Object.values(deliveredMap);

  const startTs = new Date(startDate).getTime();
  const endTs = new Date(endDate).setHours(23, 59, 59, 999);
  const validSales = orders.filter(o => o.status === 'sent' && o.sent >= startTs && o.sent <= endTs);

  let totalRevenue = 0, totalCost = 0;
  const salesMap = {}; 

  validSales.forEach(o => {
    o.items.forEach(i => {
      totalRevenue += i.qty * i.price;
      const prod = products.find(p => p.id === i.id);
      const costPrice = prod ? Number(prod.buyPrice || 0) : 0;
      totalCost += i.qty * costPrice;

      if (!salesMap[i.id]) salesMap[i.id] = { id: i.id, name: i.name, unit: i.unit || '', qty: 0, revenue: 0, cost: 0 };
      salesMap[i.id].qty += i.qty;
      salesMap[i.id].revenue += i.qty * i.price;
      salesMap[i.id].cost += i.qty * costPrice;
    });
  });
  
  const salesList = Object.values(salesMap);
  const reportProfit = totalRevenue - totalCost;
  const totalStockValue = products.reduce((sum, p) => sum + (p.stock * (Number(p.price) || 0)), 0);
  const maxVal = Math.max(totalRevenue, totalCost, reportProfit > 0 ? reportProfit : 10);

  return <div className="pro-dashboard">
    
    {/* پورتنۍ کارتونه */}
    <div className="pro-stats-grid">
      <div className="pro-card stat-green">
        <div className="stat-icon">🛒</div>
        <div className="stat-info"><span>Orders Today</span><b>{ordersToday}</b></div>
      </div>
      <div className="pro-card stat-orange">
        <div className="stat-icon">⏱️</div>
        <div className="stat-info"><span>Pending Orders</span><b>{pending.length}</b></div>
      </div>
      <div className="pro-card stat-blue">
        <div className="stat-icon">🚚</div>
        <div className="stat-info"><span>Units Delivered</span><b>{delivered.reduce((n, d) => n + d.qty, 0)}</b></div>
      </div>
      <div className="pro-card stat-light">
        <div className="stat-icon">📦</div>
        <div className="stat-info">
          <span>Stock Value</span>
          {/* اوس د شمېر پرځای روپۍ ښیي */}
          <b style={{fontSize: '22px'}}>{money(totalStockValue)}</b>
        </div>
      </div>
    </div>

    <div className="pro-main-grid">
      <div className="pro-section dark-header">
        <div className="section-title">
          <h3>📈 Sales & Profit Report</h3>
          <div className="date-pills">
            <label>From: <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} /></label>
            <label>To: <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} /></label>
          </div>
        </div>
        <div className="sales-inner">
          <div className="mini-stats-grid">
            <div className="mini-stat"><div className="mini-icon" style={{color: '#0284c7'}}>💲</div><div><span>Total Sales</span><b>{money(totalRevenue)}</b></div></div>
            <div className="mini-stat"><div className="mini-icon" style={{color: '#d97706'}}>🪙</div><div><span>Total Cost</span><b>{money(totalCost)}</b></div></div>
            <div className="mini-stat"><div className="mini-icon" style={{color: '#059669'}}>🏆</div><div><span>Net Profit</span><b style={{color: reportProfit >= 0 ? '#059669' : '#dc2626'}}>{reportProfit >= 0 ? '+' : ''}{money(reportProfit)}</b></div></div>
          </div>
          <div className="chart-summary-wrap">
            <div className="css-chart">
              <div className="chart-bars">
                <div className="bar-wrap"><div className="bar-val">{money(totalRevenue)}</div><div className="bar bar-sales" style={{height: `${Math.max(5, (totalRevenue / maxVal) * 100)}%`}}></div><div className="bar-label">Sales</div></div>
                <div className="bar-wrap"><div className="bar-val">{money(totalCost)}</div><div className="bar bar-cost" style={{height: `${Math.max(5, (totalCost / maxVal) * 100)}%`}}></div><div className="bar-label">Cost</div></div>
                <div className="bar-wrap"><div className="bar-val" style={{color: reportProfit >= 0 ? '#059669' : '#dc2626'}}>{money(reportProfit)}</div><div className="bar bar-profit" style={{height: `${Math.max(5, (reportProfit / maxVal) * 100)}%`}}></div><div className="bar-label">Profit</div></div>
              </div>
            </div>
            <div className="product-summary-box">
              <h4>Product Summary</h4>
              <div className="summary-list">
                {salesList.length === 0 && <p className="mute" style={{fontSize:'13px'}}>No sales in this range.</p>}
                {salesList.slice(0, 3).map((s, idx) => {
                  const p = products.find(x => x.id === s.id);
                  return (
                    <div className="summary-item" key={idx}>
                      {p && p.images[0] && <img src={p.images[0]} alt="" />}
                      <div className="summary-info">
                        <b>{s.name}</b>
                        <span>Sold: <span style={{color: '#dc2626', fontWeight: 'bold'}}>-{withUnit(s.qty, s.unit)}</span></span>
                        <span>Profit: <span style={{color: '#059669', fontWeight: 'bold'}}>+{money(s.revenue - s.cost)}</span></span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="pro-section dark-header pending-section">
        <div className="section-title"><h3>⏳ Pending Orders</h3></div>
        <div className="pending-content">
          {!pending.length ? (
            <div className="empty-pending">
              <div className="check-circle">✓</div>
              <h2>No pending Orders.</h2>
              <p>You are all caught up! 🎉</p>
            </div>
          ) : (
            <div className="pending-list">
              {pending.map(o => (
                <div className="p-order" key={o.id}>
                  <div className="p-head"><b>#{o.id} - {o.shopkeeper}</b><span>{money(o.items.reduce((n, i) => n + i.qty * i.price, 0))}</span></div>
                  <div className="p-actions">
                    <button onClick={() => setInvoice(o)}>View Form</button>
                    <button className="btn-green" onClick={run(async () => { await api(`orders/${o.id}/sent`, 'POST'); load(); window.dispatchEvent(new Event('reload')); })}>✓ Sent</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>

    <div className="pro-main-grid">
      <div className="pro-section dark-header">
        <div className="section-title"><h3>📦 Current Stock Inventory</h3></div>
        <div className="table-responsive">
          <table className="pro-table">
            <thead><tr><th>Product</th><th>Unit</th><th>Qty</th><th>Unit Price</th><th>Total Value</th></tr></thead>
            <tbody>
              {products.map(p => (
                <tr key={p.id}>
                  <td style={{display:'flex', alignItems:'center', gap:'8px'}}>{p.images[0] && <img src={p.images[0]} className="table-thumb" alt="" />}<b>{p.name}</b></td>
                  <td className="mute">{p.unit || 'pcs'}</td><td style={{fontWeight: 'bold'}}>{p.stock}</td><td className="mute">{money(p.price)}</td><td style={{fontWeight: 'bold'}}>{money(p.stock * (Number(p.price) || 0))}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan="3" style={{textAlign:'right', fontWeight:'bold', padding:'15px'}}>Total Stock Value:</td><td colSpan="2" style={{fontWeight:'bold', fontSize:'18px', color:'#114b32'}}>{money(totalStockValue)}</td></tr></tfoot>
          </table>
        </div>
      </div>

      <div className="pro-section dark-header">
        <div className="section-title"><h3>🚚 Delivered Orders (Return)</h3></div>
        <div className="table-responsive" style={{maxHeight: '350px', overflowY: 'auto'}}>
          <table className="pro-table">
            <thead>
              <tr>
                <th>Order / Customer</th>
                <th>Total</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {allSent.length === 0 && <tr><td colSpan="3" className="center-text mute">No delivered orders yet.</td></tr>}
              {allSent.map(o => (
                <tr key={o.id}>
                  <td>
                    <b>#{o.id}</b> - {o.shopkeeper}<br/>
                    <small className="mute">{new Date(o.sent).toLocaleDateString()}</small>
                  </td>
                  <td style={{fontWeight: 'bold'}}>{money(o.items.reduce((n, i) => n + i.qty * i.price, 0))}</td>
                  <td>
                    <button 
                      className="btn-cancel" 
                      style={{padding: '6px 12px', fontSize:'12px', borderRadius: '6px', border: 'none', cursor: 'pointer'}} 
                      onClick={run(async () => {
                        if(confirm('ایا غواړئ دا فرمایش بیرته راوګرځوئ؟ (Return order #' + o.id + '?). جنس به بیرته ستاک ته ورزیات شي.')) {
                          await api(`orders/${o.id}/cancelled`, 'POST'); 
                          load(); 
                          window.dispatchEvent(new Event('reload'));
                        }
                      })}
                    >
                      ↩ Return
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    {invoice && <OrderInvoice order={invoice} settings={settings} money={money} close={() => setInvoice(null)} />}
  </div>;
}








const blank = { name: '', category: '', description: '', price: '', buyPrice: '', oldPrice: '', unit: '', stock: '', images: [] };

function ShopSettings({ data, reload }) {
  const [s, setS] = useState({ ...data.settings, username: '', password: '' });
  const [newUnit, setNewUnit] = useState(''), [newCat, setNewCat] = useState('');
  const units = data.units || [], categories = data.categories || [];
  const saveList = run(async patch => { await api('settings', 'PUT', patch); await reload(); });
  const field = (obj, set, key, label, type = 'text') => <label>{label}<input type={type} step="any" value={obj[key] ?? ''} onChange={e => set({ ...obj, [key]: e.target.value })} /></label>;
  const addTo = (key, list, value, reset) => { const v = value.trim(); reset(''); if (!v || list.some(x => x.toLowerCase() === v.toLowerCase())) return; saveList({ [key]: [...list, v] }); };
  
  return <>
    <div className="box"><h2>Shop settings</h2>
      {field(s, setS, 'name', 'Shop name')}{field(s, setS, 'currency', 'Currency')}
      <label>Logo<input type="file" accept="image/*" onChange={run(async e => setS({ ...s, logo: await shrink(e.target.files[0], 200) }))} /></label>
      {s.logo && <img className="thumb" src={s.logo} alt="Logo" />}
      {field(s, setS, 'username', 'New username (optional)')}{field(s, setS, 'password', 'New password (optional)', 'password')}
      <button className="cta" onClick={run(async () => { await api('settings', 'PUT', s); await reload(); alert('Saved'); })}>Save settings</button>
    </div>
    <div className="box"><h2>Units &amp; categories</h2>
      <label>Units</label>
      <div className="row"><input value={newUnit} onChange={e => setNewUnit(e.target.value)} placeholder="e.g. kg, pcs, box" /><button type="button" onClick={() => addTo('units', units, newUnit, setNewUnit)}>+ Add unit</button></div>
      <div className="chips">{units.map(u => <span className="chip" key={u}>{u}<button type="button" onClick={() => saveList({ units: units.filter(x => x !== u) })}>✕</button></span>)}</div>
      <label>Categories</label>
      <div className="row"><input value={newCat} onChange={e => setNewCat(e.target.value)} placeholder="e.g. Drinks, Snacks" /><button type="button" onClick={() => addTo('categories', categories, newCat, setNewCat)}>+ Add category</button></div>
      <div className="chips">{categories.map(c => <span className="chip" key={c}>{c}<button type="button" onClick={() => saveList({ categories: categories.filter(x => x !== c) })}>✕</button></span>)}</div>
    </div>
  </>;
}

function ProductSettings({ data, reload }) {
  const [p, setP] = useState(blank);
  const units = data.units || [], categories = data.categories || [];
  const field = (obj, set, key, label, type = 'text') => <label>{label}<input type={type} step="any" value={obj[key] ?? ''} onChange={e => set({ ...obj, [key]: e.target.value })} /></label>;
  const unitList = [...new Set([...units, ...(p.unit ? [p.unit] : [])])];
  const editing = !!p.id;
  
  return <>
    <div className="box"><h2>{editing ? 'Edit product #' + p.id : 'Add product'}</h2>
      {field(p, setP, 'name', 'Name')}
      <label>Category<input list="category-list" value={p.category} onChange={e => setP({ ...p, category: e.target.value })} /></label>
      <datalist id="category-list">{categories.map(c => <option key={c} value={c} />)}</datalist>
      {field(p, setP, 'description', 'Description')}
      {field(p, setP, 'price', 'Selling Price (پلورنې قیمت)', 'number')}
      {field(p, setP, 'buyPrice', 'Cost Price (د اخیستلو قیمت)', 'number')}
      {field(p, setP, 'oldPrice', 'Old price (optional)', 'number')}
      <label>Unit<select value={p.unit ?? ''} onChange={e => setP({ ...p, unit: e.target.value })}><option value="">— none —</option>{unitList.map(u => <option key={u} value={u}>{u}</option>)}</select></label>
      {field(p, setP, 'stock', 'Stock', 'number')}
      <label>Images<input type="file" accept="image/*" multiple onChange={run(async e => { const added = await Promise.all([...e.target.files].map(f => shrink(f, 600))); setP(v => ({ ...v, images: [...v.images, ...added] })); e.target.value = ''; })} /></label>
      <div className="row">{p.images.map((src, n) => <img key={n} className="thumb" src={src} alt="" title="Click to remove" onClick={() => setP({ ...p, images: p.images.filter((_, i) => i !== n) })} />)}</div>
      <div className="row">
        <button className="cta" style={{ flex: 1 }} onClick={run(async () => { await api('products', 'POST', { ...p, price: +p.price, buyPrice: +p.buyPrice, oldPrice: +p.oldPrice, stock: +p.stock }); setP(blank); await reload(); })}>{editing ? 'Update product' : 'Save product'}</button>
        {editing && <button type="button" style={{ flex: 1 }} onClick={() => setP(blank)}>Cancel</button>}
      </div>
    </div>
    <div className="box"><h2>All products ({data.products.length})</h2>
      {data.products.map(x => <div className="row" key={x.id} style={{ borderTop: '1px solid #eef1f1', paddingTop: 8 }}>
        <img className="thumb" src={x.images[0]} alt="" /><span style={{ flex: 1 }}>{x.name}<br /><small className="mute">{x.category} · {x.stock}{x.unit ? ' ' + x.unit : ''}</small></span>
        <button onClick={() => { setP(x); scrollTo(0, 0); }}>Edit</button>
        <button onClick={run(async () => { if (confirm('Delete ' + x.name + '?')) { await api('products/' + x.id, 'DELETE'); if (p.id === x.id) setP(blank); await reload(); } })}>Delete</button>
      </div>)}
    </div>
  </>;
}

function Settings({ data, reload }) {
  const [tab, setTab] = useState('shop');
  return <>
    <div className="box" style={{ padding: 6 }}>
      <div className="row" style={{ gap: 6 }}>
        <button style={{ flex: 1 }} className={tab === 'shop' ? 'on' : ''} onClick={() => setTab('shop')}>🏪 Shop &amp; units</button>
        <button style={{ flex: 1 }} className={tab === 'products' ? 'on' : ''} onClick={() => setTab('products')}>📦 Products</button>
      </div>
    </div>
    {tab === 'shop' && <ShopSettings data={data} reload={reload} />}
    {tab === 'products' && <ProductSettings data={data} reload={reload} />}
  </>;
}

function App() {
  const [data, setData] = useState(), [page, setPage] = useState('shop'), [cat, setCat] = useState(''), [open, setOpen] = useState(), [cart, setCart] = useState([]), [, refresh] = useState(0);
  const reload = run(async () => { const d = await api('data'); setData(d); document.title = d.settings.name; });
  
  useEffect(() => { 
    reload(); 
    const onUnauth = () => refresh(n => n + 1);
    addEventListener('reload', reload); addEventListener('unauthorized', onUnauth);
    return () => { removeEventListener('reload', reload); removeEventListener('unauthorized', onUnauth); }
  }, []);
  
  if (!data) return <p>Loading…</p>;
  const { settings, products } = data, money = n => settings.currency + Number(n).toFixed(2);
  const cats = [...new Set(products.map(p => p.category))];
  const add = (p, qty) => { setCart(c => [...c.filter(i => i.id !== p.id), { id: p.id, name: p.name, price: p.price, unit: p.unit || '', qty: qty + (c.find(i => i.id === p.id)?.qty || 0) }]); setOpen(); };
  const card = (key, img, label, price, click) => <button className="card" key={key} onClick={click}><img src={img} alt="" /><span>{label}</span>{price && <b>{price}</b>}</button>;
  const needLogin = page !== 'shop' && !token;
  
  // دلته مو د ډشبورډ لپاره پلنوالی (maxWidth) زیات کړی دی
  return <>
    <header>{settings.logo && <img src={settings.logo} alt="" />}<h1>{settings.name}</h1></header>
    <nav>{['shop', 'cart', 'dashboard', 'settings'].map(n => <button key={n} className={page === n ? 'on' : ''} onClick={() => { setPage(n); setCat(''); if (n === 'shop') reload(); }}>{n}{n === 'cart' && cart.length ? ` (${cart.length})` : ''}</button>)}</nav>
    
    <main style={{ maxWidth: page === 'dashboard' ? '1200px' : '720px' }}>
      {needLogin && <Login done={() => refresh(n => n + 1)} />}
      {page === 'shop' && <>
        <div className="row cats">
          <button className={cat === '' ? 'on' : ''} onClick={() => setCat('')}>All</button>
          {cats.map(c => <button key={c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>{c}</button>)}
        </div>
        <div className="grid">
          {products.filter(p => !cat || p.category === cat).map(p => card(p.id, p.images[0], p.name, <>{money(p.price)}{p.unit && <small> / {p.unit}</small>}</>, () => setOpen(p)))}
        </div>
        {!products.length && <p>No products yet. Add them in Settings → Products.</p>}
      </>}

      {page === 'cart' && !needLogin && <form className="box" onSubmit={run(async e => {
        e.preventDefault();
        await api('orders', 'POST', { ...Object.fromEntries(new FormData(e.target)), items: cart });
        setCart([]); setPage('dashboard');
      })}>
        <h2>New order</h2>
        {cart.map(i => <div className="row" key={i.id}><span>{withUnit(i.qty, i.unit)} × {i.name}</span><b>{money(i.qty * i.price)}</b><button type="button" onClick={() => setCart(cart.filter(c => c !== i))}>✕</button></div>)}
        <h3>Total {money(cart.reduce((n, i) => n + i.qty * i.price, 0))}</h3>
        <input name="shopkeeper" placeholder="Shopkeeper name" required /><input name="phone" placeholder="Phone" /><input name="address" placeholder="Shop address" required />
        <button className="cta" disabled={!cart.length}>Place order</button>
      </form>}

      {page === 'dashboard' && !needLogin && <Dashboard products={products} money={money} settings={settings} />}
      {page === 'settings' && !needLogin && <Settings data={data} reload={reload} />}
    </main>
    {open && <Product p={open} money={money} close={() => setOpen()} add={add} />}
  </>;
}
createRoot(document.getElementById('root')).render(<App />);
