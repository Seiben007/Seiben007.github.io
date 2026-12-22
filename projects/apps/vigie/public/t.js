/* Vigie : traceur de visites, sans cookie ni identifiant durable.
   <script defer src="https://seiben007.github.io/vigie/t.js" data-site="ID" data-key="CLÉ"></script>
   - ne fait rien si le visiteur demande à ne pas être suivi (Do Not Track, Global Privacy Control) ;
   - avec data-key, chiffre la visite pour la clé publique du site avant de l'envoyer
     (ECDH P-256 → HKDF → AES-GCM) : le relais ne peut pas la lire ;
   - envoie 2 messages par page : à l'affichage (page, source, appareil, performance, réseau)
     et en partant (durée, erreurs JavaScript). */
(() => {
  const me = document.currentScript;
  const API = '__VIGIE_API__';
  if (!me || !API.startsWith('http')) return;
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl || navigator.webdriver) return;
  if (/bot|crawl|spider|headless|lighthouse/i.test(navigator.userAgent)) return;
  const site = me.dataset.site, pub = me.dataset.key;
  if (!site) return;
  const te = new TextEncoder();
  const b64e = (b) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b64d = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const S = crypto.subtle;
  async function seal(obj) {
    const p = await S.importKey('raw', b64d(pub), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const e = await S.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const hk = await S.importKey('raw', await S.deriveBits({ name: 'ECDH', public: p }, e.privateKey, 256), 'HKDF', false, ['deriveKey']);
    const k = await S.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: te.encode('vigie-v1') }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv }, k, te.encode(JSON.stringify(obj))));
    const epk = new Uint8Array(await S.exportKey('raw', e.publicKey));
    const out = new Uint8Array(77 + ct.length);
    out.set(epk); out.set(iv, 65); out.set(ct, 77);
    return b64e(out);
  }
  async function send(k, data) {
    try {
      const body = JSON.stringify({ s: site, k, e: pub ? await seal(data) : data });
      if (!navigator.sendBeacon?.(API + '/vigie/c', body)) fetch(API + '/vigie/c', { method: 'POST', body, keepalive: true, mode: 'no-cors' });
    } catch { /* jamais de gêne pour le site */ }
  }
  const r2 = (x) => (x == null ? undefined : Math.round(x));
  let lcp, cls = 0, er = 0, sent = false, shownAt = performance.now(), visible = 0;
  try { new PerformanceObserver((l) => { const a = l.getEntries(); lcp = a[a.length - 1].startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch { /* navigateur ancien */ }
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); } catch { /* navigateur ancien */ }
  addEventListener('error', () => { er++; });
  addEventListener('unhandledrejection', () => { er++; });
  const path = location.pathname.replace(/\/index\.html$/, '/').slice(0, 80);
  let fresh = 0;
  try { fresh = sessionStorage.getItem('vigie') ? 0 : 1; sessionStorage.setItem('vigie', '1'); } catch { fresh = 1; }
  function view() {
    if (sent) return;
    sent = true;
    const nav = performance.getEntriesByType('navigation')[0] || {};
    const c = navigator.connection || {};
    let ref = '';
    try { const u = new URL(document.referrer); if (u.host !== location.host) ref = u.hostname.replace(/^www\./, ''); } catch { /* accès direct */ }
    const w = Math.min(screen.width, screen.height);
    send('v', {
      p: path, r: ref, n: fresh, l: (navigator.language || '').slice(0, 2),
      d: w < 600 ? 'm' : (w < 1000 && matchMedia('(pointer:coarse)').matches ? 't' : 'd'),
      dk: matchMedia('(prefers-color-scheme: dark)').matches ? 1 : 0,
      ttfb: r2(nav.responseStart), load: r2(nav.loadEventEnd || undefined), lcp: r2(lcp), cls: Math.round(cls * 1000) / 1000,
      pr: nav.nextHopProtocol || undefined, ct: c.effectiveType, dl: c.downlink, rtt: c.rtt,
    });
  }
  const ready = () => setTimeout(view, 2500);
  if (document.readyState === 'complete') ready(); else addEventListener('load', ready, { once: true });
  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      view();
      visible += performance.now() - shownAt;
      send('x', { p: path, du: Math.round(visible / 1000), er });
    } else shownAt = performance.now();
  });
})();
