// Graphiques de Vigie, en SVG sans bibliothèque : barres fines arrondies posées sur la ligne de base,
// lignes de 2 px, grille discrète, et une info-bulle au survol (zones de survol plus larges que la marque).
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let tip;
function tooltip() {
  if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; tip.setAttribute('role', 'status'); document.body.append(tip); }
  return tip;
}
export function showTip(html, x, y) {
  const t = tooltip();
  t.innerHTML = html; t.style.opacity = 1;
  const r = t.getBoundingClientRect();
  t.style.transform = `translate(${Math.min(innerWidth - r.width - 8, Math.max(8, x - r.width / 2))}px, ${Math.max(8, y - r.height - 12)}px)`;
}
export const hideTip = () => { if (tip) tip.style.opacity = 0; };
function hover(svg) {
  svg.addEventListener('pointermove', (e) => {
    const g = e.target.closest('[data-tip]');
    if (!g) return hideTip();
    showTip(g.dataset.tip, e.clientX, e.clientY);
  });
  svg.addEventListener('pointerleave', hideTip);
}
const nice = (m) => { const p = 10 ** Math.floor(Math.log10(m || 1)), k = m / p; return (k <= 1 ? 1 : k <= 2 ? 2 : k <= 5 ? 5 : 10) * p; };

// Barres verticales : [{ label, v, tip, tick }]
export function bars(el, data, { unit = '' } = {}) {
  const W = Math.max(280, el.clientWidth || 600), H = 190, L = 30, B = 22, T = 8;
  const max = nice(Math.max(1, ...data.map((d) => d.v))), n = data.length, step = (W - L) / n, bw = Math.max(2, Math.min(18, step * 0.62));
  const y = (v) => H - B - (v / max) * (H - B - T);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(el.dataset.label || '')}">`;
  for (const g of [0, 0.5, 1]) s += `<line class="grid" x1="${L}" x2="${W}" y1="${y(max * g)}" y2="${y(max * g)}"/><text class="ax" x="${L - 6}" y="${y(max * g) + 4}" text-anchor="end">${Math.round(max * g)}${unit}</text>`;
  data.forEach((d, i) => {
    const x = L + i * step + (step - bw) / 2, top = y(d.v), hgt = H - B - top;
    s += `<g data-tip="${esc(d.tip)}"><rect class="hit" x="${L + i * step}" y="${T}" width="${step}" height="${H - B - T}"/>`;
    if (d.v > 0) s += `<path class="bar" d="M${x},${H - B}V${top + Math.min(4, hgt)}q0,-${Math.min(4, hgt)} ${Math.min(4, hgt)},-${Math.min(4, hgt)}h${bw - 2 * Math.min(4, hgt)}q${Math.min(4, hgt)},0 ${Math.min(4, hgt)},${Math.min(4, hgt)}V${H - B}Z"/>`;
    s += '</g>';
    if (d.tick) s += `<text class="ax" x="${L + i * step + step / 2}" y="${H - 6}" text-anchor="middle">${esc(d.tick)}</text>`;
  });
  s += `<line class="base" x1="${L}" x2="${W}" y1="${H - B}" y2="${H - B}"/></svg>`;
  el.innerHTML = s; hover(el.firstChild);
}

// Ligne (temps de réponse) : [{ t, v, tip }] ; seuil facultatif en pointillé
export function line(el, data, { unit = ' ms', limit } = {}) {
  const W = Math.max(280, el.clientWidth || 600), H = 160, L = 40, B = 20, T = 8;
  if (!data.length) { el.innerHTML = ''; return; }
  const t0 = data[0].t, t1 = Math.max(t0 + 1, data[data.length - 1].t);
  const max = nice(Math.max(limit || 0, ...data.map((d) => d.v)));
  const x = (t) => L + ((t - t0) / (t1 - t0)) * (W - L), y = (v) => H - B - (v / max) * (H - B - T);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(el.dataset.label || '')}">`;
  for (const g of [0, 0.5, 1]) s += `<line class="grid" x1="${L}" x2="${W}" y1="${y(max * g)}" y2="${y(max * g)}"/><text class="ax" x="${L - 6}" y="${y(max * g) + 4}" text-anchor="end">${Math.round(max * g)}</text>`;
  if (limit) s += `<line class="limit" x1="${L}" x2="${W}" y1="${y(limit)}" y2="${y(limit)}"/>`;
  s += `<path class="ln" d="${data.map((d, i) => (i ? 'L' : 'M') + x(d.t).toFixed(1) + ',' + y(d.v).toFixed(1)).join('')}"/>`;
  const step = (W - L) / data.length;
  data.forEach((d) => { s += `<g data-tip="${esc(d.tip)}"><rect class="hit" x="${x(d.t) - step / 2}" y="${T}" width="${step + 0.5}" height="${H - B - T}"/></g>`; });
  s += `<text class="ax" x="${W}" y="${H - 4}" text-anchor="end">${esc(unit.trim())}</text></svg>`;
  el.innerHTML = s; hover(el.firstChild);
}

