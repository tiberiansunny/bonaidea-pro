/* Програвач TGS (Telegram animated stickers = gzip Lottie) у застосунку.
   MZ.TGS = { name: base64(gzip(json)) } вбудовується при збірці. Розпаковка: DecompressionStream або pako. */
(function () {
  if (!window.MZ_TGS) return;
  MZ.TGS = window.MZ_TGS;
  const cache = {}, live = new Set();
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  async function gunzip(b64) {
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    if (window.DecompressionStream) {
      const s = new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'));
      return await new Response(s).text();
    }
    return window.pako.inflate(bin, { to: 'string' });
  }
  MZ.tgsData = async (name) => {
    if (!cache[name]) cache[name] = gunzip(MZ.TGS[name]).then(t => JSON.parse(t));
    return JSON.parse(JSON.stringify(await cache[name])); // lottie мутує дані — даємо копію
  };
  async function hydrate(el) {
    el.classList.add('on');
    const name = el.dataset.tgs; if (!MZ.TGS[name] || !window.lottie) return;
    try {
      const data = await MZ.tgsData(name); if (!el.isConnected) return;
      const a = lottie.loadAnimation({ container: el, renderer: 'svg', loop: el.dataset.loop !== '0', autoplay: !reduce, animationData: data, rendererSettings: { preserveAspectRatio: 'xMidYMid meet' } });
      if (reduce) a.goToAndStop(Math.floor(data.op * 0.3), true);
      a.__el = el; live.add(a);
    } catch (e) { /* без анімації — не критично */ }
  }
  function sweep() { live.forEach(a => { if (!a.__el.isConnected) { try { a.destroy(); } catch (e) { } live.delete(a); } }); }
  const scan = () => { document.querySelectorAll('[data-tgs]:not(.on)').forEach(hydrate); sweep(); };
  new MutationObserver(() => scan()).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('DOMContentLoaded', scan);
})();
