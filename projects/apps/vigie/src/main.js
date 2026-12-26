// Vigie : tableau de bord de suivi d'un site (visites, performance, réseau, disponibilité).
// La démo lit les données anonymes du portfolio ; un site relié est lu avec son jeton,
// puis déchiffré ici avec sa clé privée (voir keys.js). Rien n'est calculé sur le serveur.
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './style.css';
import { T } from './i18n.js';
import { makeGlobe } from './globe.js';
import { bars, line, ranking, strip, flow, showTip, hideTip } from './charts.js';
import { newSite, fingerprint, open, lockBackup, unlockBackup, listSites, saveSite, dropSite } from './keys.js';

const API = (import.meta.env.VITE_VIGIE_API || '').replace(/\/$/, '');
const TRACKER = new URL('t.js', document.baseURI).href;
const H = 3600000, DAY = 24 * H;
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let lang = (localStorage.getItem('vigie-lang') || navigator.language || 'fr').startsWith('fr') ? 'fr' : 'en';
const t = (k) => T[lang][k] ?? k;
const state = { open: new Set(), sel: null, all: false, sites: [], cur: localStorage.getItem('vigie-cur') || 'demo', days: Number(localStorage.getItem('vigie-days')) || 7, data: null, at: 0, err: false, rejected: 0 };
const cache = new Map(); // id → { events, probes, head, origin, last }

// ---------- thème ----------
const th = localStorage.getItem('vigie-theme');
if (th === 'dark' || (!th && matchMedia('(prefers-color-scheme: dark)').matches)) document.documentElement.classList.add('dark');

// ---------- données ----------
async function fetchSite(id) {
  const c = cache.get(id) || { events: [], probes: [], head: null, origin: '', last: 0 };
  const since = c.last ? c.last + 1 : Date.now() - 31 * DAY;
  const site = state.sites.find((s) => s.id === id);
  const url = API + (id === 'demo' ? '/vigie/demo' : '/vigie/s/' + id) + '?since=' + since;
  const res = await fetch(url, { headers: site ? { Authorization: 'Bearer ' + site.token } : {}, cache: 'no-store' });
  if (!res.ok) throw new Error(res.status);
  const d = await res.json();
  let evs = d.events;
  if (site) {
    // déchiffrement local : la partie du traceur et celle du relais
    evs = (await Promise.all(evs.map(async (e) => {
      const [a, g] = await Promise.all([open(site, e.c), open(site, e.g)]);
      if (!a || !g) { state.rejected++; return null; }
      return { t: e.t, k: e.k, ...a, ...g };
    }))).filter(Boolean);
  }
  c.events.push(...evs); c.probes.push(...d.probes);
  c.last = Math.max(c.last, ...d.events.map((e) => e.t), ...d.probes.map((p) => p.t), since - 1);
  c.head = d.head || c.head; c.origin = d.origin;
  const cut = Date.now() - 31 * DAY;
  c.events = c.events.filter((e) => e.t > cut); c.probes = c.probes.filter((p) => p.t > cut);
  c.fetched = Date.now();
  cache.set(id, c);
  return c;
}

const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const p75 = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * 0.75))]; };
const count = (arr, f) => { const m = new Map(); for (const x of arr) { const k = f(x); if (k != null && k !== '') m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]); };