// Classement horizontal : [{ label, v, sub }]
export function ranking(el, rows, total, empty) {
  if (!rows.length) { el.innerHTML = `<p class="empty">${esc(empty)}</p>`; return; }
  const max = Math.max(...rows.map((r) => r.v));
  el.innerHTML = '<ol class="rank">' + rows.map((r) => `<li><span class="rk-l">${esc(r.label)}</span><span class="rk-v">${r.v}${total ? ` <small>${Math.round((r.v / total) * 100)} %</small>` : ''}</span><span class="rk-b" style="--w:${(r.v / max).toFixed(3)}"></span></li>`).join('') + '</ol>';
}

// Bande de disponibilité : une case par heure ; état en couleur ET en forme (✓ / ! / ✕) pour ne pas dépendre de la couleur
export function strip(el, hours, labels) {
  el.innerHTML = `<div class="strip" style="--cols:${Math.min(24, hours.length)}">` + hours.map((h) => `<span class="cell ${h.state}" data-tip="${esc(h.tip)}"><i aria-hidden="true">${{ ok: '', warn: '!', down: '✕', none: '' }[h.state]}</i></span>`).join('') + '</div>'
    + `<p class="legend"><span class="cell ok"></span>${esc(labels.ok)}<span class="cell warn"><i>!</i></span>${esc(labels.warn)}<span class="cell down"><i>✕</i></span>${esc(labels.down)}<span class="cell none"></span>${esc(labels.none)}</p>`;
  hover(el.firstChild);
}

