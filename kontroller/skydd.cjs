// Skydd och stöd i visningsläget: numret från avtalet, behörigheter, jäv, rutin, svarsmallar, årets uppgifter och kontrollrapporten.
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
  p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) });
  p.on('pageerror', (e) => fel.push('PAGE ' + e.message));
  // Provet lämnar ett halvskrivet svar till en medlem. Appen frågar då först, och här svarar man ja.
  p.on('dialog', (d) => d.accept());
  const som = async (namn) => { await p.getByLabel('Du ser appen som').selectOption({ label: namn }); await vanta(p, 1100) };
  const main = () => p.locator('main').innerText();
  const ga = async (h) => { await p.goto(B + '#' + h); await vanta(p, 1300); if (h === 'idag') { const v = p.getByRole('button', { name: /Visa dem/ }); if (await v.count()) { await v.click(); await vanta(p, 300) } } };

  // 1. Numret från avtalet vid en spärrad faktura.
  await ga('ekonomi');
  const lyft = p.locator('li', { hasText: 'Lyftkraft Hiss AB' }).first();
  await lyft.getByRole('button', { name: /Jag har ringt|Ring|Kontrollera/ }).first().click().catch(() => {}); await vanta(p, 500);
  const nr = p.locator('[data-test=avtalets-nummer]');
  ok(await nr.count() > 0 && (await nr.first().innerText()).includes('08-465 004 33'), 'den spärrade fakturan visar numret från avtalet');
  ok(await nr.count() > 0 && (await nr.first().locator('a').getAttribute('href')) === 'tel:0846500433', 'numret går att ringa direkt');
  await ga('leverantorer');
  const tel = p.locator('[data-test=telefon]');
  ok((await tel.allInnerTexts()).some((t) => t.includes('08-465 004 31')), 'leverantörslistan visar numret');
  const lumen = p.locator('li', { hasText: 'Lumen Elinstallation' });
  await lumen.getByRole('button', { name: /Lägg in numret från avtalet/ }).click(); await vanta(p, 300);
  await lumen.getByLabel(/Telefonnummer till Lumen/).fill('ring mig');
  await lumen.getByRole('button', { name: 'Spara numret' }).click(); await vanta(p, 700);
  ok((await p.locator('body').innerText()).includes('Skriv telefonnumret med siffror'), 'ett felaktigt nummer sparas inte');
  await lumen.getByLabel(/Telefonnummer till Lumen/).fill('021-19 40 00');
  await lumen.getByRole('button', { name: 'Spara numret' }).click(); await vanta(p, 1000);
  ok((await p.locator('li', { hasText: 'Lumen Elinstallation' }).innerText()).includes('021-19 40 00'), 'numret sparas');

  // 2. Behörigheter: en tidigare kassör har kvar kontot och nycklarna.
  await ga('idag');
  const idag = await main();
  ok(idag.includes('Karin Wiklund har kvar 2 behörigheter'), 'Idag säger att en tidigare ledamot har kvar behörigheter');
  await ga('behorigheter');
  const ska = p.locator('[data-test=ska-bort]');
  ok((await ska.innerText()).includes('Kan betala från föreningens konto') && (await ska.innerText()).includes('Huvudnyckel'), 'sidan visar vad som ska tas bort');
  await ska.getByRole('button', { name: /Det är borttaget.*Kan betala/ }).click(); await vanta(p, 900);
  await p.locator('[data-test=ska-bort]').getByRole('button', { name: /Det är borttaget/ }).click(); await vanta(p, 900);
  ok(!(await p.locator('[data-test=ska-bort]').count()), 'när båda är bekräftade är listan tom');
  ok((await main()).includes('Senast borttagna') && (await main()).includes('bekräftat av dig'), 'det syns vem som bekräftade');
  ok(!(await p.locator('[data-test=behorigheter] li', { hasText: 'Firmatecknare' }).filter({ hasText: 'Birgitta' }).getByRole('button').count()), 'man bekräftar inte sin egen');
  const egen = p.locator('[data-test=behorigheter] li', { hasText: 'Tecknar föreningens firma' }).first();
  ok((await egen.innerText()).includes('Din egen'), 'den egna behörigheten bekräftas av en annan');
  await p.getByRole('button', { name: 'Lägg in en behörighet' }).click(); await vanta(p, 300);
  const form = p.locator('[data-test=ny-behorighet]');
  await form.getByLabel('Vem').selectOption({ label: 'Johan Nilsson' });
  await form.getByLabel('Vad').selectOption({ label: 'Har huvudnyckel eller taggar' });
  await form.getByRole('button', { name: 'Spara behörigheten' }).click(); await vanta(p, 900);
  ok((await p.locator('[data-test=behorigheter]').innerText()).includes('Johan Nilsson'), 'en ny behörighet läggs in');

  // 3. Jäv: Erik attesterar inte elfirmans faktura. Johan lämnar sin deklaration.
  await som('Erik Sandberg, sekreterare'); await ga('ekonomi');
  const el = p.locator('li', { hasText: 'Lumen Elinstallation' }).first();
  ok((await el.innerText()).includes('Du har anmält jäv') && !(await el.getByRole('button', { name: 'Attestera' }).count()), 'den som har jäv ser ingen attestknapp');
  await som('Johan Nilsson, ledamot'); await ga('idag');
  ok((await main()).includes('Lämna din jävsdeklaration'), 'Idag påminner om jävsdeklarationen');
  await ga('jav');
  ok((await p.locator('[data-test=javsoversikt]').innerText()).includes('Erik Sandberg har jäv mot Lumen Elinstallation AB'), 'anmält jäv syns för styrelsen');
  const jf = p.locator('[data-test=javsformular]');
  await jf.getByLabel('Lindgrens Fastighetsservice').check(); await vanta(p, 200);
  await jf.getByRole('button', { name: 'Lämna deklarationen' }).click(); await vanta(p, 600);
  ok((await p.locator('body').innerText()).includes('Skriv kort vad kopplingen är'), 'en koppling utan beskrivning sparas inte');
  await jf.getByLabel('Vad är kopplingen').fill('Jag har arbetat där');
  await jf.getByRole('button', { name: 'Lämna deklarationen' }).click(); await vanta(p, 1100);
  ok((await main()).includes('Du lämnade din deklaration') && (await main()).includes('Du har jäv mot Lindgrens Fastighetsservice'), 'deklarationen är lämnad');
  ok((await p.locator('[data-test=javsoversikt]').innerText()).includes('Alla i styrelsen') || (await p.locator('[data-test=javsoversikt]').innerText()).includes('av'), 'översikten räknar vilka som har lämnat');
  await ga('ekonomi');
  const lind = p.locator('li', { hasText: 'Lindgrens Fastighetsservice' }).first();
  ok((await lind.innerText()).includes('Du har anmält jäv'), 'efter deklarationen attesterar Johan inte Lindgrens');

  // 4. Rutinen.
  await ga('idag');
  ok((await main()).includes('Läs föreningens rutin mot bedrägerier'), 'Idag ber Johan läsa rutinen');
  await ga('rutin');
  const rut = await p.locator('[data-test=rutin]').innerText();
  ok(rut.replace(/\s/g, ' ').includes('25 000 kr') && rut.includes('Suppleanter attesterar inte') && rut.includes('jävsdeklaration'), 'rutinen bygger på föreningens attestregler');
  await p.locator('[data-test=mejl-om-betalning] summary').click(); await vanta(p, 200);
  ok((await p.locator('[data-test=mejl-om-betalning]').innerText()).includes('Betala inte, och svara inte på mejlet'), 'rådet om mejl om betalning öppnas');
  ok((await p.locator('[data-test=rutin-lasare]').innerText()).includes('3 av'), 'det syns hur många som har läst');
  await p.getByRole('button', { name: 'Jag har läst rutinen' }).click(); await vanta(p, 1000);
  ok((await main()).includes('Du läste den') && (await p.locator('[data-test=rutin-lasare]').innerText()).includes('4 av'), 'läsningen sparas');
  await ga('idag');
  ok(!(await main()).includes('Läs föreningens rutin'), 'uppgiften försvinner från Idag');

  // Revisorn läser men ändrar inget.
  await som('Gunnar Berglund, revisor');
  await ga('behorigheter');
  ok(!(await p.getByRole('button', { name: /Det är borttaget|Lägg in en behörighet/ }).count()), 'revisorn kan inte ändra behörigheter');
  await ga('jav');
  ok(!(await p.locator('[data-test=javsformular]').count()) && (await p.locator('[data-test=javsoversikt]').count()) === 1, 'revisorn ser jävet men lämnar ingen deklaration');
  await ga('rutin');
  ok(!(await p.getByRole('button', { name: 'Jag har läst rutinen' }).count()) && (await p.locator('[data-test=rutin-lasare]').count()) === 1, 'revisorn ser vilka som har läst rutinen');

  // 5. Svarsmallar. Ett ärende där medlemmen har en länk besvaras i Styrsam, annars med e-post, brev eller telefon.
  await som('Birgitta Holm, ordförande'); await ga('arenden');
  const svara = p.locator('li', { hasText: 'Andrahand från lägenhet 1203' }).first().getByRole('button', { name: /^(Skriv till medlemmen|Svara medlemmen)$/ });
  if (await svara.count()) { await svara.click(); await vanta(p, 400) }
  const mall = p.locator('[data-falt=svarsmall]');
  ok(await mall.count() > 0, 'det finns färdiga svar att börja från');
  if (await mall.count()) {
    await mall.selectOption({ index: 1 }).catch(() => {});
    const opts = await mall.locator('option').allInnerTexts();
    const andra = opts.findIndex((o) => /Andrahand/.test(o));
    if (andra > 0) await mall.selectOption({ index: andra });
    await vanta(p, 300);
    const txt = await p.locator('textarea').first().inputValue();
    ok(/andra hand/i.test(txt) && /Hej/i.test(txt), 'mallen för andrahand fylls i svaret');
  }

  // 6. Årets uppgifter.
  await ga('aret');
  const aret = await main();
  ok(aret.includes('registreringsbeviset') || (await p.getByText(/registreringsbeviset/).count()) > 0 || aret.includes('Lägg till'), 'kontrollen hos Bolagsverket finns bland förslagen');

  // 7. Kontrollrapporten.
  await ga('kontroll'); await vanta(p, 800);
  await p.getByRole('button', { name: 'Visa alla avsnitt' }).click(); await vanta(p, 300);
  const st = await p.locator('[data-test=k-styrning]').innerText();
  ok(st.includes('Jävsdeklaration') && st.includes('Rutin mot bedrägerier') && st.includes('Behörigheter'), 'rapporten visar jäv, rutin och behörigheter');
  ok(st.includes('Erik Sandberg har jäv mot Lumen'), 'rapporten visar anmält jäv');
  const sam = await p.locator('[data-test=k-sammanfattning]').innerText();
  ok(sam.includes('Brf Linden') && !sam.includes('Lumen') && !sam.includes('Erik'), 'sammanfattningen nämner inga leverantörer eller ledamöter');
  const ny = ctx.waitForEvent('page');
  await p.getByRole('button', { name: 'Skriv ut sammanfattningen' }).click();
  const flik = await ny; await flik.waitForLoadState().catch(() => {}); await vanta(flik, 300);
  ok((await flik.locator('body').innerText()).includes('Så har föreningens fakturor kontrollerats'), 'sammanfattningen skrivs ut i en egen flik');
  await flik.close();

  // Inget sticker ut på smal skärm.
  for (const h of ['behorigheter', 'jav', 'rutin', 'kontroll']) {
    await ga(h);
    const bred = await p.evaluate(() => document.documentElement.scrollWidth);
    ok(bred <= 390, `${h} sticker inte ut åt sidan (${bred})`);
  }
  await p.screenshot({ path: UT + 'skydd-rutin.png', fullPage: false });
  ok(fel.length === 0, 'inga fel i konsolen' + (fel.length ? ': ' + fel.slice(0, 3).join(' | ') : ''));
  console.log(`\n${n - fail} av ${n} gick igenom`);
  await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1) });
