const http = require('http');
const { spawn } = require('child_process');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9263;
const BASE = process.argv[2] || 'http://localhost:3121';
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
    '--user-data-dir=' + process.env.TEMP + '\\redesign-check2',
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
    const evalJs = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      return r.result?.result?.value ?? ('ERR:' + (r.result?.exceptionDetails?.exception?.description || r.result?.exceptionDetails?.text || 'unknown'));
    };
    await send('Page.enable');
    await send('Runtime.enable');

    // 1) Product page via the app's exact URL shape
    await send('Page.navigate', { url: BASE + '/products/view/?id=cf77467fce315a14' });
    await sleep(9000);
    console.log('PRODUCT:', await evalJs(`(function(){var h=document.querySelector('h1');var bg=getComputedStyle(document.body).backgroundColor;var buy=[...document.querySelectorAll('button')].some(function(b){return /Buy Now/i.test(b.textContent||'');});return JSON.stringify({path:location.pathname,heading:h?h.textContent.trim().slice(0,70):null,headingFont:h?getComputedStyle(h).fontFamily.slice(0,45):null,bodyBg:bg,hasBuyNow:buy,overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+2});})()`));

    // 2) Quick View from home
    await send('Page.navigate', { url: BASE + '/' });
    await sleep(8000);
    console.log('QUICKVIEW:', await evalJs(`(async function(){var btns=[...document.querySelectorAll('button')];var qv=btns.find(function(b){return /Quick View/i.test(b.getAttribute('aria-label')||b.textContent||'');});if(!qv)return 'no quick view button';qv.click();await new Promise(function(r){setTimeout(r,3500);});var modal=document.body.innerText.includes('View Full Details');var bg=[...document.querySelectorAll('div')].map(function(d){return getComputedStyle(d).backgroundColor;}).filter(function(c){return c==='rgb(251, 248, 241)';}).length;return JSON.stringify({opened:modal,ivorySurfaces:bg});})()`));

    // 3) Mobile bottom bar
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url: BASE + '/' });
    await sleep(8000);
    console.log('MOBILE:', await evalJs(`(function(){var navs=[...document.querySelectorAll('nav')];var bottom=navs.find(function(n){var r=n.getBoundingClientRect();return r.bottom>=innerHeight-2&&r.top>innerHeight-120;});var labels=bottom?bottom.innerText.replace(/\\s+/g,' ').trim():null;return JSON.stringify({w:innerWidth,overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+2,bottomBarPresent:!!bottom,bottomBarLabels:labels,bottomBarBg:bottom?getComputedStyle(bottom).backgroundColor:null});})()`));

    ws.close();
  } finally { proc.kill(); }
  process.exit(0);
}
main().catch((e) => { console.error('ERR', e.message); process.exit(1); });
