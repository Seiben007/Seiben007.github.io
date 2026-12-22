// Graphiques de Vigie, en SVG fait main : barres fines arrondies posées sur la ligne de base,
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
