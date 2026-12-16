// Explorateur façon BI : filtres croisés sur un cube d'agrégats (au moins 10 ventes par cellule).
// Chaque graphique applique tous les filtres sauf le sien, qu'il surligne : un clic sur une commune,
// une année, un nombre de pièces ou un type de bien recalcule tout le reste.
import { L, fmt, barsH, columns, pick, pills, onLang, onResize } from '../data-commun/kit.js';

const DIMS = ['commune', 'type', 'annee', 'pieces'];

// Médiane lue dans un histogramme (interpolation linéaire dans la classe qui contient la moitié des ventes)
function median(h, w) {
  let n = 0; h.forEach((c) => { n += c; });
  if (!n) return null;
  const keys = [...h.keys()].sort((a, b) => a - b);
  let cum = 0;
  for (const k of keys) { const c = h.get(k); if (cum + c >= n / 2) return (k + (n / 2 - cum) / c) * w; cum += c; }
  return null;
}
const addFlat = (h, flat) => { for (let i = 0; i < flat.length; i += 2) h.set(flat[i], (h.get(flat[i]) || 0) + flat[i + 1]); };

export async function explorer(T) {
  const C = await fetch('data/cube.json').then((r) => r.json());
  const F = Object.fromEntries(DIMS.map((d) => [d, new Set()]));
  let sortBy = 'price';
  const cellKey = { commune: 0, type: 1, annee: 2, pieces: 3 };
  const $ = (id) => document.getElementById(id);
  const typeName = (t) => T(t === 0 ? 'appart' : 'maison');
  const pieceName = (p) => (p === 0 ? T('bi.pAll') : `${C.pieces[p - 1]} ${T('bi.pc')}`);

  // Agrège les cellules qui passent tous les filtres sauf `skip`
  function agg(skip, by) {
    const groups = new Map();
    for (const c of C.cells) {
      let ok = true;
      for (const d of DIMS) if (d !== skip && F[d].size && !F[d].has(c[cellKey[d]])) { ok = false; break; }
      if (!ok) continue;
      const k = by ? c[cellKey[by]] : 0;
      let g = groups.get(k);
      if (!g) { g = { n: 0, mois: new Array(12).fill(0), prix: new Map(), val: new Map(), surf: new Map() }; groups.set(k, g); }
      g.n += c[4]; c[5].forEach((v, i) => { g.mois[i] += v; });
      addFlat(g.prix, c[6]); addFlat(g.val, c[7]); addFlat(g.surf, c[8]);
    }
    for (const g of groups.values()) {
      g.m2 = median(g.prix, C.bins.prix); g.prixMed = median(g.val, C.bins.valeur); g.surfMed = median(g.surf, C.bins.surface);
    }
    return groups;
  }
  const set = (d, v) => { F[d] = v; render(); };
  const click = (d) => (item, e) => set(d, pick(F[d], item.key, e));
  const eur = (v) => `${fmt(Math.round(v / 10) * 10)} ${T('eur')}`;

  function render() {
    const all = agg(null).get(0) || { n: 0, mois: new Array(12).fill(0), prix: new Map() };
    // Indicateurs
    const k = [
      [fmt(all.n), T('bi.kN')],
      [all.n ? fmt(Math.round(all.m2 / 10) * 10) : '–', T('bi.kM2')],
      [all.n ? fmt(Math.round(all.prixMed / 1000) * 1000) + ' €' : '–', T('bi.kPrix')],
      [all.n ? fmt(Math.round(all.surfMed)) + ' m²' : '–', T('bi.kSurf')],
    ];
    $('bi-kpis').innerHTML = k.map(([v, l]) => `<div class="card kpi"><span class="v">${v}</span><span class="l">${l}</span></div>`).join('');

    // Communes
    const byC = agg('commune', 'commune');
    const com = [...byC].map(([i, g]) => ({ key: i, label: C.communes[i][1], value: sortBy === 'price' ? Math.round(g.m2) : g.n, n: g.n, m2: g.m2, color: C.communes[i][0] === '59350' ? 'var(--d2)' : 'var(--d1)' }))
      .sort((a, b) => b.value - a.value);
    barsH($('bi-communes'), com.map((c) => ({ ...c, tip: `<b>${c.label}</b><br>${eur(c.m2)} · ${fmt(c.n)} ${T('ventes')}` })),
      { active: F.commune, onClick: click('commune'), format: sortBy === 'price' ? (v) => fmt(v) : (v) => fmt(v), labelW: 190, aria: T('bi.com') });
    $('bi-com-s').textContent = T(sortBy === 'price' ? 'bi.comS1' : 'bi.comS2')(com.length);

    // Années
    const byY = agg('annee', 'annee');
    columns($('bi-years'), C.annees.map((y, i) => {
      const g = byY.get(i);
      return { key: i, label: String(y), value: g ? g.n : 0, tip: `<b>${y}</b><br>${fmt(g ? g.n : 0)} ${T('ventes')}${g ? ` · ${eur(g.m2)}` : ''}` };
    }), { height: 170, showValues: true, active: F.annee, onClick: click('annee'), every: 1 });

    // Types
    const byT = agg('type', 'type');
    barsH($('bi-types'), [0, 1].map((t) => { const g = byT.get(t); return { key: t, label: typeName(t), value: g ? Math.round(g.m2) : 0, color: t ? 'var(--d2)' : 'var(--d1)', tip: `<b>${typeName(t)}</b><br>${g ? eur(g.m2) : '–'} · ${fmt(g ? g.n : 0)} ${T('ventes')}` }; }),
      { active: F.type, onClick: click('type'), format: (v) => `${fmt(v)} ${T('eur')}`, labelW: 110, row: 30 });

    // Pièces
    const byP = agg('pieces', 'pieces');
    const ps = [1, 2, 3, 4, 5].filter((p) => byP.get(p));
    barsH($('bi-pieces'), ps.map((p) => { const g = byP.get(p); return { key: p, label: pieceName(p), value: Math.round(g.m2), tip: `<b>${pieceName(p)}</b><br>${eur(g.m2)} · ${fmt(g.n)} ${T('ventes')}` }; }),
      { active: F.pieces, onClick: click('pieces'), format: (v) => `${fmt(v)} ${T('eur')}`, labelW: 90, row: 28 });

    // Distribution des prix au m² et saisons : résultats de la sélection complète
    const bins = [];
    for (let b = 2; b < 32; b++) bins.push({ label: b % 4 === 0 ? `${(b * C.bins.prix) / 1000}k` : '', value: all.prix.get(b) || 0, tip: `<b>${fmt(b * C.bins.prix)} – ${fmt((b + 1) * C.bins.prix)} ${T('eur')}</b><br>${fmt(all.prix.get(b) || 0)} ${T('ventes')}` });
    columns($('bi-hist'), bins, { height: 180, every: 1 });
    columns($('bi-mois'), T('months').map((m, i) => ({ label: m, value: all.mois[i], color: 'var(--d2)', tip: `<b>${m}</b><br>${fmt(all.mois[i])} ${T('ventes')}` })), { height: 180, every: 1 });

    // Barre de filtres
    const chipRow = (id, d, opts) => {
      const host = $(id); host.innerHTML = '';
      opts.forEach(([v, l]) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'chip'; b.textContent = l;
        b.setAttribute('aria-pressed', v === null ? F[d].size === 0 : F[d].has(v));
        b.addEventListener('click', (e) => set(d, v === null ? new Set() : pick(F[d], v, e)));
        host.appendChild(b);
      });
    };
    chipRow('bi-f-type', 'type', [[null, T('bi.all')], [0, T('appart')], [1, T('maison')]]);
    chipRow('bi-f-year', 'annee', [[null, T('bi.all')], ...C.annees.map((y, i) => [i, String(y)])]);
    const sortHost = $('bi-sort'); sortHost.innerHTML = '';
    [['price', T('bi.byPrice')], ['vol', T('bi.byVol')]].forEach(([v, l]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = l; b.setAttribute('aria-pressed', sortBy === v);
      b.addEventListener('click', () => { sortBy = v; render(); }); sortHost.appendChild(b);
    });
    const names = { commune: (v) => C.communes[v][1], type: typeName, annee: (v) => C.annees[v], pieces: pieceName };
    pills($('bi-active'), DIMS.filter((d) => F[d].size).map((d) => {
      let label = [...F[d]].sort((a, b) => a - b).map(names[d]).join(', ');
      if (label.length > 60) label = label.slice(0, 57) + '…';
      return { label, clear: () => set(d, new Set()) };
    }), { none: T('bi.none'), remove: T('bi.remove') });
  }
  $('bi-reset').addEventListener('click', () => { DIMS.forEach((d) => { F[d] = new Set(); }); render(); });
  render();
  onLang(render);
  onResize(render);
}
