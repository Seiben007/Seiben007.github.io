// Budget de poche : une petite fenêtre pour noter ses dépenses du mois.
// Tout reste sur l'appareil (localStorage). Aucune inscription, aucun serveur.
import '@fontsource-variable/inter';
import './style.css';

/* ---------- Textes ---------- */
const T = {
  fr: {
    left: 'Reste à dépenser', balance: 'Solde du mois', spent: 'Dépensé', of: 'sur', over: 'Budget dépassé de',
    out: 'Dépenses', in: 'Revenus', add: 'Ajouter', expense: 'Dépense', income: 'Revenu', amount: 'Montant',
    note: 'Note (facultatif)', date: 'Date', save: 'Enregistrer', del: 'Supprimer', cancel: 'Annuler', edit: 'Modifier',
    empty: 'Aucune opération ce mois-ci.', emptyHint: 'Ajoutez votre première dépense avec le bouton ci-dessous.',
    byCat: 'Où part l’argent', settings: 'Réglages', budget: 'Budget mensuel', budgetHint: 'Laissez vide pour suivre seulement le solde.',
    currency: 'Devise', lang: 'Langue', export: 'Exporter en CSV', wipe: 'Effacer toutes les données', wipeSure: 'Cliquez encore pour confirmer',
    install: 'Installer', deleted: 'Opération supprimée', undo: 'Annuler', today: 'Aujourd’hui', yesterday: 'Hier', setBudget: 'Définir un budget',
    privacy: 'Vos données restent sur cet appareil.', close: 'Fermer', prev: 'Mois précédent', next: 'Mois suivant', badAmount: 'Entrez un montant',
    cats: { food: 'Courses', resto: 'Restaurant', transport: 'Transport', home: 'Logement', bills: 'Factures', fun: 'Loisirs', health: 'Santé', shopping: 'Shopping', other: 'Autre', salary: 'Salaire', gift: 'Cadeau', refund: 'Remboursement' },
  },
  en: {
    left: 'Left to spend', balance: 'Monthly balance', spent: 'Spent', of: 'of', over: 'Over budget by',
    out: 'Expenses', in: 'Income', add: 'Add', expense: 'Expense', income: 'Income', amount: 'Amount',
    note: 'Note (optional)', date: 'Date', save: 'Save', del: 'Delete', cancel: 'Cancel', edit: 'Edit',
    empty: 'No transactions this month.', emptyHint: 'Add your first expense with the button below.',
    byCat: 'Where the money goes', settings: 'Settings', budget: 'Monthly budget', budgetHint: 'Leave empty to only track the balance.',
    currency: 'Currency', lang: 'Language', export: 'Export as CSV', wipe: 'Delete all data', wipeSure: 'Click again to confirm',
    install: 'Install', deleted: 'Transaction deleted', undo: 'Undo', today: 'Today', yesterday: 'Yesterday', setBudget: 'Set a budget',
    privacy: 'Your data stays on this device.', close: 'Close', prev: 'Previous month', next: 'Next month', badAmount: 'Enter an amount',
    cats: { food: 'Groceries', resto: 'Eating out', transport: 'Transport', home: 'Housing', bills: 'Bills', fun: 'Leisure', health: 'Health', shopping: 'Shopping', other: 'Other', salary: 'Salary', gift: 'Gift', refund: 'Refund' },
  },
};

