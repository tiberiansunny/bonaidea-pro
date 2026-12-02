// Збірка Telegram-версії: tg/public/index.html (гра) + tg/public/admin.html (статистика) + tgs/*.tgs.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..'), src = p => fs.readFileSync(path.join(root, 'src', p), 'utf8');
const nm = p => path.join(root, 'node_modules', p), b64 = p => fs.readFileSync(nm(p)).toString('base64');
const OUT = path.join(__dirname, '..', 'public');
const fonts = [['Manrope', 400], ['Manrope', 600], ['Manrope', 800], ['Unbounded', 500], ['Unbounded', 700]].map(([f, w]) => ['cyrillic', 'latin'].map(sub => {
  const ur = sub === 'cyrillic' ? 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116' : 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2190-2199,U+2212,U+2215';
  return `@font-face{font-family:'${f}';font-style:normal;font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${b64(`@fontsource/${f.toLowerCase()}/files/${f.toLowerCase()}-${sub}-${w}-normal.woff2`)}) format('woff2');unicode-range:${ur}}`;
}).join('')).join('\n');
const safe = s => s.replace(/<\/script/gi, '<\\/script');
const lottieLib = fs.readFileSync(nm('lottie-web/build/player/lottie_light.min.js'), 'utf8');
const pako = fs.readFileSync(nm('pako/dist/browser/pako_inflate.umd.min.js'), 'utf8');
const tgs = fs.readFileSync(path.join(__dirname, '..', 'build-tgs.json'), 'utf8');
const js = ['head.js', 'widgets-a.js', 'widgets-b.js', 'engine-core.js', 'tgs.js', 'tg.js', 'course-elektryka.js', 'engine-ui.js'].map(f => `/* ${f} */\n` + src(f)).join('\n');
const html = `<!DOCTYPE html>
<html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no">
<title>Майстер з нуля — Електрика</title><meta name="theme-color" content="#E9ECE8">
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<script src="/config.js"></script>
<style>${fonts}\n${src('styles.css')}</style></head>
<body><div id="app"></div><noscript>Для гри потрібен JavaScript.</noscript>
<script>${safe(lottieLib)}</script>
<script>${safe(pako)}</script>
<script>window.MZ_TGS=${tgs};</script>
<script>${safe(js)}</script>
</body></html>`;
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.html'), html);
const admin = fs.readFileSync(path.join(__dirname, '..', 'admin', 'admin.html'), 'utf8').replace('%%COURSE%%', () => safe(src('head.js') + '\n' + src('course-elektryka.js')));
fs.writeFileSync(path.join(OUT, 'admin.html'), admin);
fs.writeFileSync(path.join(root, 'build', 'tg-app.js'), js);
console.log('tg built', (html.length / 1024).toFixed(0) + ' KB', 'admin', (admin.length / 1024).toFixed(0) + ' KB');
