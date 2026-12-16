const http = require('http');
const { spawn } = require('child_process');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9269;
const BASE = process.argv[2] || 'http://localhost:3121';
const ID = 'cf77467fce315a14';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (path) => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path }, (r) => {
    let d = ''; r.on('data', (c) => d += c); r.on('end', () => res(d));
  }).on('error', rej);
});
async function main() {
  const proc = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=' + process.env.TEMP + '\\redesign-check5',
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
    let mid = 0; const pending = new Map(); const netLog = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
      if (msg.method === 'Network.requestWillBeSent') netLog.push('REQ ' + msg.params.request.url.slice(0, 110));
      if (msg.method === 'Network.responseReceived') netLog.push('RES ' + msg.params.response.status + ' ' + msg.params.response.url.slice(0, 110));
      if (msg.method === 'Network.loadingFailed') netLog.push('FAIL ' + (msg.params.errorText || '') + ' ' + (msg.params.type || ''));
      if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        netLog.push('EXC ' + (d?.exception?.description || d?.text || '').slice(0, 180));
      }
      if (msg.method === 'Runtime.consoleAPICalled') {
        const args = (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 160);
        if (args) netLog.push('CON ' + msg.params.type + ' ' + args);
      }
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
    await send('Network.enable');

    // --- Product page with network/console capture ---
    await send('Page.navigate', { url: BASE + '/products/view/?id=' + ID });
    await sleep(12000);
    console.log('PRODUCT now at:', await evalJs(`location.pathname + location.search`));
    console.log('PRODUCT diag:', await evalJs(`JSON.stringify({h1:(document.querySelector('h1')||{}).textContent||null, hasBuyNow:[...document.querySelectorAll('button')].some(function(b){return /Buy Now/i.test(b.textContent||'');}), start:document.body.innerText.slice(0,140).replace(/\\s+/g,' ')})`));
    console.log('--- network/console (last 25) ---');
    netLog.slice(-25).forEach((l) => console.log(l));

    // --- Quick View with REAL mouse hover (Input.dispatchMouseEvent) ---
    netLog.length = 0;
    await send('Page.navigate', { url: BASE + '/' });
    const t0 = Date.now();
    while (Date.now() - t0 < 40000) {
      const v = await evalJs(`(function(){return [...document.querySelectorAll('button')].some(function(b){return /Quick View/i.test(b.textContent||'');});})()`);
      if (v === true) break;
      await sleep(600);
    }
    const rect = await evalJs(`(function(){
      var qv=[...document.querySelectorAll('button')].find(function(b){return /Quick View/i.test(b.textContent||'');});
      if(!qv) return null;
      qv.scrollIntoView({block:'center'});
      var r=qv.getBoundingClientRect();
      return JSON.stringify({x:r.left+r.width/2, y:r.top+r.height/2, w:r.width, h:r.height});
    })()`);
    console.log('QV rect:', rect);
    let pt = null; try { pt = JSON.parse(rect); } catch {}
    if (pt) {
      await sleep(1400);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y });
      await sleep(700);
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
      let opened = false;
      const t1 = Date.now();
      while (Date.now() - t1 < 15000) {
        const v = await evalJs(`document.body.innerText.includes('View Full Details')`);
        if (v === true) { opened = true; break; }
        await sleep(600);
      }
      console.log('QUICKVIEW modalOpen:', opened);
      console.log('QV diag:', await evalJs(`JSON.stringify({detail:document.body.innerText.includes('View Full Details'), path:location.pathname})`));
    }
    console.log('--- qv network/console (last 15) ---');
    netLog.slice(-15).forEach((l) => console.log(l));
    ws.close();
  } finally { proc.kill(); }
  process.exit(0);
}
main().catch((e) => { console.error('ERR', e.message); process.exit(1); });