function aggregate(c, days) {
  const now = Date.now(), from = now - days * DAY, prev = from - days * DAY;
  const views = c.events.filter((e) => e.k === 'v' && e.t >= from), exits = c.events.filter((e) => e.k === 'x' && e.t >= from);
  const pviews = c.events.filter((e) => e.k === 'v' && e.t >= prev && e.t < from);
  const probes = c.probes.filter((p) => p.t >= from).sort((a, b) => a.t - b.t);
  const sessions = views.filter((v) => v.n).length, psessions = pviews.filter((v) => v.n).length;
  const durs = exits.map((e) => e.du).filter((x) => x > 0 && x < 3600);
  const okP = probes.filter((p) => p.s >= 200 && p.s < 400);
  // seaux de temps : par heure sur 24 h, par jour sinon
  const step = days === 1 ? H : DAY, n = days === 1 ? 24 : days;
  const start = days === 1 ? Math.floor(now / H) * H - 23 * H : new Date(new Date().setHours(0, 0, 0, 0)).getTime() - (days - 1) * DAY;
  const buckets = Array.from({ length: n }, (_, i) => ({ t: start + i * step, v: 0 }));
  for (const v of views) { const i = Math.floor((v.t - start) / step); if (buckets[i]) buckets[i].v++; }
  // points de la Terre : regroupés par ville (position arrondie)
  const geo = new Map();
  for (const v of views) {
    if (v.la == null || v.lo == null) continue;
    const k = v.la.toFixed(1) + ',' + v.lo.toFixed(1);
    const g = geo.get(k) || { la: v.la, lo: v.lo, n: 0, last: 0, ci: v.ci, cc: v.cc };
    g.n++; g.last = Math.max(g.last, v.t); geo.set(k, g);
  }
  const nh = days === 1 ? 24 : Math.min(days * 24, 7 * 24);
  const hours = Array.from({ length: nh }, (_, i) => ({ t: Math.floor(now / H) * H - (nh - 1 - i) * H, ps: [] }));
  for (const p of probes) { const h = hours.find((x) => p.t >= x.t && p.t < x.t + H); if (h) h.ps.push(p); }
  return {
    views: views.length, pviewsN: pviews.length, sessions, psessions,
    dur: median(durs), ppv: sessions ? views.length / sessions : null,
    up: probes.length ? okP.length / probes.length : null, rt: median(okP.map((p) => p.ms)), probes, last: probes[probes.length - 1],
    buckets, step, geo: [...geo.values()].map((g) => ({ ...g, live: now - g.last < H })),
    live: c.events.filter((e) => e.k === 'v' && now - e.t < 5 * 60000).length,
    pages: count(views, (v) => v.p), refs: count(views, (v) => v.r || '·'), devs: count(views, (v) => v.d), langs: count(views, (v) => v.l),
    countries: count(views, (v) => v.cc), dark: views.length ? views.filter((v) => v.dk).length / views.length : null,
    vit: { ttfb: p75(views.map((v) => v.ttfb).filter((x) => x > 0)), lcp: p75(views.map((v) => v.lcp).filter((x) => x > 0)), cls: p75(views.map((v) => v.cls).filter((x) => x != null)), load: p75(views.map((v) => v.load).filter((x) => x > 0)) },
    proto: count(views, (v) => v.hp), tls: count(views, (v) => v.tl), conn: count(views, (v) => v.ct), colo: count(views, (v) => v.co), isp: count(views, (v) => v.as),
    rtt: median(views.map((v) => v.rtt).filter((x) => x > 0)), dl: median(views.map((v) => v.dl).filter((x) => x > 0)),
    hours, head: c.head, origin: c.origin,
    flows: views.filter((v) => v.cc || v.co).map((v) => ({ a: v.cc || '?', b: v.co || '?', hp: v.hp, tl: v.tl, ct: v.ct, rtt: v.rtt, live: now - v.t < H })),
  };
}

