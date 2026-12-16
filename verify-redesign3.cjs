const http = require('http');
const { spawn } = require('child_process');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9265;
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
    '--user-data-dir=' + process.env.TEMP + '\\redesign-check3',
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
      const res = r.result?.result;
      return res?.value ?? ('ERR:' + (r.result?.exceptionDetails?.exception?.description || r.result?.exceptionDetails?.text || JSON.stringify(r.result).slice(0, 200)));
    };
    const waitFor = async (expr, timeoutMs = 40000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        const v = await evalJs(expr);
        if (typeof v === 'string' && v && v !== 'false' && !v.startsWith('ERR')) return v;
        await sleep(600);
      }
      return null;
    };
    await send('Page.enable');
    await send('Runtime.enable');

    // 1) Home product cards
    await send('Page.navigate', { url: BASE + '/' });
    const cards = await waitFor(`(function(){var btns=[...document.querySelectorAll('button')];var qv=btns.filter(function(b){return /Quick View/i.test(b.textContent||'');}).length;var pb=btns.filter(function(b){return /Buy Now/i.test(b.textContent||'');}).length;return (qv>0||pb>0)?JSON.stringify({qv:qv,pb:pb,imgs:document.images.length}):null;})()`);
    console.log('HOME cards:', cards || 'NONE FOUND');

    // 2) Quick View via hover + click
    const qvResult = await evalJs(`(async function(){
      function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
      var qv=[...document.querySelectorAll('button')].find(function(b){return /Quick View/i.test(b.textContent||'');});
      if(!qv) return 'no-qv-button';
      qv.scrollIntoView({block:'center'});
      await sleep(1400);
      qv.click();
      for(var i=0;i<28;i++){ await sleep(500); if(document.body.innerText.includes('View Full Details')) break; }
      return JSON.stringify({modalOpen:document.body.innerText.includes('View Full Details'), bodyBg:getComputedStyle(document.body).backgroundColor});
    })()`);
    console.log('QUICKVIEW:', qvResult);
    await evalJs(`(function(){var b=[...document.querySelectorAll('button')].find(function(x){return /Close quick view/i.test(x.getAttribute('aria-label')||'');});if(b)b.click();return 'closed:'+!!b;})()`);
    await sleep(800);

    // 3) Product page (known id from earlier session verification)
    await send('Page.navigate', { url: BASE + '/products/view/?id=' + ID });
    const prod = await waitFor(`(function(){var h=document.querySelector('h1');var buy=[...document.querySelectorAll('button')].some(function(b){return /Buy Now/i.test(b.textContent||'');});if(buy&&h&&location.pathname.includes('products'))return JSON.stringify({path:location.pathname,heading:h.textContent.trim().slice(0,70),headingFont:getComputedStyle(h).fontFamily.slice(0,45),overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+2});return null;})()`);
    console.log('PRODUCT:', prod || 'NOT LOADED');
    console.log('PRODUCT diag:', await evalJs(`JSON.stringify({path:location.pathname+'?'+location.search,h1:(document.querySelector('h1')||{}).textContent||null,bodyStart:document.body.innerText.slice(0,160).replace(/\\s+/g,' ')})`));
    ws.close();
  } finally { proc.kill(); }
  process.exit(0);
}
main().catch((e) => { console.error('ERR', e.message); process.exit(1); });