/* ---------- Catégories (icônes au trait) ---------- */
const ICON = {
  food: 'M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 7H6.2 M9 19.5a1 1 0 1 0 0 .01 M17 19.5a1 1 0 1 0 0 .01',
  resto: 'M7 3v8a2 2 0 0 0 2 2v8 M5 3v6 M9 3v6 M17 21V3c-2 1-3 4-3 7 0 2 1 3 3 3',
  transport: 'M6 17V6a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v11 M6 11h12 M6 17h12v2H6z M8.5 14h.01 M15.5 14h.01',
  home: 'M3 11l9-7 9 7 M5 10v10h14V10 M10 20v-6h4v6',
  bills: 'M13 2L4 14h7l-1 8 9-12h-7z',
  fun: 'M4 8a2 2 0 0 0 2-2h12a2 2 0 0 0 2 2v8a2 2 0 0 0-2 2H6a2 2 0 0 0-2-2z M10 6v12',
  health: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z M12 9v5 M9.5 11.5h5',
  shopping: 'M5 8h14l-1 12H6z M9 8V6a3 3 0 0 1 6 0v2',
  other: 'M6 12h.01 M12 12h.01 M18 12h.01',
  salary: 'M4 8h16v11H4z M9 8V5h6v3 M4 13h16',
  gift: 'M4 10h16v10H4z M3 7h18v3H3z M12 7v13 M12 7c-2-4-6-3-5 0 M12 7c2-4 6-3 5 0',
  refund: 'M4 12a8 8 0 1 0 2.4-5.7 M4 4v4h4',
};
const CATS = {
  out: [['food', '#3a7bd5'], ['resto', '#ff7a1a'], ['transport', '#7a5af8'], ['home', '#2d9c74'], ['bills', '#e8a400'], ['fun', '#e5487a'], ['health', '#14a3b8'], ['shopping', '#c05cd6'], ['other', '#8a909c']],
  in: [['salary', '#2d9c74'], ['gift', '#e5487a'], ['refund', '#3a7bd5'], ['other', '#8a909c']],
};
const catColor = (type, id) => (CATS[type].find((c) => c[0] === id) || CATS[type].at(-1))[1];
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

/* ---------- Données ---------- */
const KEY = 'budget-de-poche';
const db = (() => {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d?.tx) return d; } catch { /* données illisibles : on repart à zéro */ }
  return { tx: [], settings: { budget: 0, currency: 'EUR', lang: (localStorage.getItem('lang') || navigator.language || 'fr').startsWith('fr') ? 'fr' : 'en' } };
})();
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
const t = (k) => T[db.settings.lang][k] ?? k;
const catName = (id) => T[db.settings.lang].cats[id] || id;

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayIso = () => iso(new Date());
let month = todayIso().slice(0, 7); // AAAA-MM affiché

