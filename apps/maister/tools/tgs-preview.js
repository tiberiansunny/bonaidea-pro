const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs'), path = require('path'), zlib = require('zlib');
(async () => {
  const lib = fs.readFileSync(path.join(__dirname, '../../node_modules/lottie-web/build/player/lottie_light.min.js'), 'utf8');
  const dir = path.join(__dirname, '../public/tgs'); const files = fs.readdirSync(dir).filter(f => f.endsWith('.tgs'));
  const data = {}; files.forEach(f => data[f] = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, f))).toString()));
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 160 * files.length } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.setContent(`<body style="margin:0;background:#e9ece8"><script>${lib}</script><div id=g></div></body>`);
  await p.evaluate((data) => {
    const g = document.getElementById('g');
    Object.entries(data).forEach(([n, a]) => {
      const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:4px;align-items:center;height:160px'; row.innerHTML = '<b style="width:110px;font:12px sans-serif">' + n + '</b>'; g.appendChild(row);
      [0, .2, .4, .6, .8, .99].forEach(fr => { const c = document.createElement('div'); c.style.cssText = 'width:150px;height:150px;background:#fff;outline:1px solid #ccc'; row.appendChild(c);
        const an = lottie.loadAnimation({ container: c, renderer: 'svg', loop: false, autoplay: false, animationData: JSON.parse(JSON.stringify(a)) }); an.goToAndStop(Math.floor(fr * (a.op - 1)), true); });
    });
  }, data);
  await p.waitForTimeout(500); await p.screenshot({ path: '/tmp/tgs.png' }); console.log('errs', errs); await b.close();
})();