// ---------- affichage ----------
const fmtN = (n) => (n == null ? '–' : n.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB', { maximumFractionDigits: n < 10 ? 1 : 0 }));
const fmtDur = (s) => (s == null ? '–' : s < 60 ? `${Math.round(s)} ${t('s')}` : `${Math.floor(s / 60)} ${t('min')} ${String(Math.round(s % 60)).padStart(2, '0')}`);
const fmtMs = (ms) => (ms == null ? '–' : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);
const country = (cc) => { try { return new Intl.DisplayNames([lang], { type: 'region' }).of(cc) || cc; } catch { return cc; } };
const delta = (a, b) => {
  if (!b) return '';
  const d = Math.round(((a - b) / b) * 100);
  return `<span class="delta ${d >= 0 ? 'up' : 'down'}" title="${esc(t('vs'))}"><span aria-hidden="true">${d >= 0 ? '▲' : '▼'}</span> ${Math.abs(d)} %</span>`;
};
// seuils de Google pour les signaux web essentiels
const LIM = { ttfb: [800, 1800], lcp: [2500, 4000], cls: [0.1, 0.25], load: [3000, 6000] };
const grade = (k, v) => (v == null ? 'na' : v <= LIM[k][0] ? 'good' : v <= LIM[k][1] ? 'mid' : 'bad');
const ICON = { good: '✓', mid: '!', bad: '✕', na: '·' };

function shell() {
  document.documentElement.lang = lang;
  $('#app').innerHTML = `
  <header class="top">
    <div class="brand"><span class="mark" aria-hidden="true"><i></i></span><div><h1 class="g">Vigie</h1><p>${esc(t('tagline'))}</p></div></div>
    <div class="tools">
      <button class="btn ghost" id="install" hidden>${esc(t('install'))}</button>
      <button class="icon" id="lang" aria-label="${esc(t('lang'))}">${lang === 'fr' ? 'EN' : 'FR'}</button>
      <button class="icon" id="theme" aria-label="${esc(t('theme'))}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg></button>
    </div>
  </header>
  <nav class="bar" aria-label="Sites">
    <div class="sites" id="sites"></div>
    <button class="chip keyb" id="openPanel" aria-controls="panel" aria-expanded="false"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><rect x="4" y="11" width="16" height="10" rx="3" fill="currentColor"/></svg> ${esc(t('panel'))}</button>
    <div class="seg" role="group" aria-label="${esc(t('period'))}">
      ${[1, 7, 30].map((d) => `<button data-days="${d}" aria-pressed="${state.days === d}">${esc(t('p' + d))}</button>`).join('')}
    </div>
  </nav>
  <p class="note" id="note"></p>
  <section class="hero">
    <div class="card globe-card">
      <div class="globe-head"><h2 class="g">${esc(t('globe'))}</h2><p class="live" id="live"></p></div>
      <div class="globe-wrap">
        <canvas id="globe" tabindex="0" aria-label="${esc(t('globe'))}"></canvas>
        <div class="zoom" role="group" aria-label="Zoom">
          <button data-z="in" aria-label="${esc(t('zin'))}">+</button><button data-z="out" aria-label="${esc(t('zout'))}">−</button><button data-z="reset" aria-label="${esc(t('zreset'))}" hidden><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg></button>
        </div>
      </div>
      <p class="hint">${esc(t('globe_hint'))}</p>
      <div id="countries" class="countries"></div>
    </div>
    <div class="kpis" id="kpis"></div>
  </section>
  <section class="block"><h2 class="g">${esc(t('traffic'))}</h2>
    <div class="grid2">
      <div class="card wide"><h3 id="trafficT"></h3><div id="traffic" class="chart"></div></div>
      <div class="card"><h3>${esc(t('pages'))}</h3><div id="pages"></div></div>
      <div class="card"><h3>${esc(t('sources'))}</h3><div id="refs"></div></div>
      <div class="card"><h3>${esc(t('devices'))}</h3><div id="devs"></div></div>
      <div class="card"><h3>${esc(t('langs'))}</h3><div id="langs"></div></div>
    </div>
  </section>
  <section class="block"><h2 class="g">${esc(t('perf'))}</h2><p class="sub">${esc(t('perf_d'))}</p><div class="vitals" id="vitals"></div></section>
  <section class="block"><h2 class="g">${esc(t('mon'))}</h2><p class="sub">${esc(t('mon_d'))}</p>
    <div class="grid2">
      <div class="card wide"><h3>${esc(t('upHours'))}</h3><div id="strip"></div></div>
      <div class="card wide"><h3>${esc(t('rt'))}</h3><div id="rt" class="chart" data-label="${esc(t('rt'))}"></div></div>
      <div class="card wide"><h3>${esc(t('sec'))}</h3><p class="sub">${esc(t('sec_d'))}</p><ul class="checks" id="sec"></ul></div>
    </div>
  </section>
  <section class="block"><h2 class="g">${esc(t('net'))}</h2><p class="sub">${esc(t('net_d'))}</p>
    <div class="card wide flowcard"><h3>${esc(t('flow'))}</h3><p class="sub">${esc(t('flow_d'))}</p><div id="flow" class="flow"></div></div>
    <div class="grid3" id="net"></div>
  </section>
  <div class="scrim" id="scrim" hidden></div>
  <aside class="panel" id="panel" aria-labelledby="panelT" inert>
    <div class="panel-head"><h2 class="g" id="panelT">${esc(t('panel'))}</h2><button class="icon" id="closePanel" aria-label="${esc(t('close'))}">×</button></div>
    <div id="how"></div>
  </aside>
  <dialog id="dlg"></dialog>
  <div class="toast" id="toast" role="status" aria-live="polite"></div>`;
  $('#lang').onclick = () => { lang = lang === 'fr' ? 'en' : 'fr'; localStorage.setItem('vigie-lang', lang); boot(); };
  $('#theme').onclick = () => { const d = document.documentElement.classList.toggle('dark'); localStorage.setItem('vigie-theme', d ? 'dark' : 'light'); };
  document.querySelectorAll('[data-days]').forEach((b) => (b.onclick = () => { state.days = Number(b.dataset.days); localStorage.setItem('vigie-days', state.days); document.querySelectorAll('[data-days]').forEach((x) => x.setAttribute('aria-pressed', x === b)); render(); }));
  globe = makeGlobe($('#globe'), (p, x, y) => {
    if (!p) return hideTip();
    const r = $('#globe').getBoundingClientRect();
    showTip(`<b>${esc(placeName(p) || country(p.cc) || '')}</b>${placeName(p) && p.cc ? ' · ' + esc(country(p.cc)) : ''}<br>${esc(T[lang].views(p.n))} · ${esc(T[lang].ago(Math.max(1, Math.round((Date.now() - p.last) / 60000))))}`, r.left + x, r.top + y);
  }, (p) => {
    // clic sur un point : sa ville est mise en avant, et son pays s'ouvre dans la liste
    state.sel = p.key; if (p.cc) state.open.add(p.cc);
    globe.select(p.key); placesList();
    $(`#countries [data-city="${CSS.escape(p.key)}"]`)?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  $('.zoom').onclick = (e) => { const b = e.target.closest('[data-z]'); if (!b) return; const k = b.dataset.z; k === 'reset' ? globe.reset() : globe.zoom(k === 'in' ? 2 : 0.5); };
  globe.onZoom((z) => { $('[data-z=reset]').hidden = z <= 1.01; $('[data-z=out]').disabled = z <= 1.01; });
  $('[data-z=out]').disabled = true;
  $('#openPanel').onclick = () => panel(true);
  $('#closePanel').onclick = () => panel(false);
  $('#scrim').onclick = () => panel(false);
  installBtn();
}
function panel(open) {
  const p = $('#panel');
  p.classList.toggle('open', open); p.inert = !open;
  $('#scrim').hidden = !open; $('#openPanel').setAttribute('aria-expanded', open);
  if (open) $('#closePanel').focus(); else $('#openPanel').focus();
}
addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#panel')?.classList.contains('open') && !$('#dlg').open) panel(false); });
let globe;

function sitesBar() {
  const all = [{ id: 'demo', origin: 'https://seiben007.github.io' }, ...state.sites];
  $('#sites').innerHTML = all.map((s) => {
    const host = esc(new URL(s.origin).host), on = state.cur === s.id;
    if (s.id === 'demo') return `<button class="chip" data-site="demo" aria-pressed="${on}">${host} <small>${esc(t('demo'))}</small></button>`;
    return `<span class="chipw${on ? ' on' : ''}"><button class="chip" data-site="${s.id}" aria-pressed="${on}">${host}</button><button class="chip-x" data-rm="${s.id}" aria-label="${esc(T[lang].rmLabel(host))}" title="${esc(T[lang].rmLabel(host))}">×</button></span>`;
  }).join('')
    + `<button class="chip add" id="add"><span aria-hidden="true">+</span> ${esc(t('link'))}</button>`;
  $('#sites').querySelectorAll('[data-site]').forEach((b) => (b.onclick = () => { state.cur = b.dataset.site; localStorage.setItem('vigie-cur', state.cur); sitesBar(); load(); }));
  $('#sites').querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => removeDialog(state.sites.find((s) => s.id === b.dataset.rm))));
  $('#add').onclick = linkDialog;
}

// Retirer un site : confirmation, puis effacement sur le relais (avec le jeton) et sur l'appareil
function removeDialog(site) {
  if (!site) return;
  const host = new URL(site.origin).host;
  const d = dialog(`<h2 class="g">${esc(T[lang].rmTitle(host))}</h2><p>${esc(t('rmText'))}</p>
    <div class="row"><button class="btn danger-f" id="rm">${esc(t('rmGo'))}</button><button class="btn ghost-l" value="cancel">${esc(t('cancel'))}</button></div>`);
  $('#rm', d).onclick = async (e) => { e.preventDefault(); $('#rm', d).disabled = true; await removeSite(site); d.close(); };
}
async function removeSite(site) {
  try { await fetch(API + '/vigie/s/' + site.id, { method: 'DELETE', headers: { Authorization: 'Bearer ' + site.token } }); } catch { /* hors ligne : on efface au moins l'appareil */ }
  await dropSite(site.id); cache.delete(site.id);
  state.sites = await listSites();
  if (state.cur === site.id) { state.cur = 'demo'; localStorage.setItem('vigie-cur', 'demo'); }
  toast(t('deleted')); sitesBar(); load();
}

// Pays, puis leurs villes : chaque pays s'ouvre (bouton) sur la liste de ses villes ; une ville choisie
// est amenée au centre de la Terre. Un point touché sur la Terre ouvre son pays et met sa ville en avant.
// Sans nom de ville (la démo n'envoie qu'une position arrondie à ~10 km), on nomme le lieu d'après la plus grande
// ville proche : liste Natural Earth (domaine public), chargée seulement quand il le faut.
let places = null, placesP = null;
const nearName = (g) => {
  if (g.ci || !places) return null;
  const km = (p) => { const dl = (p[1] - g.la) * 111, dg = (p[2] - g.lo) * 111 * Math.cos((g.la * Math.PI) / 180); return Math.hypot(dl, dg); };
  let best = null, bs = -1;
  for (const p of places) {
    if (Math.abs(p[1] - g.la) > 0.8 || (g.cc && p[3] && p[3] !== g.cc)) continue;
    const d = km(p); if (d > 45) continue;
    const s = Math.log10(p[4] + 10) - d / 15; // une grande ville un peu plus loin l'emporte sur un village tout près
    if (s > bs) { bs = s; best = p[0]; }
  }
  return best;
};
const placeName = (g) => g.ci || (nearName(g) ? T[lang].near(nearName(g)) : '');
function needPlaces(a) {
  if (places || placesP || !a.geo.some((g) => !g.ci)) return;
  placesP = fetch(new URL('places.json', document.baseURI)).then((r) => r.json()).then((d) => { places = d; render(); }).catch(() => {});
}
const placeKey = (g) => `${g.cc || '?'}|${placeName(g) || g.la.toFixed(1) + ',' + g.lo.toFixed(1)}`;
function placesList() {
  const a = state.places, el = $('#countries');
  if (!a) return;
  if (!a.countries.length) { el.innerHTML = `<p class="empty">${esc(t('noVisit'))}</p>`; return; }
  const total = a.views, max = a.countries[0][1];
  const byCc = new Map();
  // une ville vue à deux positions proches (arrondi) n'apparaît qu'une fois
  for (const g of a.geo) {
    const k = g.cc || '?', m = byCc.get(k) || new Map(), pk = placeKey(g), o = m.get(pk);
    m.set(pk, o ? { ...o, n: o.n + g.n, live: o.live || g.live, ...(g.n > o.n ? { la: g.la, lo: g.lo } : {}) } : g); byCc.set(k, m);
  }
  const list = state.all ? a.countries : a.countries.slice(0, 5);
  el.innerHTML = '<ol class="rank places">' + list.map(([cc, v]) => {
    const cities = [...(byCc.get(cc)?.values() || [])].sort((x, y) => y.n - x.n), open = state.open.has(cc);
    const known = cities.reduce((s, g) => s + g.n, 0), rest = v - known, id = 'pl-' + cc;
    return `<li><button class="pl-c" data-cc="${esc(cc)}" aria-expanded="${open}" aria-controls="${id}"${cities.length ? '' : ' disabled'}>`
      + `<span class="rk-l"><span class="chev" aria-hidden="true">${cities.length ? '›' : ''}</span>${esc(country(cc))}${cities.length ? ` <small>${esc(T[lang].nCities(cities.length))}</small>` : ''}</span>`
      + `<span class="rk-v">${v} <small>${Math.round((v / total) * 100)} %</small></span><span class="rk-b" style="--w:${(v / max).toFixed(3)}"></span></button>`
      + `<ul class="pl-cities" id="${id}"${open ? '' : ' hidden'}>` + cities.map((g) => {
        const k = placeKey(g);
        return `<li><button class="pl-city" data-city="${esc(k)}" aria-current="${state.sel === k}"><span class="rk-l">${g.live ? '<span class="dot on" aria-hidden="true"></span>' : ''}${esc(placeName(g) || t('unknownCity'))}</span><span class="rk-v">${g.n}</span></button></li>`;
      }).join('') + (rest > 0 ? `<li class="pl-rest"><span class="rk-l">${esc(t('unknownCity'))}</span><span class="rk-v">${rest}</span></li>` : '') + '</ul></li>';
  }).join('') + '</ol>'
    + (a.countries.length > 5 ? `<button class="pl-all" aria-expanded="${state.all}">${esc(state.all ? t('fewerCountries') : T[lang].allCountries(a.countries.length))}</button>` : '');
  el.querySelectorAll('.pl-c').forEach((b) => (b.onclick = () => { const cc = b.dataset.cc; state.open.has(cc) ? state.open.delete(cc) : state.open.add(cc); placesList(); el.querySelector(`.pl-c[data-cc="${CSS.escape(cc)}"]`)?.focus(); }));
  el.querySelectorAll('.pl-city').forEach((b) => (b.onclick = () => {
    const k = b.dataset.city, g = [...(byCc.get(k.split('|')[0])?.values() || [])].find((x) => placeKey(x) === k);
    state.sel = state.sel === k ? null : k;
    globe.focus(state.sel ? { ...g, key: k } : null); placesList();
    el.querySelector(`[data-city="${CSS.escape(k)}"]`)?.focus();
  }));
  const all = el.querySelector('.pl-all'); if (all) all.onclick = () => { state.all = !state.all; placesList(); el.querySelector('.pl-all')?.focus(); };
}

function render() {
  const c = cache.get(state.cur);
  const isDemo = state.cur === 'demo';
  $('#note').innerHTML = state.err ? esc(t('offline')) : !c ? esc(t('loading')) : `${esc(T[lang].updated(t('now')))}${isDemo ? ' · ' + esc(t('demo_note')) : ''}${state.rejected ? ' · ' + esc(T[lang].rejected(state.rejected)) : ''}`;
  if (!c) return;
  const a = aggregate(c, state.days);
  $('#live').innerHTML = `<span class="dot ${a.live ? 'on' : ''}" aria-hidden="true"></span>${esc(T[lang].live(a.live))}`;
  state.places = a;
  needPlaces(a);
  globe.set(a.geo.map((g) => ({ ...g, key: placeKey(g), label: placeName(g) || (g.cc ? country(g.cc) : '') })));
  placesList();
  const k = (label, val, extra = '') => `<div class="card kpi"><p>${esc(label)}</p><strong class="g">${val}</strong>${extra}</div>`;
  $('#kpis').innerHTML = k(t('k_views'), fmtN(a.views), delta(a.views, a.pviewsN)) + k(t('k_sessions'), fmtN(a.sessions), delta(a.sessions, a.psessions))
    + k(t('k_dur'), fmtDur(a.dur)) + k(t('k_ppv'), a.ppv == null ? '–' : fmtN(a.ppv))
    + k(t('k_up'), a.up == null ? '–' : `${(a.up * 100).toFixed(a.up === 1 ? 0 : 1)} %`, a.probes.length ? `<small>${esc(T[lang].probes(a.probes.length))}</small>` : '')
    + k(t('k_rt'), fmtMs(a.rt), a.last ? `<small>${esc(t('status'))} ${a.last.s || '—'}</small>` : '');
  // trafic
  $('#trafficT').textContent = t(state.days === 1 ? 'byHour' : 'byDay');
  const loc = lang === 'fr' ? 'fr-FR' : 'en-GB';
  $('#traffic').dataset.label = $('#trafficT').textContent;
  bars($('#traffic'), a.buckets.map((b, i) => {
    const d = new Date(b.t);
    const lbl = state.days === 1 ? `${String(d.getHours()).padStart(2, '0')} h` : d.toLocaleDateString(loc, { day: 'numeric', month: 'short' });
    const every = state.days === 1 ? 4 : state.days === 7 ? 1 : 5;
    return { v: b.v, tip: `<b>${esc(lbl)}</b><br>${esc(T[lang].views(b.v))}`, tick: i % every === 0 || i === a.buckets.length - 1 ? lbl : '' };
  }));
  ranking($('#pages'), a.pages.slice(0, 7).map(([k, v]) => ({ label: k, v })), a.views, t('noVisit'));
  ranking($('#refs'), a.refs.slice(0, 7).map(([k, v]) => ({ label: k === '·' ? t('direct') : k, v })), a.views, t('noVisit'));
  ranking($('#devs'), a.devs.map(([k, v]) => ({ label: T[lang].dev[k] || k, v })), a.views, t('noVisit'));
  ranking($('#langs'), a.langs.slice(0, 6).map(([k, v]) => ({ label: (() => { try { return new Intl.DisplayNames([lang], { type: 'language' }).of(k); } catch { return k; } })(), v })), a.views, t('noVisit'));
  // performance
  $('#vitals').innerHTML = ['lcp', 'ttfb', 'cls', 'load'].map((key) => {
    const v = a.vit[key], g = grade(key, v);
    return `<div class="card vital ${g}"><p>${esc(t(key))}</p><strong class="g">${key === 'cls' ? (v == null ? '–' : v.toFixed(2)) : fmtMs(v)}</strong><span class="badge"><i aria-hidden="true">${ICON[g]}</i>${esc(t(g === 'na' ? 'na' : g))}</span>`
      + `<div class="scale" aria-hidden="true"><span style="--p:${v == null ? 0 : Math.min(1, v / (LIM[key][1] * 1.5)).toFixed(3)}"></span></div></div>`;
  }).join('');
  // monitoring
  strip($('#strip'), a.hours.map((h) => {
    const d = new Date(h.t), lbl = d.toLocaleString(loc, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    if (!h.ps.length) return { state: 'none', tip: `<b>${esc(lbl)}</b><br>${esc(t('none'))}` };
    const bad = h.ps.filter((p) => !(p.s >= 200 && p.s < 400)).length, slow = h.ps.filter((p) => p.ms > 1500 || (p.s >= 300 && p.s < 400)).length;
    const st = bad === h.ps.length ? 'down' : bad || slow ? 'warn' : 'ok';
    return { state: st, tip: `<b>${esc(lbl)}</b><br>${esc(t(st))} · ${fmtMs(median(h.ps.map((p) => p.ms)))} · ${h.ps.length}×` };
  }), { ok: t('ok'), warn: t('warn'), down: t('down'), none: t('none') });
  const rtd = a.probes.filter((p) => p.s >= 200 && p.s < 400);
  if (rtd.length) line($('#rt'), rtd.map((p) => ({ t: p.t, v: p.ms, tip: `<b>${esc(new Date(p.t).toLocaleString(loc, { weekday: 'short', hour: '2-digit', minute: '2-digit' }))}</b><br>${fmtMs(p.ms)} · HTTP ${p.s}` })), { limit: 800 });
  else $('#rt').innerHTML = `<p class="empty">${esc(t('empty'))}</p>`;
  const hd = a.head || {};
  $('#sec').innerHTML = Object.keys(T[lang].h).map((n) => `<li class="${hd[n] ? 'yes' : 'no'}"><i aria-hidden="true">${hd[n] ? '✓' : '✕'}</i><span>${esc(T[lang].h[n])}</span><small>${esc(hd[n] ? t('present') : t('absent'))}</small></li>`).join('')
    + (a.origin.endsWith('github.io') ? `<li class="info"><i aria-hidden="true">i</i><span>${esc(t('gh'))}</span></li>` : '');
  // réseau
  flowGraph(a);
  const nets = [[t('proto'), a.proto.slice(0, 4)], [t('tls'), a.tls.slice(0, 4)], [t('conn'), a.conn.slice(0, 4).map(([k, v]) => [k.toUpperCase(), v])],
    [t('colo'), a.colo.slice(0, 5)], [t('rtt'), null, fmtMs(a.rtt)], [t('dl'), null, a.dl == null ? '–' : `${fmtN(a.dl)} Mb/s`], ...(isDemo ? [] : [[t('isp'), a.isp.slice(0, 5)]])];
  $('#net').innerHTML = nets.map(([title, , big]) => `<div class="card"><h3>${esc(title)}</h3>${big != null ? `<strong class="g big">${big}</strong>` : '<div></div>'}</div>`).join('');
  [...$('#net').children].forEach((card, i) => { if (nets[i][1]) ranking(card.lastElementChild, nets[i][1].map(([k, v]) => ({ label: k, v })), a.views, t('empty')); });
  howCard();
}

// Graphe réseau : pays des visiteurs → centre Cloudflare le plus proche → le site
function flowGraph(a) {
  const top = (arr, n) => { const c = count(arr, (x) => x); const keep = new Set(c.slice(0, n).map(([k]) => k)); return (k) => (keep.has(k) ? k : '+'); };
  const fa = top(a.flows.map((f) => f.a), 6), fb = top(a.flows.map((f) => f.b), 5);
  const groups = new Map();
  for (const f of a.flows) {
    const k = fa(f.a) + '|' + fb(f.b), g = groups.get(k) || { a: fa(f.a), b: fb(f.b), list: [] };
    g.list.push(f); groups.set(k, g);
  }
  const mix = (list, key) => count(list, (x) => x[key]).slice(0, 2).map(([k, v]) => `${esc(k)} ${Math.round((v / list.length) * 100)} %`).join(', ') || '–';
  const tip = (title, list) => `<b>${title}</b><br>${esc(T[lang].views(list.length))}<br>${esc(t('proto'))} : ${mix(list, 'hp')}<br>TLS : ${mix(list, 'tl')}<br>${esc(t('conn'))} : ${mix(list, 'ct')}<br>${esc(t('rtt'))} : ${fmtMs(median(list.map((x) => x.rtt).filter((v) => v > 0)))}`;
  const name = (k) => (k === '+' ? t('others') : k === '?' ? '?' : country(k));
  const host = a.origin ? new URL(a.origin).host : '';
  const L = [...new Set([...groups.values()].map((g) => g.a))], M = [...new Set([...groups.values()].map((g) => g.b))];
  flow($('#flow'), {
    heads: [t('f_vis'), t('f_cf'), t('f_site')],
    left: L.map((k) => { const list = a.flows.filter((f) => fa(f.a) === k); return { id: k, label: name(k), n: list.length, tip: tip(esc(name(k)), list) }; }),
    mid: M.map((k) => { const list = a.flows.filter((f) => fb(f.b) === k); return { id: k, label: k === '+' ? t('others') : k, n: list.length, tip: tip(esc(k === '+' ? t('others') : k), list) }; }),
    right: { label: host, n: a.flows.length, tip: tip(esc(host), a.flows) },
    links: [...groups.values()].map((g) => ({ a: g.a, b: g.b, n: g.list.length, live: g.list.some((x) => x.live), tip: tip(`${esc(name(g.a))} → ${esc(g.b === '+' ? t('others') : g.b)}`, g.list) })),
  }, t('noVisit'));
}

async function howCard() {
  const site = state.sites.find((s) => s.id === state.cur);
  const protect = `<h3 class="g">${esc(t('how'))}</h3><ol class="how">${T[lang].how_l.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`;
  let h;
  if (site) {
    h = `<div class="mine"><h3 class="g">${esc(new URL(site.origin).host)}</h3>
      <p><b>${esc(t('snippet'))}</b></p><pre><code>${esc(snippet(site))}</code></pre>
      <div class="row"><button class="btn" data-act="copy">${esc(t('copy'))}</button></div>
      <p><b>${esc(t('l_fp'))}</b> <code>${esc(await fingerprint(site.pub))}</code></p>
      <div class="row"><button class="btn ghost-l" data-act="backup">${esc(t('backup'))}</button><button class="btn ghost-l" data-act="restore">${esc(t('restore'))}</button></div>
      <div class="row"><button class="btn danger" data-act="del">${esc(t('del'))}</button></div></div>` + protect;
  } else {
    h = `<p class="sub">${esc(t('demo_note'))}</p><div class="row"><button class="btn" data-act="link">${esc(t('link'))}</button><button class="btn ghost-l" data-act="restore">${esc(t('restore'))}</button></div>` + protect;
  }
  const el = $('#how'); el.innerHTML = h;
  el.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => act(b.dataset.act, site, b)));
}
const snippet = (s) => `<script defer src="${TRACKER}" data-site="${s.id}" data-key="${s.pub}"></script>`;

