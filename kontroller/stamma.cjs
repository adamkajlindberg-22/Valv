// Stämman och årets uppgifter i visningsläget, som ordförande, revisor och sekreterare.
const UT = require('./ut.cjs');
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const B = 'http://localhost:4180/?visning';
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const vanta = (p, ms = 900) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  const fel = [];
  p.on('pageerror', (e) => fel.push('PAGE ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) });
  const som = async (namn) => { await p.getByLabel('Du ser appen som').selectOption({ label: namn }); await vanta(p, 1100) };
  const meny = async (titel) => { await p.getByRole('button', { name: 'Meny', exact: true }).click(); await vanta(p); await p.getByRole('button', { name: new RegExp('^' + titel + '(?!s )') }).click(); await vanta(p, 1000) };
  await p.goto(B + '#idag'); await vanta(p, 1500);

  await som('Birgitta Holm, ordförande'); await meny('Stämman');
  ok(await p.getByRole('heading', { name: 'Stämman', level: 1 }).isVisible(), 'sidan Stämman öppnas från Meny');
  ok(await p.getByText(/klockan 18\.30/).isVisible(), 'stämmans dag och tid visas');
  ok(await p.getByText('Föreningslokalen, Lindvägen 4').isVisible(), 'platsen visas');
  await p.locator('[data-test=alla-frister] > summary').click(); await vanta(p, 200);
  for (const t of ['Årsredovisningen till revisorn', 'Revisionsberättelsen från revisorn', 'Skicka kallelsen till stämman', 'Skicka årsredovisningen till Bolagsverket', 'Justerat stämmoprotokoll tillgängligt för medlemmarna'])
    ok(await p.getByText(t, { exact: true }).isVisible(), `fristen visas: ${t}`);
  ok(await p.getByText('Laddplatser för elbil på gården', { exact: true }).isVisible() && await p.getByText('Yttrande saknas').isVisible(), 'motionen visas och yttrandet saknas');

  // Yttrandet
  await p.getByRole('button', { name: 'Skriv styrelsens yttrande' }).click(); await vanta(p, 300);
  await p.getByRole('button', { name: 'Spara yttrandet' }).click(); await vanta(p, 300);
  ok(await p.getByText(/Skriv yttrandet, till exempel/).isVisible(), 'ett tomt yttrande stoppas med en förklaring');
  await p.getByLabel('Styrelsens yttrande').fill('Styrelsen föreslår att motionen bifalls.');
  await p.getByRole('button', { name: 'Spara yttrandet' }).click(); await vanta(p, 1500);
  ok(await p.getByText('Styrelsen föreslår att motionen bifalls.').isVisible() && !(await p.getByText('Yttrande saknas').count()), 'yttrandet sparas och visas');

  // En ny motion
  await p.getByRole('button', { name: 'Lägg in en motion' }).click(); await vanta(p, 300);
  await p.getByLabel('Vad den handlar om').fill('Cykelrum i källaren');
  await p.getByLabel('Motionen', { exact: true }).fill('Gör om förrådet vid trapphus B till cykelrum.');
  await p.getByLabel('Från').fill('Omar, lägenhet 1201');
  await p.getByRole('button', { name: 'Spara motionen' }).click(); await vanta(p, 1500);
  ok(await p.getByText('Cykelrum i källaren', { exact: true }).isVisible() && await p.getByText(/2 motioner/).isVisible(), 'den nya motionen läggs in');

  // Kallelsen skrivs ut
  const [flik] = await Promise.all([ctx.waitForEvent('page'), p.getByRole('button', { name: 'Skriv ut kallelsen' }).click()]);
  await flik.waitForLoadState(); const text = await flik.textContent('body');
  ok(/Kallelse till ordinarie föreningsstämma/.test(text) && /klockan 18\.30/.test(text), 'kallelsen har rubrik, dag och tid');
  ok((await flik.locator('body > ol > li').count()) === 18, 'kallelsen har dagordningens 18 punkter');
  ok(/Motion: Laddplatser för elbil på gården/.test(text) && /Motion: Cykelrum i källaren, från Omar/.test(text), 'motionerna står under rätt punkt i kallelsen');
  await flik.close();
  await p.getByRole('button', { name: 'Kallelsen är skickad' }).click(); await vanta(p, 1500);
  ok(await p.getByText(/^Skickad /).first().isVisible() && await p.getByText(/Kallelsen skickades/).isVisible(), 'det sparas att kallelsen är skickad');
  await p.screenshot({ path: UT + 'stamma-mobil.png', fullPage: true });

  // Revisorn läser men skriver inte
  await som('Gunnar Berglund, revisor'); await meny('Stämman');
  ok(await p.getByText('Cykelrum i källaren', { exact: true }).isVisible(), 'revisorn ser motionerna');
  ok(!(await p.getByRole('button', { name: 'Lägg in en motion' }).count()) && !(await p.getByRole('button', { name: /yttrande/ }).count()) && !(await p.getByRole('button', { name: 'Kallelsen är skickad' }).count()), 'revisorn kan inte ändra något');

  // Årets uppgifter: förslag varje månad och kvartal
  await som('Erik Sandberg, sekreterare'); await meny('Årets uppgifter');
  await p.getByRole('button', { name: 'Visa förslag på fler uppgifter' }).click(); await vanta(p, 400);
  const manad = p.locator('label', { hasText: 'Stäm av föreningens konto mot attestlistan' });
  ok(await manad.getByText(/sedan varje månad/).isVisible(), 'avstämningen föreslås varje månad');
  ok(await p.locator('label', { hasText: 'Gå igenom ekonomin mot budgeten' }).getByText(/sedan varje kvartal/).isVisible(), 'budgeten föreslås varje kvartal');
  ok(!(await p.locator('label', { hasText: 'Obligatorisk ventilationskontroll' }).locator('input').isChecked()), 'OVK är inte förvald, eftersom dagen står i protokollet');
  ok(await p.getByText('Skicka årsredovisningen till Bolagsverket, inom en månad efter stämman').isVisible(), 'Bolagsverket finns bland förslagen');
  const nasta = (await manad.locator('.text-help').textContent()) || '';
  await p.getByRole('button', { name: 'Lägg in de valda' }).click(); await vanta(p, 1500);
  const rad = p.locator('li', { hasText: 'Stäm av föreningens konto mot attestlistan' }).first();
  ok(await rad.isVisible(), 'de valda läggs in');
  ok(await rad.getByText(/Varje månad/).isVisible().catch(() => false), `upprepningen visas på raden (${nasta.trim()})`);
  ok(fel.length === 0, 'inga fel i konsolen' + (fel.length ? ': ' + fel.slice(0, 3).join(' | ') : ''));
  console.log(`${n - fail} av ${n} gick igenom`);
  await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1) });
