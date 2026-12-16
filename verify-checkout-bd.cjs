const http = require('http');
const { spawn } = require('child_process');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9267;
const BASE = process.argv[2] || 'http://localhost:3121';
const ID = 'cf77467fce315a14';
const get = (path) => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, (r) => {
    let d = ''; r.on('data', (c) => d += c); r.on('end', () => res(d));
  }).on('error', rej);
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const proc = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=' + process.env.TEMP + '\\redesign-check4',
    '--window-size=1440,1000', 'about:blank',
  ], { stdio: 'ignore' });
  try {
    let targets = null;
    for (let i = 0; i < 30; i++) {
      try { targets = JSON.parse(await get('/json/list')); break; } catch { await sleep(500); }
    }
    if (!targets) throw new Error('CDP endpoint never came up');
    const page = targets.find((t) => t.type === 'page') || targets[0];
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    let mid = 0; const pending = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    });
    const send = (method, params = {}) => new Promise((res) => {
      const m = ++mid; pending.set(m, res);
      ws.send(JSON.stringify({ id: m, method, params }));
    });
    const evalJs = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      const res = r.result?.result;
      return res?.value ?? ('ERR:' + (r.result?.exceptionDetails?.exception?.description || r.result?.exceptionDetails?.text || 'unknown'));
    };
    await send('Page.enable');
    await send('Runtime.enable');

    // Fake a signed-in profile response so the checkout form renders (GET only, no writes).
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `
      try {
        var origFetch = window.fetch.bind(window);
        window.fetch = function(url, opts) {
          if (String(url).includes('/auth/profile')) {
            return Promise.resolve(new Response(JSON.stringify({name:'Arif Rahman', email:'arif.rahman@example.com', phone:'01XXXXXXXXX', role:'customer'}), {headers:{'Content-Type':'application/json'}}));
          }
          return origFetch(url, opts);
        };
      } catch(e) {}
    ` });

    await send('Page.navigate', { url: BASE + '/' });
    await sleep(6000);
    const sample = await evalJs(`(async function(){
      try{
        var res=await fetch('https://savant-backend-kgxl.onrender.com/api/products/${ID}');
        var data=await res.json();
        return JSON.stringify({name:data.name||'Product',price:data.price||1000,images:data.images||[],sku:data.sku||''});
      }catch(e){ return 'ERR '+e.message; }
    })()`);
    console.log('API sample:', String(sample).slice(0, 260));
    let p = null; try { p = JSON.parse(sample); } catch {}
    if (!p || !p.name) { console.log('CHECKOUT: skipped (no product data)'); ws.close(); proc.kill(); process.exit(0); }

    await evalJs(`(function(){
      var item={product:{_id:'${ID}', name:${JSON.stringify(p.name)}, price:${Number(p.price) || 1000}, images:${JSON.stringify(p.images || [])}, sku:${JSON.stringify(p.sku || '')}}, quantity:1, selectedSize:null, selectedColor:null, selectedColorImage:null};
      localStorage.setItem('roseo_cart', JSON.stringify([item]));
      localStorage.setItem('roseo_token', 'ui-check-token');
      return 'seeded';
    })()`);
    await send('Page.navigate', { url: BASE + '/checkout' });
    const t0 = Date.now(); let chk = null;
    while (Date.now() - t0 < 30000) {
      const v = await evalJs(`(function(){
        var ph=[...document.querySelectorAll('input')].map(function(i){return i.getAttribute('placeholder')||'';});
        var labels=[...document.querySelectorAll('label')].map(function(l){return l.textContent.trim();});
        return JSON.stringify({path:location.pathname,placeholders:ph.filter(Boolean),labels:labels.slice(0,14)});
      })()`);
      if (v && String(v).includes('Dhaka')) { chk = v; break; }
      await sleep(700);
    }
    console.log('CHECKOUT form:', chk || 'FORM NOT FOUND');
    console.log('CHECKOUT diag:', await evalJs(`JSON.stringify({path:location.pathname,head:document.body.innerText.slice(0,220).replace(/\\s+/g,' ')})`));
    ws.close();
  } finally { proc.kill(); }
  process.exit(0);
}
main().catch((e) => { console.error('ERR', e.message); process.exit(1); });