function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2600); }

async function act(a, site, btn) {
  if (a === 'link') return linkDialog();
  if (a === 'copy') { await navigator.clipboard?.writeText(snippet(site)); return toast(t('copied')); }
  if (a === 'del') return removeDialog(site);
  if (a === 'backup' || a === 'restore') return passDialog(a);
}

function dialog(html) {
  const d = $('#dlg'); d.innerHTML = `<form method="dialog" class="dlg">${html}</form>`;
  if (!d.open) d.showModal();
  return d;
}

function passDialog(kind) {
  const d = dialog(`<h2 class="g">${esc(t(kind))}</h2>
    ${kind === 'restore' ? '<label class="fld"><input type="file" id="file" accept=".vigie,application/json" required></label>' : ''}
    <label class="fld"><span>${esc(t('pass'))}</span><input type="password" id="pw" minlength="12" required autocomplete="${kind === 'backup' ? 'new-password' : 'current-password'}"></label>
    <p class="err" id="err" role="alert"></p>
    <div class="row"><button class="btn" value="ok" id="ok">${esc(t(kind))}</button><button class="btn ghost-l" value="cancel" formnovalidate>${esc(t('close'))}</button></div>`);
  $('#ok', d).onclick = async (e) => {
    e.preventDefault();
    const pw = $('#pw', d).value;
    if (pw.length < 12) { $('#err', d).textContent = t('passShort'); return; }
    if (kind === 'backup') {
      const blob = new Blob([await lockBackup(state.sites, pw)], { type: 'application/json' });
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `vigie-${new Date().toISOString().slice(0, 10)}.vigie` });
      a.click(); URL.revokeObjectURL(a.href); d.close();
    } else {
      try {
        const list = await unlockBackup(await $('#file', d).files[0].text(), pw);
        for (const s of list) if (s?.id && s.priv && s.pub && s.token) await saveSite(s);
        state.sites = await listSites(); d.close(); panel(false); toast(T[lang].restored(list.length)); sitesBar(); load();
      } catch { $('#err', d).textContent = t('passBad'); }
    }
  };
}

