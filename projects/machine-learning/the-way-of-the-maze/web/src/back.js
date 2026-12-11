// Dos de la boîte : fiche du modèle façon « valeurs nutritionnelles », recette, graphiques.
// Les chiffres viennent de public/model/metrics.json, écrit par l'entraînement.
const RAMP = ['#86bb72', '#4f9744', '#2a722e', '#123f18']; // tailles 5, 7, 9, 11 (rampe ordonnée validée)
const REPO = 'https://github.com/Seiben007/seiben007.github.io/tree/main/projects/machine-learning/the-way-of-the-maze';
let metrics = null;

const nf = (lang, n, d = 0) => n.toLocaleString(lang, { maximumFractionDigits: d, minimumFractionDigits: d });

export async function renderBack(el, { t, lang, base, meta, onClose }) {
  if (!metrics) {
    try { metrics = await fetch(base + 'model/metrics.json').then((r) => r.json()); } catch { metrics = null; }
  }
  const M = metrics || {};
  const ev = M.eval;
  const i30 = ev ? ev.iters.indexOf(30) : -1;
  const acc7 = ev && i30 >= 0 ? ev.sizes['7'].acc[i30] : null;
  const rows = [
    ['params', M.params ? nf(lang, M.params) : '—'],
    ['size', meta ? `${nf(lang, meta.bytes / 1024)} ${lang === 'fr' ? 'Ko' : 'KB'}` : '—'],
    ['mazes', M.samples ? nf(lang, M.samples) : '—'],
    ['time', M.minutes ? `${nf(lang, M.minutes)} min` : '—'],
    ['where', t('back.where')],
    ['cost', lang === 'fr' ? '0 €' : '$0'],
    ['acc', acc7 != null ? `${nf(lang, acc7 * 100, 1)} %` : '—'],
    ['infer', t('back.infer')],
  ];
  el.innerHTML = `
    <header class="back-head">
      <h2 tabindex="-1">${t('back.title')}</h2>
      <p>${t('back.sub')}</p>
    </header>
    <div class="back-grid">
      <div class="nutri">
        <h3>${t('back.nutrition')}</h3>
        <p class="per">${t('back.per')}</p>
        <dl>${rows.map(([k, v]) => `<div><dt>${t('back.rows.' + k)}</dt><dd>${v}</dd></div>`).join('')}</dl>
        <p class="ingr"><b>${t('back.ingredients')} :</b> ${t('back.ingr')}</p>
        ${M.date ? `<p class="small-print">${t('back.trainedOn', { d: new Date(M.date).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' }) })}${M.minutes < 30 ? ' · ' + t('back.noModel') : ''}</p>` : ''}
      </div>
      <div class="recipe">
        <h3>${t('back.recipe')}</h3>
        <ol>${t('back.steps').map(([h, p], i) => `<li><span class="num">${i + 1}</span><div><b>${h}</b><p>${p}</p></div></li>`).join('')}</ol>
      </div>
    </div>
    <div class="charts">
      <figure class="chart" id="c-iters"></figure>
      <figure class="chart" id="c-loss"></figure>
    </div>
    <div class="why"><h3>${t('back.why')}</h3><p>${t('back.whyText')}</p></div>
    <div class="back-foot">
      <a class="sticker" href="${REPO}" target="_blank" rel="noopener">📖 ${t('back.code')}</a>
      <button type="button" class="sticker alt" id="unflip">↻ ${t('flipBack')}</button>
    </div>`;
  el.querySelector('#unflip').onclick = onClose;
  if (ev) itersChart(el.querySelector('#c-iters'), ev, t, lang);
  if (M.history?.length) lossChart(el.querySelector('#c-loss'), M.history, t, lang);
}

// Graphique en ligne générique : axes discrets, survol avec réticule + infobulle, table accessible
function lineChart(fig, { title, sub, xs, series, yMax, yFmt, xLabel, legend, yTicks }) {
  const W = 520, H = 250, m = { l: 44, r: 14, t: 12, b: 34 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const x0 = xs[0], x1 = xs.at(-1);
  const X = (v) => m.l + ((v - x0) / (x1 - x0)) * pw, Y = yTicks
    ? (v) => { const lo = Math.log10(yTicks[0]), hi = Math.log10(yTicks.at(-1)); return m.t + ph - ((Math.log10(Math.max(v, yTicks[0])) - lo) / (hi - lo)) * ph; }
    : (v) => m.t + ph - (v / yMax) * ph;
  const ticksY = yTicks || [0, 0.25, 0.5, 0.75, 1].map((f) => f * yMax);
  const ticksX = niceTicks(x0, x1, 5);
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}">
    ${ticksY.map((v) => `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${m.l - 6}" y="${Y(v) + 4}" class="ax" text-anchor="end">${yFmt(v)}</text>`).join('')}
    ${ticksX.map((v) => `<text x="${X(v)}" y="${H - 14}" class="ax" text-anchor="middle">${v.toLocaleString()}</text>`).join('')}
    <text x="${W - m.r}" y="${H - 1}" class="ax" text-anchor="end">${xLabel}</text>
    ${series.map((s) => `<path d="${s.ys.map((v, i) => (i ? 'L' : 'M') + X(xs[i]).toFixed(1) + ' ' + Y(v).toFixed(1)).join('')}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" ${s.dash ? 'stroke-dasharray="5 4"' : ''}/>`).join('')}
    <g class="hover" hidden><line class="cross" y1="${m.t}" y2="${m.t + ph}"/>${series.map((s) => `<circle r="4.5" fill="${s.color}" stroke="var(--card)" stroke-width="2"/>`).join('')}</g>
    <rect x="${m.l}" y="${m.t}" width="${pw}" height="${ph}" fill="transparent" class="hit"/>
  </svg>`;
  fig.innerHTML = `<figcaption><b>${title}</b><span>${sub}</span></figcaption>
    ${legend ? `<ul class="legend">${series.map((s) => `<li><i style="background:${s.color}"></i>${s.name}</li>`).join('')}</ul>` : ''}
    <div class="plot">${svg}<div class="tip" hidden></div></div>
    <details><summary>Table</summary><table><thead><tr><th>${xLabel}</th>${series.map((s) => `<th>${s.name}</th>`).join('')}</tr></thead><tbody>${xs.map((x, i) => `<tr><td>${x.toLocaleString()}</td>${series.map((s) => `<td>${yFmt(s.ys[i], true)}</td>`).join('')}</tr>`).join('')}</tbody></table></details>`;
  const root = fig.querySelector('svg'), hov = root.querySelector('.hover'), tip = fig.querySelector('.tip'), plot = fig.querySelector('.plot');
  const move = (e) => {
    const r = root.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * W;
    let i = 0, bd = Infinity;
    xs.forEach((x, k) => { const d = Math.abs(X(x) - sx); if (d < bd) { bd = d; i = k; } });
    hov.hidden = false;
    hov.querySelector('.cross').setAttribute('x1', X(xs[i])); hov.querySelector('.cross').setAttribute('x2', X(xs[i]));
    hov.querySelectorAll('circle').forEach((c, k) => { c.setAttribute('cx', X(xs[i])); c.setAttribute('cy', Y(series[k].ys[i])); });
    tip.hidden = false;
    tip.innerHTML = `<b>${xLabel} ${xs[i].toLocaleString()}</b>${series.map((s) => `<span><i style="background:${s.color}"></i>${s.name}<em>${yFmt(s.ys[i], true)}</em></span>`).join('')}`;
    const px = (X(xs[i]) / W) * r.width;
    tip.style.left = Math.min(Math.max(0, px + 12), plot.clientWidth - tip.offsetWidth) + 'px';
  };
  root.querySelector('.hit').addEventListener('pointermove', move);
  root.querySelector('.hit').addEventListener('pointerleave', () => { hov.hidden = true; tip.hidden = true; });
}

function niceTicks(a, b, n) {
  const step0 = (b - a) / n, mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 5, 10].map((k) => k * mag).find((s) => s >= step0);
  const out = [];
  for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}

function itersChart(fig, ev, t, lang) {
  const sizes = ['5', '7', '9', '11'];
  lineChart(fig, {
    title: t('back.chartIters'), sub: t('back.chartItersSub'), xs: ev.iters, yMax: 1, xLabel: t('back.iters'), legend: true,
    yFmt: (v, full) => `${nf(lang, v * 100, full ? 1 : 0)} %`,
    series: sizes.map((s, i) => ({ name: t('back.sizeLabel', { n: s }) + (s === '11' ? ` (${t('back.unseen')})` : ''), color: RAMP[i], ys: ev.sizes[s].acc, dash: s === '11' })),
  });
}
function lossChart(fig, hist, t, lang) {
  // Échelle logarithmique : le pic du début écraserait sinon toute la suite de la courbe.
  const ys = hist.map((h) => h[2]);
  const lo = Math.floor(Math.log10(Math.min(...ys))), hi = Math.ceil(Math.log10(Math.max(...ys)));
  const yTicks = Array.from({ length: hi - lo + 1 }, (_, i) => 10 ** (lo + i));
  lineChart(fig, {
    title: t('back.chartLoss'), sub: t('back.chartLossSub'), xs: hist.map((h) => h[0]), yTicks, xLabel: t('back.step'),
    yFmt: (v, full) => nf(lang, v, full ? 4 : Math.max(0, -Math.floor(Math.log10(v)))),
    series: [{ name: t('back.loss'), color: RAMP[2], ys }],
  });
}