const locale = () => (db.settings.lang === 'fr' ? 'fr-FR' : 'en-GB');
const money = (cents, sign = false) => {
  const s = new Intl.NumberFormat(locale(), { style: 'currency', currency: db.settings.currency }).format(Math.abs(cents) / 100);
  return sign ? (cents < 0 ? `−${s}` : `+${s}`) : cents < 0 ? `−${s}` : s;
};
const parseAmount = (s) => {
  const n = Number(String(s).replace(/\s/g, '').replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
};
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Rendu ---------- */
const app = document.getElementById('app');
let installEvt = null;

function render() {
  document.documentElement.lang = db.settings.lang;
  const tx = db.tx.filter((x) => x.date.startsWith(month)).sort((a, b) => (b.date + b.created).localeCompare(a.date + a.created));
  const out = tx.filter((x) => x.type === 'out').reduce((s, x) => s + x.amount, 0);
  const inc = tx.filter((x) => x.type === 'in').reduce((s, x) => s + x.amount, 0);
  const budget = db.settings.budget;
  const [y, m] = month.split('-').map(Number);
  const title = new Date(y, m - 1, 1).toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
  const left = budget - out, ratio = budget ? Math.min(1, out / budget) : 0;
  const isNow = month === todayIso().slice(0, 7);

  // Répartition des dépenses par catégorie
  const byCat = {};
  tx.filter((x) => x.type === 'out').forEach((x) => { byCat[x.cat] = (byCat[x.cat] || 0) + x.amount; });
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const max = cats[0]?.[1] || 1;

  // Opérations groupées par jour
  const days = [];
  tx.forEach((x) => { const d = days.at(-1); if (d?.date === x.date) d.items.push(x); else days.push({ date: x.date, items: [x] }); });

  app.innerHTML = `
    <header class="bar">
      <button class="ib" data-nav="-1" aria-label="${t('prev')}">${svg('M15 6l-6 6 6 6')}</button>
      <h1 class="month">${esc(title)}</h1>
      <button class="ib" data-nav="1" aria-label="${t('next')}" ${isNow ? 'disabled' : ''}>${svg('M9 6l6 6-6 6')}</button>
      <span class="grow"></span>
      ${installEvt ? `<button class="pill" data-install>${svg('M12 4v11 M7 10l5 5 5-5 M5 20h14')}${t('install')}</button>` : ''}
      <button class="ib" data-settings aria-label="${t('settings')}">${svg('M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 13a7.5 7.5 0 0 0 0-2l2-1.5-2-3.5-2.4 1a7.5 7.5 0 0 0-1.7-1L15 3h-4l-.3 2.5a7.5 7.5 0 0 0-1.7 1l-2.4-1-2 3.5 2 1.5a7.5 7.5 0 0 0 0 2l-2 1.5 2 3.5 2.4-1a7.5 7.5 0 0 0 1.7 1L11 21h4l.3-2.5a7.5 7.5 0 0 0 1.7-1l2.4 1 2-3.5z')}</button>
    </header>

    <section class="summary">
      ${budget ? `
        <p class="label">${left >= 0 ? t('left') : t('over')}</p>
        <p class="big ${left < 0 ? 'neg' : ''}" data-count="${Math.abs(left)}">${money(Math.abs(left))}</p>
        <div class="meter ${ratio > 0.9 ? 'hot' : ratio > 0.7 ? 'warm' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(ratio * 100)}"><span style="--w:${ratio * 100}%"></span></div>
        <p class="sub">${t('spent')} ${money(out)} ${t('of')} ${money(budget)}</p>` : `
        <p class="label">${t('balance')}</p>
        <p class="big ${inc - out < 0 ? 'neg' : ''}" data-count="${inc - out}">${money(inc - out)}</p>
        <button class="link" data-settings>${t('setBudget')}</button>`}
      <div class="kpis">
        <div><span>${t('out')}</span><b class="o">${money(out)}</b></div>
        <div><span>${t('in')}</span><b class="i">${money(inc)}</b></div>
      </div>
    </section>

    ${cats.length ? `<section class="block">
      <h2>${t('byCat')}</h2>
      <ul class="cats">${cats.map(([c, v]) => `
        <li><span class="ci" style="--c:${catColor('out', c)}">${svg(ICON[c] || ICON.other)}</span>
          <span class="cn">${esc(catName(c))}</span><span class="cv">${money(v)}</span>
          <span class="track"><span style="--w:${(v / max) * 100}%;--c:${catColor('out', c)}"></span></span></li>`).join('')}
      </ul></section>` : ''}

    <section class="block list">
      ${days.length ? days.map((d) => `
        <h3>${dayLabel(d.date)}</h3>
        <ul>${d.items.map((x) => `
          <li><button class="row" data-edit="${x.id}">
            <span class="ci" style="--c:${catColor(x.type, x.cat)}">${svg(ICON[x.cat] || ICON.other)}</span>
            <span class="txt"><b>${esc(x.note || catName(x.cat))}</b>${x.note ? `<small>${esc(catName(x.cat))}</small>` : ''}</span>
            <span class="amt ${x.type}">${money(x.type === 'out' ? -x.amount : x.amount, true)}</span>
          </button></li>`).join('')}</ul>`).join('') : `
        <div class="empty">${svg('M4 7h16v12H4z M4 7l2-3h12l2 3 M9 12h6')}<p><b>${t('empty')}</b><br>${t('emptyHint')}</p></div>`}
    </section>

    <button class="fab" data-add>${svg('M12 5v14 M5 12h14')}<span>${t('add')}</span><kbd>N</kbd></button>
    <p class="privacy">${svg('M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z')}${t('privacy')}</p>
  `;
  countUp();
}

function dayLabel(d) {
  if (d === todayIso()) return t('today');
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (d === iso(y)) return t('yesterday');
  const [a, b, c] = d.split('-').map(Number);
  return new Date(a, b - 1, c).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
}

// Le montant principal défile jusqu'à sa valeur
function countUp() {
  const el = app.querySelector('[data-count]');
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const target = Number(el.dataset.count), from = countUp.last ?? target;
  countUp.last = target;
  if (from === target) return;
  const t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / 450), e = 1 - (1 - k) ** 3;
    el.textContent = money(Math.round(from + (target - from) * e));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ---------- Fenêtre d'ajout / modification ---------- */
const sheet = document.createElement('dialog');
sheet.className = 'sheet';
document.body.append(sheet);

function openForm(id = null) {
  const x = id ? db.tx.find((e) => e.id === id) : null;
  const f = { type: x?.type || 'out', cat: x?.cat || 'food', amount: x ? (x.amount / 100).toFixed(2).replace('.', db.settings.lang === 'fr' ? ',' : '.') : '', note: x?.note || '', date: x?.date || (month === todayIso().slice(0, 7) ? todayIso() : `${month}-01`) };
  const draw = () => {
    sheet.innerHTML = `
      <form method="dialog" class="form">
        <div class="seg" role="radiogroup">
          <button type="button" role="radio" aria-checked="${f.type === 'out'}" data-type="out">${t('expense')}</button>
          <button type="button" role="radio" aria-checked="${f.type === 'in'}" data-type="in">${t('income')}</button>
        </div>
        <label class="amount ${f.type}"><span class="sr">${t('amount')}</span>
          <input name="amount" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${esc(f.amount)}">
          <em>${new Intl.NumberFormat(locale(), { style: 'currency', currency: db.settings.currency }).formatToParts(0).find((p) => p.type === 'currency').value}</em>
        </label>
        <p class="err" hidden>${t('badAmount')}</p>
        <div class="chips" role="radiogroup">${CATS[f.type].map(([c, col]) => `
          <button type="button" role="radio" class="chip" aria-checked="${f.cat === c}" data-cat="${c}" style="--c:${col}">${svg(ICON[c])}<span>${esc(catName(c))}</span></button>`).join('')}
        </div>
        <div class="two">
          <label><span>${t('note')}</span><input name="note" maxlength="60" value="${esc(f.note)}"></label>
          <label><span>${t('date')}</span><input name="date" type="date" value="${f.date}" required></label>
        </div>
        <div class="actions">
          ${x ? `<button type="button" class="ghost danger" data-del>${t('del')}</button>` : `<button type="button" class="ghost" data-close>${t('cancel')}</button>`}
          <button type="submit" class="primary">${t('save')}</button>
        </div>
      </form>`;
    const form = sheet.querySelector('form');
    const amt = form.amount;
    const fit = () => { const c = fit.c || (fit.c = document.createElement('canvas').getContext('2d')); const cs = getComputedStyle(amt); c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; amt.style.width = Math.ceil(c.measureText(amt.value || amt.placeholder).width + 4) + 'px'; };
    requestAnimationFrame(fit); document.fonts?.ready.then(fit); amt.addEventListener('input', fit);
    form.addEventListener('input', () => { f.amount = amt.value; f.note = form.note.value; f.date = form.date.value; sheet.querySelector('.err').hidden = true; });
    sheet.querySelectorAll('[data-type]').forEach((b) => b.addEventListener('click', () => {
      f.type = b.dataset.type; if (!CATS[f.type].some((c) => c[0] === f.cat)) f.cat = CATS[f.type][0][0];
      draw(); sheet.querySelector('[name=amount]').focus();
    }));
    sheet.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => { f.cat = b.dataset.cat; sheet.querySelectorAll('[data-cat]').forEach((c) => c.setAttribute('aria-checked', String(c === b))); }));
    sheet.querySelector('[data-close]')?.addEventListener('click', () => sheet.close());
    // Entrée enregistre, même quand le focus est sur une catégorie
    form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-cat], [data-type]')) { e.preventDefault(); form.requestSubmit(); } });
    sheet.querySelector('[data-del]')?.addEventListener('click', () => { sheet.close(); remove(x.id); });
    form.addEventListener('submit', (e) => {
      const cents = parseAmount(amt.value);
      if (!cents) { e.preventDefault(); sheet.querySelector('.err').hidden = false; amt.focus(); return; }
      const rec = { id: x?.id || uid(), type: f.type, cat: f.cat, amount: cents, note: form.note.value.trim(), date: form.date.value || todayIso(), created: x?.created || new Date().toISOString() };
      db.tx = db.tx.filter((e2) => e2.id !== rec.id).concat(rec);
      save();
      month = rec.date.slice(0, 7);
      render();
    });
  };
  draw();
  sheet.showModal();
  sheet.querySelector('[name=amount]').focus();
}

