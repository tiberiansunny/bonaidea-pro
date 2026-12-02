// Макет Telegram Bot API для локального тесту: записує всі виклики в /tmp/tg-calls.json.
const http = require('http'), fs = require('fs');
const LOG = '/tmp/tg-calls.json'; fs.writeFileSync(LOG, '[]');
let n = 0;
http.createServer((req, res) => {
  let body = []; req.on('data', c => body.push(c)); req.on('end', () => {
    const raw = Buffer.concat(body), method = req.url.split('/').pop();
    const ct = req.headers['content-type'] || '';
    let parsed = null; if (ct.includes('json')) { try { parsed = JSON.parse(raw.toString()); } catch (e) { } }
    const entry = { method, multipart: ct.includes('multipart'), body: parsed, bytes: raw.length, hasTgs: raw.includes(Buffer.from('"tgs":1')) || raw.includes(Buffer.from([0x1f, 0x8b])) };
    const all = JSON.parse(fs.readFileSync(LOG)); all.push(entry); fs.writeFileSync(LOG, JSON.stringify(all, null, 1));
    let result = true;
    if (method === 'sendSticker') result = { message_id: ++n, sticker: { file_id: 'FILE_ID_' + n } };
    if (method === 'sendMessage') result = { message_id: ++n };
    // користувач 333 заблокував бота
    if (parsed && parsed.chat_id === 333) { res.writeHead(403, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' })); }
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: true, result }));
  });
}).listen(8790, '127.0.0.1', () => console.log('mock tg on 8790'));
