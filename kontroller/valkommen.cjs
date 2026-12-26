const UT = require('./ut.cjs');
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const S = UT; const A = 'http://127.0.0.1:4180/'; const W = 'http://127.0.0.1:4190/';
let fel = 0, n = 0; const ok = (v, t) => { n++; if (!v) fel++; console.log((v ? 'OK  ' : 'FEL ') + t); };
const vanta = (p, ms) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  for (const [namn, vp] of [['mobil', { width: 390, height: 844 }], ['dator', { width: 1280, height: 900 }]]) {
    const c = await b.newContext({ viewport: vp }); const p = await c.newPage();
    const konsol = []; p.on('pageerror', (e) => konsol.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') konsol.push(m.text()) });
    await p.route('https://valv.test/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    await p.goto(A); await vanta(p, 1300);
    ok(await p.getByRole('heading', { level: 1, name: 'Välkommen till Styrsam' }).isVisible(), `${namn}: första besöket börjar med välkomsten`);
    ok((await p.locator('[data-test=valkommen] li').count()) === 3, `${namn}: tre korta punkter om vad Styrsam gör`);
    ok((await p.locator('main button.bg-primary').count()) === 1, `${namn}: en huvudknapp`);
    const kn = await p.getByRole('button', { name: 'Logga in', exact: true }).boundingBox();
    ok(kn && kn.height >= 48, `${namn}: knappen Logga in är minst 48 punkter hög`);
    ok(kn && kn.y + kn.height <= 660, `${namn}: knappen Logga in syns utan att man rullar, också i en webbläsare med fält uppe och nere`);
    ok(await p.getByRole('link', { name: 'Prova utan konto' }).isVisible(), `${namn}: Prova utan konto finns`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${namn}: inget sticker ut åt sidan`);
    ok(await p.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => e.childNodes.length && [...e.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())).every((e) => parseFloat(getComputedStyle(e).fontSize) >= 16)), `${namn}: all text är minst 16 punkter`);
    await p.screenshot({ path: S + `vk/${namn}.png`, fullPage: true });
    await p.getByRole('button', { name: 'Logga in', exact: true }).click(); await vanta(p, 500);
    ok(await p.getByRole('heading', { level: 1, name: 'Logga in' }).isVisible() && await p.getByLabel('E-postadress').isVisible(), `${namn}: Logga in visar fältet för e-postadressen`);
    ok(konsol.length === 0, `${namn}: inga fel i konsolen ${konsol.join(' | ')}`);
    await c.close();
  }
  // Har man loggat in förut går man direkt till e-postadressen
  {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } });
    await c.addInitScript(() => localStorage.setItem('valv-har-loggat-in', '1'));
    const p = await c.newPage(); await p.route('https://valv.test/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    await p.goto(A); await vanta(p, 1200);
    ok(await p.getByLabel('E-postadress').isVisible() && !(await p.locator('[data-test=valkommen]').isVisible()), 'den som har loggat in förut kommer direkt till e-postadressen');
    await c.close();
  }
  // Kvällsläget
  {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' }); const p = await c.newPage();
    await p.route('https://valv.test/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    await p.goto(A); await vanta(p, 1200); await p.screenshot({ path: S + 'vk/kvall.png', fullPage: true });
    ok(await p.getByRole('heading', { name: 'Välkommen till Styrsam' }).isVisible(), 'kvällsläget visar välkomsten');
    await c.close();
  }
  // Hemsidan → Logga in → direkt till inloggningen
  {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage();
    await p.goto(W); await vanta(p, 800);
    ok(new URL(p.url()).pathname === '/' && await p.getByRole('heading', { level: 1 }).first().isVisible(), 'adressen visar hemsidan först');
    await p.screenshot({ path: S + 'vk/hemsida-topp.png' });
    await c.close();
  }
  await b.close();
  console.log(`${n - fel}/${n} gick igenom`); process.exit(fel ? 1 : 0);
})();