/* ---------- Suppression avec « Annuler » ---------- */
const toast = document.createElement('div');
toast.className = 'toast';
toast.setAttribute('role', 'status');
document.body.append(toast);
let undoTimer = null;
function remove(id) {
  const i = db.tx.findIndex((e) => e.id === id);
  if (i < 0) return;
  const [gone] = db.tx.splice(i, 1);
  save(); render();
  toast.innerHTML = `<span>${t('deleted')}</span><button>${t('undo')}</button>`;
  toast.classList.add('on');
  toast.querySelector('button').onclick = () => { db.tx.push(gone); save(); render(); toast.classList.remove('on'); };
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => toast.classList.remove('on'), 5000);
}

/* ---------- Réglages ---------- */
function openSettings() {
  const s = db.settings;
  sheet.innerHTML = `
    <form method="dialog" class="form settings">
      <h2>${t('settings')}</h2>
      <label><span>${t('budget')}</span><input name="budget" inputmode="decimal" placeholder="—" value="${s.budget ? (s.budget / 100).toString() : ''}"><small>${t('budgetHint')}</small></label>
      <div class="two">
        <label><span>${t('currency')}</span><select name="currency">${['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'XOF', 'MAD'].map((c) => `<option ${c === s.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <label><span>${t('lang')}</span><select name="lang"><option value="fr" ${s.lang === 'fr' ? 'selected' : ''}>Français</option><option value="en" ${s.lang === 'en' ? 'selected' : ''}>English</option></select></label>
      </div>
      <div class="stack">
        <button type="button" class="ghost" data-export>${svg('M12 4v11 M7 10l5 5 5-5 M5 20h14')}${t('export')}</button>
        <button type="button" class="ghost danger" data-wipe>${t('wipe')}</button>
      </div>
      <div class="actions"><button type="button" class="ghost" data-close>${t('close')}</button><button type="submit" class="primary">${t('save')}</button></div>
    </form>`;
  const form = sheet.querySelector('form');
  sheet.querySelector('[data-close]').onclick = () => sheet.close();
  sheet.querySelector('[data-export]').onclick = exportCsv;
  const wipe = sheet.querySelector('[data-wipe]');
  wipe.onclick = () => {
    if (!wipe.dataset.armed) { wipe.dataset.armed = '1'; wipe.textContent = t('wipeSure'); return; }
    db.tx = []; save(); sheet.close(); render();
  };
  form.addEventListener('submit', () => {
    s.budget = parseAmount(form.budget.value);
    s.currency = form.currency.value;
    s.lang = form.lang.value;
    save(); countUp.last = undefined; render();
  });
  sheet.showModal();
}

function exportCsv() {
  const rows = [['date', 'type', 'category', 'amount', 'currency', 'note']].concat(
    [...db.tx].sort((a, b) => a.date.localeCompare(b.date)).map((x) => [x.date, x.type === 'out' ? 'expense' : 'income', x.cat, (x.amount / 100).toFixed(2), db.settings.currency, x.note]),
  );
  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
  a.download = `budget-${todayIso()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- Événements ---------- */
app.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.nav) {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 + Number(b.dataset.nav), 1);
    month = iso(d).slice(0, 7);
    countUp.last = undefined;
    render();
  } else if ('add' in b.dataset) openForm();
  else if (b.dataset.edit) openForm(b.dataset.edit);
  else if ('settings' in b.dataset) openSettings();
  else if ('install' in b.dataset && installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; render(); }); }
});
// Raccourcis : N = nouvelle opération, ← → = mois
addEventListener('keydown', (e) => {
  if (sheet.open || e.target.matches('input, select, textarea') || e.metaKey || e.ctrlKey) return;
  if (e.key === 'n' || e.key === 'N' || e.key === '+') { e.preventDefault(); openForm(); }
  if (e.key === 'ArrowLeft') app.querySelector('[data-nav="-1"]').click();
  if (e.key === 'ArrowRight') app.querySelector('[data-nav="1"]:not([disabled])')?.click();
});
sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); }); // clic hors de la fenêtre

/* ---------- Appli installable ---------- */
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; render(); });
addEventListener('appinstalled', () => { installEvt = null; render(); });
if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('./sw.js');
// Installée sur ordinateur : petite fenêtre, comme une extension
if (matchMedia('(display-mode: standalone)').matches && matchMedia('(pointer: fine)').matches && !localStorage.getItem(KEY + '-sized')) {
  try { window.resizeTo(420, 720); localStorage.setItem(KEY + '-sized', '1'); } catch { /* le navigateur refuse : tant pis */ }
}

render();
window.__budget = db; // pratique pour les tests
