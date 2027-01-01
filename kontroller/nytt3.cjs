// Visningsläget: betalning, leverantörer, årets uppgifter, Kom igång, meny och sidhuvud.
const UT = require('./ut.cjs');
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const S = UT;
const B = 'http://localhost:4180/?visning';
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const vanta = (p, ms = 900) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage();
  const fel = [], nat = [];
  p.on('pageerror', (e) => fel.push('PAGE ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) });
  ctx.on('request', (r) => { if (!/^(http:\/\/localhost|data:|blob:)/.test(r.url())) nat.push(r.url()) });
  const som = async (namn) => { await p.getByLabel('Du ser appen som').selectOption({ label: namn }); await vanta(p, 1100) };
  const flik = async (namn) => { await p.getByRole('navigation', { name: 'Huvudmeny' }).last().getByRole('button', { name: namn, exact: true }).click(); await vanta(p) };
  const meny = async (titel) => { await flik('Meny'); await p.getByRole('button', { name: new RegExp('^' + titel + '(?!s )') }).click(); await vanta(p, 1000) };
  const text = () => p.locator('main').innerText();
  const tab = async (namn) => { await p.getByRole('tab', { name: namn }).click(); await vanta(p, 300) };
  const allt = async () => { const k = p.getByRole('button', { name: /^(En sak till kan vänta\. Visa den|\d+ saker till kan vänta\. Visa dem)$/ }); if (await k.count()) { await k.click(); await vanta(p, 300) } };
  const mer = async (om) => { await p.locator('details.mer > summary', { hasText: om }).click(); await vanta(p, 200) };
  const bild = (namn) => p.screenshot({ path: S + 'n3/' + namn + '.png', fullPage: true });
  await p.goto(B + '#idag'); await vanta(p, 1600);

  // ---- Sidhuvud och meny på telefonen
  ok(await p.getByText('Brf Linden').first().isVisible(), 'föreningens namn syns överst på telefonen');
  ok(!(await p.getByRole('button', { name: 'Logga ut', exact: true }).isVisible().catch(() => false)), 'Logga ut syns inte överst på telefonen');
  await flik('Meny');
  ok((await text()).includes('Inloggad som Birgitta Holm'), 'Meny säger vem som är inloggad');
  await p.getByRole('button', { name: /^Inställningar/ }).click(); await p.waitForTimeout(600);
  ok(await p.getByRole('button', { name: 'Logga ut', exact: true }).isVisible(), 'Logga ut finns under Meny och Inställningar');
  await flik('Meny');
  ok(await p.getByRole('button', { name: /^Leverantörer/ }).isVisible() && await p.getByRole('button', { name: /^Årets uppgifter/ }).isVisible(), 'Meny har Leverantörer och Årets uppgifter');
  await bild('meny');

  // ---- Idag för ordföranden: betala, godkänna leverantör, årets uppgift
  await flik('Idag'); await vanta(p, 600);
  ok(await p.locator('main ol > li').count() === 3 && await p.getByRole('button', { name: /^(En sak till kan vänta\. Visa den|\d+ saker till kan vänta\. Visa dem)$/ }).isVisible(), 'Idag visar tre uppgifter och en länk till resten');
  await allt();
  let t = await text();
  ok(t.includes('Fakturan från Norrström Energi ska betalas'), 'Idag: ordföranden ser att en faktura ska betalas');
  ok(t.includes('Bankgirot till Björkens Trädgård och Snöröjning väntar på ditt godkännande'), 'Idag: leverantör väntar på godkännande');
  ok(t.includes('Gå igenom föreningens försäkring'), 'Idag: årets uppgift inom en månad för den ansvariga');
  ok(!t.includes('Budget och årsavgifter'), 'Idag: någon annans årsuppgift syns inte');
  ok(await p.locator('main button.bg-ink, main button[class*="bg-ink"]').count() <= 1, 'Idag: högst en huvudknapp');
  await bild('idag-ordf');

  // ---- Attest: Att betala
  await flik('Fakturor');
  ok(await p.getByRole('tab', { name: /Att attestera/ }).getAttribute('aria-selected') === 'true', 'Fakturor öppnas på fliken Att attestera');
  await tab(/Att betala/);
  t = await text();
  ok(t.includes('Att betala') && t.includes('99303880071') && t.includes('12480,00'), 'Att betala visar bankgiro, OCR och belopp');
  ok(t.includes('Betalda') && !t.includes('24-1142'), 'Betalda är hopfälld från början');
  await p.getByRole('button', { name: /Kopiera OCR-numret/ }).click(); await vanta(p, 300);
  ok(await p.evaluate(() => navigator.clipboard.readText()) === '99303880071', 'OCR-numret kopieras');
  await p.getByRole('button', { name: /Kopiera beloppet/ }).click(); await vanta(p, 300);
  ok(await p.evaluate(() => navigator.clipboard.readText()) === '12480,00', 'beloppet kopieras som i banken');
  await bild('att-betala');
  await p.getByRole('button', { name: 'Markera som betald' }).click(); await vanta(p, 400);
  ok((await p.locator('body').innerText()).includes('markeras som betald om'), 'markera som betald går att ångra');
  ok((await text()).includes('Markerad som betald av dig'), 'raden visar att den är markerad');
  await p.getByRole('button', { name: 'Ångra' }).click(); await vanta(p, 500);
  ok(await p.getByRole('button', { name: 'Markera som betald' }).isVisible(), 'ångra tar tillbaka markeringen');
  await p.getByRole('button', { name: 'Markera som betald' }).click(); await vanta(p, 11500);
  t = await text();
  ok(t.includes('Inget att betala just nu') && !(await p.getByRole('button', { name: 'Markera som betald' }).count()), 'efter sparandet är listan Att betala tom');
  await p.getByRole('button', { name: /Visa 2 betalda fakturor/ }).click(); await vanta(p, 300);
  t = await text();
  ok(t.includes('9930388') && t.includes('av dig') && t.includes('av Anna'), 'Betalda visar vem som markerade');
  ok(await p.getByRole('button', { name: /Den är inte betald/ }).count() === 1, 'bara den egna markeringen kan tas tillbaka');
  await bild('betalda');
  await p.getByRole('button', { name: /Den är inte betald/ }).click(); await vanta(p, 900);
  ok(await p.getByRole('button', { name: 'Markera som betald' }).isVisible(), 'fakturan står under Att betala igen');

  // ---- Attest-text efter attest säger vad som händer sedan
  await som('Johan Nilsson, ledamot'); await flik('Fakturor');
  await p.getByRole('button', { name: 'Attestera' }).first().click(); await vanta(p, 400);
  ok((await p.locator('body').innerText()).includes('Sedan står den under Att betala'), 'attesten säger att fakturan hamnar under Att betala');
  await vanta(p, 11500);
  await tab(/Att betala/);
  ok((await text()).includes('24-1187') && await p.locator('#flikpanel').getByRole('button', { name: 'Markera som betald' }).count() >= 1, 'attesterad faktura flyttar till fliken Att betala');
  t = await text();
  ok(!(await flik('Idag'), await text()).includes('ska betalas'), 'ledamoten får ingen betaluppgift på Idag');

  // ---- Leverantörer
  await som('Anna Ek, kassör'); await meny('Leverantörer');
  t = await text();
  ok(t.includes('Väntar på godkännande') && t.includes('733-1182') && t.includes('Du lade in det'), 'kassören ser sitt eget förslag men kan inte godkänna');
  ok(await p.getByRole('button', { name: 'Godkänn bankgirot' }).count() === 0, 'ingen godkännknapp för den som lade in');
  await p.getByRole('button', { name: 'Lägg in en leverantör' }).click(); await vanta(p, 300);
  await p.getByLabel('Leverantör', { exact: true }).fill('Takservice Väst AB');
  await p.getByRole('textbox', { name: 'Bankgiro' }).fill('66123344');
  await p.getByRole('button', { name: 'Spara leverantören' }).click(); await vanta(p, 1200);
  t = await text();
  ok(t.includes('Takservice Väst AB') && t.includes('6612-3344'), 'ny leverantör sparas med bindestreck i bankgirot');
  await p.getByRole('button', { name: 'Lägg in en leverantör' }).click(); await vanta(p, 300);
  await p.getByLabel('Leverantör', { exact: true }).fill('Norrström Energi');
  await p.getByRole('textbox', { name: 'Bankgiro' }).fill('111-2222');
  await p.getByRole('button', { name: 'Spara leverantören' }).click(); await vanta(p, 900);
  ok((await text()).includes('har redan bankgiro 820-4471'), 'ett känt bankgiro går inte att byta här');
  await p.getByRole('button', { name: 'Avbryt' }).click(); await vanta(p, 300);
  await bild('leverantorer-kassor');

  await som('Per Åström, suppleant'); await meny('Leverantörer');
  ok(await p.getByRole('button', { name: 'Godkänn bankgirot' }).count() === 0 && (await text()).includes('Väntar på en ledamot'), 'suppleanten kan inte godkänna');
  await som('Gunnar Berglund, revisor'); await meny('Leverantörer');
  ok(await p.getByRole('button').filter({ hasText: /Godkänn|Lägg in|Ta bort/ }).count() === 0, 'revisorn kan bara läsa leverantörerna');

  await som('Johan Nilsson, ledamot'); await flik('Idag'); await allt();
  ok((await text()).includes('2 leverantörer väntar på ditt godkännande'), 'ledamoten ser två förslag på Idag');
  await p.getByRole('button', { name: 'Gå till leverantörerna' }).click(); await vanta(p, 900);
  await p.getByRole('button', { name: 'Godkänn bankgirot' }).first().click(); await vanta(p, 300);
  ok((await text()).includes('Jämför') , 'godkännandet ber ledamoten jämföra först');
  await bild('leverantor-godkann');
  await p.getByRole('button', { name: 'Bankgirot stämmer' }).click(); await vanta(p, 1100);
  t = await text();
  ok(/Kända bankgiron[\s\S]*Björkens Trädgård och Snöröjning/.test(t), 'godkänt bankgiro flyttar till Kända bankgiron');
  await p.getByRole('button', { name: /Ta bort förslaget/ }).click(); await vanta(p, 1100);
  ok(!(await text()).includes('Takservice Väst AB'), 'ett borttaget förslag utan fakturor försvinner');

  // En faktura till det nyss godkända bankgirot spärras inte.
  await som('Anna Ek, kassör'); await flik('Fakturor');
  await p.getByRole('button', { name: 'Lägg in en faktura' }).click(); await vanta(p, 300);
  ok(await p.getByLabel('OCR-nummer eller meddelande').isVisible(), 'fakturaformuläret har fält för OCR');

  // ---- Årets uppgifter
  await som('Birgitta Holm, ordförande'); await meny('Årets uppgifter');
  t = await text();
  ok(t.includes('Budget och årsavgifter för nästa år') && t.includes('Anna Ek är ansvarig') && t.includes('Vart sjätte år'), 'årets uppgifter listas med ansvarig och hur ofta');
  await bild('aret');
  await p.getByRole('button', { name: /Det är klart.*försäkring/ }).click(); await vanta(p, 11500);
  t = await text();
  ok(/Gå igenom föreningens försäkring[\s\S]*Senast klart/.test(t), 'klar uppgift flyttas fram och visar när den senast var klar');
  const ar = new Date(Date.now() + 24 * 864e5).getFullYear() + 1;
  ok(new RegExp('Gå igenom föreningens försäkring\\s+\\d+\\s+\\w+ ' + ar).test(t), 'nästa gång är om ett år');
  await p.getByRole('button', { name: 'Lägg till en uppgift' }).click(); await vanta(p, 300);
  await p.getByLabel('Vad som ska göras').fill('Hissbesiktning');
  await p.getByLabel('Nästa gång det ska vara klart').fill(new Date(Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) + 'T12:00:00Z') + 9 * 864e5).toISOString().slice(0, 10));
  await p.getByLabel('Vem som ser till att det blir gjort').selectOption({ label: 'Johan Nilsson' });
  await p.getByRole('button', { name: 'Spara uppgiften' }).click(); await vanta(p, 1100);
  ok((await text()).includes('Hissbesiktning') && (await text()).includes('Johan Nilsson är ansvarig'), 'egen uppgift sparas');
  await p.getByRole('button', { name: 'Visa förslag på fler uppgifter' }).click(); await vanta(p, 300);
  t = await text();
  const ft = await p.locator('main form').innerText();
  ok(ft.includes('Föreningens deklaration') && !ft.includes('Föreningsstämma\n') && !ft.includes('Budget och årsavgifter'), 'förslaget visar bara det som inte redan finns');
  await bild('aret-forslag');
  await p.getByRole('button', { name: 'Lägg in de valda' }).click(); await vanta(p, 1200);
  ok((await text()).includes('Föreningens deklaration') && (await text()).includes('Ingen är ansvarig'), 'förslagen läggs in utan ansvarig');
  await mer('Föreningens deklaration');
  await p.getByRole('button', { name: 'Ändra Föreningens deklaration' }).click(); await vanta(p, 300);
  await p.getByLabel('Vem som ser till att det blir gjort').selectOption({ label: 'Anna Ek' });
  await p.getByRole('button', { name: 'Spara uppgiften' }).click(); await vanta(p, 1100);
  ok(/Föreningens deklaration[\s\S]{0,120}Anna Ek är ansvarig/.test(await text()), 'uppgiften går att ändra');
  await mer('Hissbesiktning');
  await p.getByRole('button', { name: 'Ta bort Hissbesiktning' }).click(); await vanta(p, 11500);
  ok(!(await text()).includes('Hissbesiktning'), 'uppgiften går att ta bort');
  await som('Gunnar Berglund, revisor'); await meny('Årets uppgifter');
  ok(await p.locator('main').getByRole('button').filter({ hasText: /klart|Ändra|Ta bort|Lägg/ }).count() === 0 && await p.locator('main details.mer').count() === 0, 'revisorn kan bara läsa årets uppgifter');

  // ---- Föreningen: vem betalar och attestregler
  await som('Birgitta Holm, ordförande'); await meny('Föreningen');
  t = await text();
  ok(t.includes('Styrelsen betalar själv i banken') && t.includes('Attestregler') && /25\s000\skr/.test(t) && t.includes('Attesterar inte'), 'Föreningen visar vem som betalar och attestreglerna');
  await p.getByRole('button', { name: 'Ändra', exact: true }).click(); await vanta(p, 300);
  await p.getByLabel('Vem betalar fakturorna').selectOption({ label: 'Förvaltaren betalar' });
  await p.getByRole('button', { name: 'Spara', exact: true }).click(); await vanta(p, 1000);
  await flik('Fakturor'); await tab(/Attesterade/);
  t = await text();
  ok(t.includes('Attesterade') && t.includes('Förvaltaren betalar dem') && await p.getByRole('button', { name: 'Markera som betald' }).count() === 0, 'när förvaltaren betalar finns ingen betalknapp');
  await flik('Idag');
  ok(!(await text()).includes('ska betalas'), 'när förvaltaren betalar finns ingen betaluppgift på Idag');
  await bild('attest-forvaltare');

  // ---- Kom igång
  t = await text();
  ok(!t.includes('Kom igång'), 'Kom igång visas inte när allt är gjort');
  console.log('\n' + (n - fail) + ' av ' + n + ' kontroller gick igenom');
  console.log('FEL I KONSOLEN', JSON.stringify(fel)); console.log('ANROP UTÅT', JSON.stringify(nat));
  await b.close(); process.exit(fail ? 1 : 0);
})();
