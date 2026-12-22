// Påminnelser under Meny, överlämningen med obetalt och årets uppgifter, och länken till hemsidan från inloggningen.
const UT = require('./ut.cjs');
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const S = UT;
const B = 'http://127.0.0.1:4190/app/';
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const vanta = (p, ms = 900) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  const fel = [], nat = [];
  p.on('pageerror', (e) => fel.push('PAGE ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) });
  ctx.on('request', (r) => { if (!/^(http:\/\/127\.0\.0\.1|data:|blob:)/.test(r.url())) nat.push(r.url()) });
  const som = async (namn) => { await p.getByLabel('Du ser appen som').selectOption({ label: namn }); await vanta(p, 1100) };
  const flik = async (namn) => { await p.getByRole('navigation', { name: 'Huvudmeny' }).last().getByRole('button', { name: namn, exact: true }).click(); await vanta(p) };
  const text = () => p.locator('main').innerText();
  await p.goto(B + '?visning#idag'); await vanta(p, 1800);

  // ---- Påminnelser
  await flik('Meny'); await p.getByRole('button', { name: /^Inställningar/ }).click(); await p.waitForTimeout(600);
  const vaxel = p.getByRole('switch', { name: /Mejla mig när något väntar/ });
  ok(await vaxel.isVisible(), 'Inställningar: påminnelserna finns för ordföranden');
  ok((await vaxel.getAttribute('aria-checked')) === 'true', 'påminnelserna är på från början');
  ok((await text()).includes('Mejlet säger bara hur mycket som väntar'), 'texten säger vad mejlet innehåller');
  const hojd = (await vaxel.boundingBox()).height;
  ok(hojd >= 48, `växeln är minst 48 punkter hög (${Math.round(hojd)})`);
  await vaxel.click(); await vanta(p, 700);
  ok((await vaxel.getAttribute('aria-checked')) === 'false', 'påminnelserna går att stänga av');
  ok(await p.getByText('Påminnelserna är av.').isVisible().catch(() => false), 'beskedet säger att de är av');
  await p.screenshot({ path: S + 'n4/meny.png', fullPage: true });
  await flik('Idag'); await flik('Meny'); await p.getByRole('button', { name: /^Inställningar/ }).click(); await p.waitForTimeout(600);
  ok((await p.getByRole('switch', { name: /Mejla mig när något väntar/ }).getAttribute('aria-checked')) === 'false', 'valet finns kvar när man kommer tillbaka');
  const andra = (await p.getByLabel('Du ser appen som').locator('option').allTextContents());
  const kassor = andra.find((x) => /kassör/i.test(x)), revisor = andra.find((x) => /revisor/i.test(x));
  await som(kassor); await flik('Meny'); await p.getByRole('button', { name: /^Inställningar/ }).click(); await p.waitForTimeout(600);
  ok((await p.getByRole('switch', { name: /Mejla mig när något väntar/ }).getAttribute('aria-checked')) === 'true', 'kassörens val är sitt eget');
  await som(revisor); await flik('Meny'); await p.getByRole('button', { name: /^Inställningar/ }).click(); await p.waitForTimeout(600);
  ok(!(await p.getByRole('switch', { name: /Mejla mig när något väntar/ }).isVisible().catch(() => false)), 'revisorn har inga påminnelser att välja');

  // ---- Överlämningen
  const ordf = andra.find((x) => /ordförande/i.test(x));
  await som(ordf); await flik('Meny');
  await p.getByRole('button', { name: /^Föreningen(?!s)/ }).click(); await vanta(p, 900);
  await p.getByRole('button', { name: /^Överlämning vid styrelsebyte/ }).click(); await vanta(p, 1500);
  let t = await text();
  ok(/attesterad faktura är inte markerad som betald|attesterade fakturor är inte markerade som betalda/.test(t), 'överlämningen tar upp attesterade fakturor som inte är betalda');
  ok(t.includes('Norrström Energi'), 'den obetalda fakturan står med leverantör');
  ok(t.includes('Årets uppgifter') && t.includes('Gå igenom föreningens försäkring'), 'överlämningen tar upp årets uppgifter');
  await p.screenshot({ path: S + 'n4/overlamning.png', fullPage: true });
  const bredd = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(bredd <= 0, 'inget sticker ut i sidled i överlämningen');

  // ---- Inloggningen har länkar för den som är ny
  const c2 = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p2 = await c2.newPage();
  await p2.route('**/valv.test/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await p2.goto(B); await vanta(p2, 1500);
  ok(await p2.getByRole('link', { name: 'Prova utan konto' }).isVisible(), 'inloggningen: Prova utan konto');
  const hem = p2.getByRole('link', { name: 'läs mer om Styrsam' });
  ok(await hem.isVisible(), 'inloggningen: länk till hemsidan');
  ok((await p2.locator('button.bg-primary, button[class*="bg-primary"]').count()) === 1, 'inloggningen har en huvudknapp');
  await p2.screenshot({ path: S + 'n4/inloggning.png', fullPage: true });
  await hem.click(); await vanta(p2, 900);
  ok(/127\.0\.0\.1:4190\/\?hem$/.test(p2.url()) && await p2.getByRole('heading', { level: 1 }).isVisible(), 'länken leder till hemsidan: ' + p2.url());
  await c2.close();

  ok(fel.length === 0, 'inga fel i konsolen ' + fel.join(' | ').slice(0, 300));
  ok(nat.length === 0, 'inga anrop lämnar webbläsaren i visningsläget ' + nat.slice(0, 3).join(' '));
  await b.close();
  console.log(`\n${n - fail} av ${n} gick igenom`);
  process.exit(fail ? 1 : 0);
})();