function linkDialog() {
  const d = dialog(`<h2 class="g">${esc(t('l_title'))}</h2>
    <label class="fld"><span>${esc(t('l_url'))}</span><input type="url" id="url" placeholder="https://mon-site.fr" required autocomplete="url"></label>
    <p class="err" id="err" role="alert"></p>
    <div class="row"><button class="btn" id="go">${esc(t('l_go'))}</button><button class="btn ghost-l" value="cancel" formnovalidate>${esc(t('close'))}</button></div>
    <ol class="how small">${T[lang].how_l.slice(1, 4).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`);
  $('#go', d).onclick = async (e) => {
    e.preventDefault();
    let origin;
    try { const u = new URL($('#url', d).value.trim()); if (u.protocol !== 'https:' && u.hostname !== 'localhost') throw 0; origin = u.origin; } catch { $('#err', d).textContent = t('l_bad'); return; }
    $('#go', d).disabled = true; $('#go', d).textContent = t('l_wait');
    try {
      const k = await newSite();
      const res = await fetch(API + '/vigie/sites', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ origin, pub: k.pub, th: k.th }) });
      if (!res.ok) throw new Error(res.status);
      const { id } = await res.json();
      const site = { id, origin, pub: k.pub, priv: k.priv, token: k.token, at: Date.now() };
      await saveSite(site);
      state.sites = await listSites(); state.cur = id; localStorage.setItem('vigie-cur', id);
      dialog(`<h2 class="g">${esc(new URL(origin).host)}</h2><p>${esc(t('l_snip'))}</p><pre><code>${esc(snippet(site))}</code></pre>
        <p><b>${esc(t('l_fp'))}</b> <code>${esc(await fingerprint(site.pub))}</code></p><p class="sub">${esc(t('l_after'))}</p><p class="sub">${esc(t('l_save'))}</p>
        <div class="row"><button class="btn" id="cp">${esc(t('copy'))}</button><button class="btn ghost-l" value="ok">${esc(t('l_done'))}</button></div>`);
      $('#cp').onclick = async (ev) => { ev.preventDefault(); await navigator.clipboard?.writeText(snippet(site)); ev.target.textContent = t('copied'); };
      sitesBar(); load();
    } catch { $('#err', d).textContent = t('l_fail'); $('#go', d).disabled = false; $('#go', d).textContent = t('l_go'); }
  };
}

let deferred;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; installBtn(); });
function installBtn() {
  const b = $('#install'); if (!b) return;
  b.hidden = !deferred;
  b.onclick = async () => { deferred?.prompt(); await deferred?.userChoice; deferred = null; b.hidden = true; };
}

let rz;
addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(render, 200); });

let timer;
async function load() {
  clearTimeout(timer);
  state.rejected = 0;
  render();
  try { await fetchSite(state.cur); state.err = false; } catch { state.err = true; }
  render();
  timer = setTimeout(load, 60000);
}

async function boot() {
  try { state.sites = await listSites(); } catch { state.sites = []; }
  if (state.cur !== 'demo' && !state.sites.some((s) => s.id === state.cur)) state.cur = 'demo';
  shell(); sitesBar(); load();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - (cache.get(state.cur)?.fetched || 0) > 60000) load(); });
if ('serviceWorker' in navigator && !import.meta.env.DEV) navigator.serviceWorker.register(new URL('sw.js', document.baseURI)).catch(() => {});
boot();
