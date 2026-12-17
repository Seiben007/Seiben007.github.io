// Explorateur façon BI : les 735 réponses du sondage (anonyme, domaine public) et le catalogue Spotify
// en filtres croisés. Chaque graphique applique tous les filtres sauf le sien, qu'il surligne.
import { fmt, barsH, columns, pick, pills, onLang, onResize } from '../data-commun/kit.js';

const HOURS = [[0, 1], [1, 2], [2, 4], [4, 6], [6, 99]];
const hoursClass = (h) => HOURS.findIndex(([a, b]) => h >= a && h < b);

export async function explorer(T, G, bands) {
  const X = await fetch('data/explore.json').then((r) => r.json());
  const rows = X.reps.map(([band, fav, hours, explo, service, effect, freq]) => ({ band, fav, hours, hc: hoursClass(hours), explo, service, effect, listens: [...freq].map(Number) }));
  // Dimensions du sondage : clé (ou liste de clés) de chaque répondant
  const DIMS = {
    band: (r) => r.band, fav: (r) => r.fav, hc: (r) => r.hc, explo: (r) => r.explo, service: (r) => r.service, effect: (r) => r.effect,
    listen: (r) => r.listens.map((f, k) => (f >= 2 ? k : -1)).filter((k) => k >= 0),   // genres écoutés au moins « parfois »
  };
  const CAT = ['dec', 'pl'];
  const F = Object.fromEntries([...Object.keys(DIMS), ...CAT].map((d) => [d, new Set()]));
  const $ = (id) => document.getElementById(id);
  const set = (d, v) => { F[d] = v; render(); };
  const click = (d) => (item, e) => set(d, pick(F[d], item.key, e));
  const passes = (r, skip) => {
    for (const d in DIMS) {
      if (d === skip || !F[d].size) continue;
      const k = DIMS[d](r);
      if (Array.isArray(k) ? !k.some((x) => F[d].has(x)) : !F[d].has(k)) return false;
    }
    return true;
  };
  const sel = (skip) => rows.filter((r) => passes(r, skip));
  const count = (rs, d, n) => { const c = new Array(n).fill(0); rs.forEach((r) => { const k = DIMS[d](r); (Array.isArray(k) ? k : [k]).forEach((x) => { if (x >= 0 && x < n) c[x]++; }); }); return c; };
  const P = (x) => `${fmt(x * 100, 0)} %`;
  const med = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const sh = (n, tot) => (tot ? n / tot : 0);
  const decs = [...new Set(X.cube.map((c) => c[0]))].sort();
  const FEAT = ['danceability', 'energy', 'valence', 'acousticness', 'speechiness', 'instrumentalness'];

  function render() {
    const all = sel(null), N = all.length;
    $('bx-kpis').innerHTML = [
      [fmt(N), T('bx.kN')], [N ? `${fmt(med(all.map((r) => r.hours)), 1)} h` : '–', T('bx.kH')],
      [N ? P(sh(all.filter((r) => r.explo).length, N)) : '–', T('bx.kE')], [N ? P(sh(all.filter((r) => r.effect === 0).length, N)) : '–', T('bx.kI')],
    ].map(([v, l]) => `<div class="card kpi"><span class="v">${v}</span><span class="l">${l}</span></div>`).join('');

    const bars = (id, d, labels, opts = {}) => {
      const rs = sel(d), c = count(rs, d, labels.length), tot = rs.length;
      let idx = labels.map((_, i) => i);
      if (opts.sort) idx = idx.sort((a, b) => c[b] - c[a]);
      if (opts.top) idx = idx.filter((i, k) => k < opts.top || F[d].has(i));
      barsH($(id), idx.map((i) => ({ key: i, label: labels[i], value: opts.share ? sh(c[i], tot) : c[i], color: opts.color, tip: `<b>${labels[i]}</b><br>${fmt(c[i])} ${T('resp')} | ${P(sh(c[i], tot))}` })),
        { active: F[d], onClick: click(d), format: opts.share ? P : (v) => `${fmt(v)} | ${P(sh(v, tot))}`, labelW: opts.labelW ?? 150, row: opts.row ?? 26, max: opts.share ? 1 : undefined });
    };
    bars('bx-band', 'band', bands, { labelW: 70 });
    bars('bx-fav', 'fav', G(), { sort: true, top: 10 });
    bars('bx-listen', 'listen', G(), { sort: true, share: true, color: 'var(--d2)' });
    bars('bx-service', 'service', T('bx.services'), { color: 'var(--d3)', labelW: 130 });
    bars('bx-explo', 'explo', T('bx.explo'), { labelW: 130, color: 'var(--d2)' });
    bars('bx-effect', 'effect', T('bx.effects'), { labelW: 130, color: 'var(--d3)' });
    const rh = sel('hc'), ch = count(rh, 'hc', HOURS.length);
    columns($('bx-hours'), T('bx.hours').map((l, i) => ({ key: i, label: l, value: ch[i], tip: `<b>${l}</b><br>${fmt(ch[i])} ${T('resp')} | ${P(sh(ch[i], rh.length))}` })),
      { height: 160, showValues: true, every: 1, active: F.hc, onClick: click('hc') });

    // Catalogue Spotify : cube décennie × genre de playlist (moyennes pondérées exactes)
    const cells = (skip) => X.cube.filter((c) => (skip === 'dec' || !F.dec.size || F.dec.has(c[0])) && (skip === 'pl' || !F.pl.size || F.pl.has(c[1])));
    const byDec = new Map(); cells('dec').forEach((c) => byDec.set(c[0], (byDec.get(c[0]) || 0) + c[2]));
    columns($('bx-dec'), decs.map((d) => ({ key: d, label: String(d), value: byDec.get(d) || 0, tip: `<b>${T('decade')(d)}</b><br>${fmt(byDec.get(d) || 0)} ${T('titres')}` })),
      { height: 160, showValues: true, every: 1, active: F.dec, onClick: click('dec') });
    const byPl = new Array(X.playlists.length).fill(0); cells('pl').forEach((c) => { byPl[c[1]] += c[2]; });
    const plName = (i) => T('bx.pl')[X.playlists[i]] || X.playlists[i];
    barsH($('bx-pl'), X.playlists.map((_, i) => ({ key: i, label: plName(i), value: byPl[i], color: 'var(--d3)' })).sort((a, b) => b.value - a.value),
      { active: F.pl, onClick: click('pl'), labelW: 110, row: 26 });
    const cs = cells(null), n = cs.reduce((s, c) => s + c[2], 0);
    const mean = (k) => (n ? cs.reduce((s, c) => s + c[k], 0) / n : 0);
    barsH($('bx-feat'), FEAT.map((f, k) => ({ key: f, label: T('feat')[f], value: mean(3 + k), color: 'var(--d2)' })), { format: (v) => fmt(v, 2), labelW: 110, max: 1, row: 26 });
    $('bx-cat-s').textContent = T('bx.catS')(fmt(n), fmt(mean(9), 2), fmt(mean(10), 0));

    const names = {
      band: (v) => bands[v], fav: (v) => `${T('bx.favP')} ${G()[v]}`, listen: (v) => `${T('bx.listenP')} ${G()[v]}`, hc: (v) => T('bx.hours')[v], explo: (v) => T('bx.explo')[v],
      service: (v) => T('bx.services')[v], effect: (v) => T('bx.effects')[v], dec: (v) => T('decade')(v), pl: plName,
    };
    pills($('bx-active'), Object.keys(F).filter((d) => F[d].size).map((d) => {
      let label = [...F[d]].sort((a, b) => a - b).map(names[d]).join(', ');
      if (label.length > 60) label = label.slice(0, 57) + '…';
      return { label, clear: () => set(d, new Set()) };
    }), { none: T('bx.none'), remove: T('bx.remove') });
  }
  $('bx-reset').addEventListener('click', () => { Object.keys(F).forEach((d) => { F[d] = new Set(); }); render(); });
  render();
  onLang(render);
  onResize(render);
}
