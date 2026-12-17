const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto('http://localhost:4405/th/index.html', { waitUntil: 'networkidle' });
  await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 30000 });
  await p.evaluate(() => document.fonts.ready);
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['budget', 'kanban', 'chatbot', 'maze', 'dashboard', 'etude', 'musique', 'shapes', 'chronique'];
  for (const l of ['fr', 'en']) { await p.evaluate((x) => window.lang(x), l); for (const id of ids) { await p.evaluate((i) => window.show(i), id); await p.waitForTimeout(250); await p.screenshot({ path: `${process.env.S}/th/${id}${l === 'en' ? '-en' : ''}.png` }); } }
  console.log('erreurs:', errs.join(' | ') || 'aucune');
  await b.close();
})();
