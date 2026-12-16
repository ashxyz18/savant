const http = require('http');
const fs = require('fs');
const { spawn } = require('child_process');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9261;
const BASE = process.argv[2] || 'http://localhost:3121';
const OUT = process.env.TEMP + '\\redesign-' + Date.now() + '.json';
const PAGES = [
  { name: 'home', url: BASE + '/' },
  { name: 'product', url: BASE + '/products/view?id=cf77467fce315a14' },
  { name: 'cart', url: BASE + '/cart' },
  { name: 'checkout', url: BASE + '/checkout' },
  { name: 'login', url: BASE + '/login' },
  { name: 'signup', url: BASE + '/signup' },
];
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
    '--user-data-dir=' + process.env.TEMP + '\\redesign-check',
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
    let id = 0; const pending = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    });
    const send = (method, params = {}) => new Promise((res) => {
      const mid = ++id; pending.set(mid, res);
      ws.send(JSON.stringify({ id: mid, method, params }));
    });
    const evalJs = async (expression, awaitPromise = false) => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
      return r.result?.result?.value ?? ('ERR:' + (r.result?.exceptionDetails?.exception?.description || r.result?.exceptionDetails?.text || 'unknown'));
    };
    await send('Page.enable');
    await send('Runtime.enable');
    const results = [];
    for (const p of PAGES) {
      await send('Page.navigate', { url: p.url });
      await sleep(6500);
      const info = await evalJs(`(function(){var nav=document.querySelector('nav');var cs=nav?getComputedStyle(nav):null;var h=document.querySelector('h1,h2');var body=getComputedStyle(document.body);return JSON.stringify({path:location.pathname,title:document.title.slice(0,60),heading:(h?h.textContent.trim().slice(0,60):''),bodyBg:body.backgroundColor,bodyFont:body.fontFamily.slice(0,40),navBg:cs?cs.backgroundColor:null,hasHero:!!document.querySelector('.hero-video'),imgs:document.images.length,hOverflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+2});})()`);
      console.log(p.name + ':', info);
      results.push({ name: p.name, info });
    }
    // Mobile width check on home
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url: BASE + '/' });
    await sleep(7000);
    console.log('mobile home:', await evalJs(`(function(){return JSON.stringify({w:innerWidth,overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+2,nav:!!document.querySelector('nav'),bottomBar:document.body.innerText.includes('Home')&&document.body.innerText.includes('Account')});})()`));
    fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
    console.log('WROTE', OUT);
    ws.close();
  } finally { proc.kill(); }
  process.exit(0);
}
main().catch((e) => { console.error('ERR', e.message); process.exit(1); });
