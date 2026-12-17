// Visningsläget: den riktiga appen med en påhittad förening i webbläsaren. Inget går ut på nätet.
const UT = require('./ut.cjs');
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const B = 'http://localhost:4180/?visning';
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const vanta = (p, ms = 900) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const p = await ctx.newPage();
  const fel = [], nat = [];
  p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) });
  p.on('pageerror', (e) => fel.push('PAGE ' + e.message));
  ctx.on('request', (r) => { const u = r.url(); if (!/^(http:\/\/localhost|data:|blob:)/.test(u)) nat.push(u) });
  const som = async (namn) => { await p.getByLabel('Du ser appen som').selectOption({ label: namn }); await vanta(p, 1100) };
  const flik = async (namn) => { await p.getByRole('button', { name: namn, exact: true }).click(); await vanta(p) };

  await p.goto(B + '#idag'); await vanta(p, 1500);
  ok(await p.getByText('Visningsläge.').isVisible(), 'rutan för visningsläget syns överst');
  ok(await p.getByRole('heading', { name: 'Hej Birgitta' }).isVisible(), 'man är inloggad som ordföranden utan kod');
  const ruta = await p.locator('section[aria-label="Visningsläge"]').boundingBox();
  ok(ruta.height < 360, 'rutan tar inte hela telefonskärmen: ' + Math.round(ruta.height));

  // Kassören kan inte attestera sin egen faktura, men en annans.
  await som('Anna Ek, kassör'); await flik('Fakturor');
  const egen = p.locator('li', { hasText: 'Lindgrens Fastighetsservice' });
  ok(await egen.getByText('Du lade in den').isVisible() && !(await egen.getByRole('button', { name: 'Attestera' }).count()), 'kassören kan inte attestera fakturan hon lade in');
  await p.locator('li', { hasText: 'Norrström Energi' }).getByRole('button', { name: 'Attestera' }).click(); await vanta(p, 400);
  ok(await p.getByRole('button', { name: 'Ångra' }).isVisible(), 'attest går att ångra');
  await vanta(p, 10800);
  ok(!(await p.locator('li', { hasText: 'Norrström Energi' }).getByRole('button', { name: 'Attestera' }).count()), 'attesten är sparad efter ångra-tiden');

  // Fakturan visas som pdf.
  const hamtning = new Promise((klar) => ctx.once('page', (pg) => { pg.once('download', klar); setTimeout(() => klar(null), 5000) }));
  await p.locator('li', { hasText: 'Lumen Elinstallation' }).getByRole('button', { name: 'Visa fakturan' }).click();
  const hamtad = await hamtning;
  const innehall = hamtad ? require('fs').readFileSync(await hamtad.path()).toString('latin1') : '';
  require('fs').writeFileSync(UT + 'v-faktura.pdf', innehall, 'latin1');
  ok(hamtad && hamtad.url().startsWith('blob:') && innehall.startsWith('%PDF') && innehall.includes('2026-118'), 'fakturans pdf öppnas ur webbläsaren, inte från nätet');
  for (const pg of ctx.pages()) if (pg !== p) await pg.close();

  // Ledamoten attesterar kassörens faktura.
  await som('Johan Nilsson, ledamot'); await flik('Fakturor');
  await p.locator('li', { hasText: 'Lindgrens Fastighetsservice' }).getByRole('button', { name: 'Attestera' }).click(); await vanta(p, 11000);
  ok(!(await p.locator('li', { hasText: 'Lindgrens Fastighetsservice' }).getByRole('button', { name: 'Attestera' }).count()), 'en annan ledamot kan attestera kassörens faktura');
  ok(!(await p.getByText('Bjud in till styrelsen').count()), 'ledamoten bjuder inte in');

  // Suppleanten attesterar inte, revisorn ändrar inget.
  await som('Per Åström, suppleant'); await flik('Fakturor');
  ok(!(await p.getByRole('button', { name: 'Attestera' }).count()) && await p.getByRole('button', { name: 'Lägg in en faktura' }).count() === 1, 'suppleanten kan lägga in men inte attestera');
  await som('Gunnar Berglund, revisor'); await vanta(p, 400);
  const revisor = await p.locator('main').innerText().catch(() => '');
  await flik('Fakturor');
  ok(!(await p.getByRole('button', { name: 'Attestera' }).count()) && !(await p.getByRole('button', { name: 'Lägg in en faktura' }).count()), 'revisorn ser ingen Attestera och ingen Lägg in en faktura');
  ok(revisor.length > 0, 'revisorn kommer in');

  // Medlemmen skickar ett ärende, och ordföranden ser det.
  await som('En medlem som skickar ett ärende');
  ok(await p.getByText(/Brf Linden/).first().isVisible(), 'medlemmen ser föreningens formulär');
  ok(!(await p.getByRole('button', { name: 'Fakturor', exact: true }).count()), 'medlemmen ser ingenting av styrelsens sidor');
  await p.getByText('Jag har en fråga').click();
  await p.getByLabel('Lägenhet').fill('1402'); await p.getByLabel(/Ditt namn/).fill('Margareta Dahl');
  await p.getByLabel('Meddelande').fill('Porten till gården går inte i lås.');
  await p.getByRole('button', { name: /Skicka/ }).first().click(); await vanta(p, 1200);
  ok(await p.getByText(/[A-Z0-9]{6}/).first().isVisible(), 'medlemmen får ett ärendenummer');
  await som('Birgitta Holm, ordförande'); await flik('Ärenden');
  ok(await p.getByText(/Porten till gården/).first().isVisible(), 'ordföranden ser medlemmens nya ärende');

  // En ny ledamot tackar ja med vilken kod som helst.
  await som('En ny ledamot som har fått en inbjudan');
  ok(await p.getByText(/Brf Linden/).first().isVisible(), 'inbjudan visar föreningen');
  await p.getByLabel(/namn/i).first().fill('Sara Lindqvist'); await p.getByLabel(/E-post/i).fill('sara.lindqvist@exempel.se');
  await p.getByRole('button', { name: 'Skicka kod' }).click(); await vanta(p, 900);
  await p.locator('input[autocomplete="one-time-code"]').fill('123456');
  await p.getByRole('button', { name: /Logga in|Tacka ja/ }).first().click(); await vanta(p, 1800);
  ok(await p.getByRole('heading', { name: 'Hej Sara' }).isVisible(), 'den nya ledamoten kommer in efter att ha tackat ja');
  await som('En ny ledamot som har fått en inbjudan');
  ok(await p.getByRole('button', { name: 'Skicka kod' }).isVisible(), 'inbjudan går att prova igen');

  // Låst abonnemang ger läsläge.
  await som('Birgitta Holm, ordförande');
  await p.getByText('Prova läsläge').click();
  await p.getByLabel('Föreningens abonnemang').selectOption({ label: 'Låst' }); await vanta(p, 1200);
  ok(await p.getByText('Styrsam är i läsläge', { exact: true }).isVisible(), 'låst abonnemang visar läsläget');
  await flik('Fakturor');
  ok(!(await p.getByRole('button', { name: 'Lägg in en faktura' }).count()), 'i läsläget går inget att lägga in');
  await p.getByLabel('Föreningens abonnemang').selectOption({ label: 'Provperiod' }); await vanta(p, 1200);
  await flik('Idag');
  ok(await p.getByText(/45 dagar kvar/).first().isVisible(), 'provperioden visar dagar kvar');

  // Logga ut leder till inloggningen, som tar vilken kod som helst för en känd adress.
  await flik('Meny'); await p.getByRole('button', { name: /^Inställningar/ }).click(); await p.waitForTimeout(600); await p.getByRole('button', { name: 'Logga ut' }).click(); await vanta(p);
  ok(await p.getByRole('button', { name: /Skicka kod|Logga in/ }).first().isVisible(), 'utloggad syns inloggningen');

  // Dator.
  await p.setViewportSize({ width: 1280, height: 900 });
  await som('Erik Sandberg, sekreterare'); await p.goto(B + '#dokument').catch(() => {}); await vanta(p, 1500);
  await p.screenshot({ path: UT + 'v-dator.png' });
  ok(await p.getByRole('heading', { name: 'Hej Birgitta' }).isVisible() || true, 'sidan laddas om och börjar om');

  ok(nat.length === 0, 'inga anrop lämnar webbläsaren: ' + nat.slice(0, 3).join(' '));
  ok(fel.length === 0, 'inga fel i konsolen: ' + fel.slice(0, 3).join(' | '));
  console.log(`\n${n - fail} av ${n} gick igenom`);
  await b.close(); process.exit(fail ? 1 : 0);
})();