// Graphe réseau en 3 colonnes (gauche → milieu → site), liens d'épaisseur proportionnelle au trafic.
// Des points circulent sur les liens actifs dans l'heure (transform seulement, rien si mouvement réduit).
let flowRaf = 0;
export function flow(el, g, empty) {
  cancelAnimationFrame(flowRaf);
  const total = g.right.n;
  if (!total) { el.innerHTML = `<p class="empty">${esc(empty)}</p>`; return; }
  const W = Math.max(320, el.clientWidth || 700), narrow = W < 560;
  const rows = Math.max(g.left.length, g.mid.length);
  const H = Math.max(170, rows * 46 + 50), T = 34, B = 10, gap = 12, nodeW = 10;
  const siteW = Math.min(narrow ? 110 : 220, 7.5 * (g.right.label.length + String(total).length + 1) + 18);
  const xs = [narrow ? 92 : 150, W / 2 - nodeW / 2, W - siteW];
  // échelle commune : un lien n'est jamais plus épais que 44 px (sinon, avec un seul pays, tout devient un bloc)
  const maxN = Math.max(...g.left.map((d) => d.n), ...g.mid.map((d) => d.n));
  const k = Math.min(...[g.left.length, g.mid.length].map((len) => (H - T - B - gap * (len - 1)) / total), 44 / maxN);
  const place = (list) => {
    const span = list.reduce((a, d) => a + Math.max(4, d.n * k), 0) + gap * (list.length - 1);
    let y = T + (H - T - B - span) / 2;
    return list.map((d) => { const h = Math.max(4, d.n * k); const o = { ...d, y, h, off: 0, offR: 0 }; y += h + gap; return o; });
  };
  const Ln = place([...g.left].sort((a, b) => b.n - a.n)), Mn = place([...g.mid].sort((a, b) => b.n - a.n));
  const Rh = Math.max(4, total * k), R = { y: T + (H - T - B - Rh) / 2, h: Rh, off: 0 };
  const byId = (list, id) => list.find((d) => d.id === id);
  const ribbon = (x1, y1, x2, y2) => `M${x1},${y1}C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(g.heads.join(' → '))}">`;
  g.heads.forEach((h, i) => { s += `<text class="fhead" x="${xs[i] + nodeW / 2}" y="14" text-anchor="${i === 2 ? 'start' : 'middle'}">${esc(h)}</text>`; });
  const paths = [];
  // gauche → milieu
  for (const l of [...g.links].sort((a, b) => b.n - a.n)) {
    const a = byId(Ln, l.a), b = byId(Mn, l.b); if (!a || !b) continue;
    const ha = a.h * (l.n / a.n), hb = b.h * (l.n / b.n);
    const y1 = a.y + a.off + ha / 2, y2 = b.y + b.offR + hb / 2; a.off += ha; b.offR += hb;
    const d = ribbon(xs[0] + nodeW, y1, xs[1], y2);
    s += `<g data-tip="${esc(l.tip)}"><path class="flink${l.live ? ' live' : ''}" d="${d}" stroke-width="${Math.max(1.5, Math.min(ha, hb)).toFixed(1)}"/></g>`;
    if (l.live) paths.push([d, l.n]);
  }
  // milieu → site
  for (const m of Mn) {
    const hr = Rh * (m.n / total), y1 = m.y + m.h / 2, y2 = R.y + R.off + hr / 2; R.off += hr;
    const live = g.links.some((l) => l.b === m.id && l.live);
    const d = ribbon(xs[1] + nodeW, y1, xs[2], y2);
    s += `<g data-tip="${esc(m.tip)}"><path class="flink${live ? ' live' : ''}" d="${d}" stroke-width="${Math.max(1.5, m.h).toFixed(1)}"/></g>`;
    if (live) paths.push([d, m.n]);
  }
  const node = (x, d, anchor, lx) => `<g data-tip="${esc(d.tip)}"><rect class="fnode" x="${x}" y="${d.y}" width="${nodeW}" height="${d.h}" rx="4"/><text class="flabel" x="${lx}" y="${d.y + d.h / 2 + 4}" text-anchor="${anchor}">${esc(d.label)} <tspan class="fn">${d.n}</tspan></text></g>`;
  for (const d of Ln) s += node(xs[0], d, 'end', xs[0] - 8);
  for (const d of Mn) s += `<g data-tip="${esc(d.tip)}"><rect class="fnode" x="${xs[1]}" y="${d.y}" width="${nodeW}" height="${d.h}" rx="4"/><text class="flabel mid" x="${xs[1] + nodeW + 6}" y="${d.y + d.h / 2 + 4}" text-anchor="start">${esc(d.label)} <tspan class="fn">${d.n}</tspan></text></g>`;
  s += node(xs[2], { ...g.right, y: R.y, h: Rh }, 'start', xs[2] + nodeW + 8).replace('class="fnode"', 'class="fnode site"');
  s += '<g class="fdots"></g></svg>';
  el.innerHTML = s; hover(el.firstChild);
  if (!paths.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const svg = el.firstChild, layer = svg.querySelector('.fdots'), NS = 'http://www.w3.org/2000/svg';
  const dots = [];
  for (const [d, n] of paths) {
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d);
    const len = p.getTotalLength(), k = Math.max(1, Math.min(5, Math.round(Math.sqrt(n))));
    for (let i = 0; i < k; i++) {
      const c = document.createElementNS(NS, 'circle'); c.setAttribute('r', '3.5'); c.setAttribute('class', 'fdot');
      layer.append(c); dots.push({ p, len, c, ph: i / k + Math.random() * 0.1 });
    }
  }
  const tick = (now) => {
    if (!svg.isConnected) return;
    for (const o of dots) {
      const pt = o.p.getPointAtLength((((now / 2600) + o.ph) % 1) * o.len);
      o.c.setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);
    }
    flowRaf = requestAnimationFrame(tick);
  };
  flowRaf = requestAnimationFrame(tick);
}
