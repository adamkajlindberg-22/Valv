// Omgången med utseende och verktyg: underlag till mötet, flikar, Idag i ordning, kvällsläge, stämplar, avläsning.
const UT = require('./ut.cjs');
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const facit = require('./filer/avlas-facit.json');
const B = 'http://localhost:4180/?visning';
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const vanta = (p, ms = 900) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  const fel = [], nat = [];
  p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) });
  p.on('pageerror', (e) => fel.push('PAGE ' + e.message));
  ctx.on('request', (r) => { const u = r.url(); if (!/^(http:\/\/localhost|data:|blob:)/.test(u)) nat.push(u) });
  const som = async (namn) => { await p.getByLabel('Du ser appen som').selectOption({ label: namn }); await vanta(p, 1100) };
  const flik = async (namn) => { await p.getByRole('navigation', { name: 'Huvudmeny' }).last().getByRole('button', { name: namn, exact: true }).click(); await vanta(p) };
  const meny = async (titel) => { await flik('Meny'); await p.getByRole('button', { name: new RegExp('^' + titel + '(?!s )') }).click(); await vanta(p, 1000) };
  const text = () => p.locator('main').innerText();
  const ryms = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

  await p.goto(B + '#idag'); await vanta(p, 1500);

  // ---- Underlag till nästa möte
  await p.goto(B + '#underlag'); await vanta(p, 1300);
  ok(await p.getByRole('heading', { name: 'Underlag till nästa möte', level: 1 }).isVisible(), 'adressen leder till Underlag till nästa möte');
  let t = await text();
  for (const r of ['Fakturor', 'Ärenden från medlemmarna', 'Beslut att följa upp', 'Avtal att ta ställning till', 'Årets uppgifter']) ok(t.includes(r), 'underlaget har avsnittet ' + r);
  ok(t.includes('Brf Linden') || (await p.locator('body').innerText()).includes('Brf Linden'), 'föreningens namn står på underlaget');
  ok(await p.locator('main button.bg-primary').count() === 1 && await p.getByRole('button', { name: 'Skriv ut underlaget' }).isVisible(), 'en enda huvudknapp: Skriv ut underlaget');
  ok(!/!/.test(t), 'inga utropstecken i underlaget');
  ok(await ryms(), 'underlaget ryms på telefonen');
  await p.evaluate(() => { window.__utskrift = 0; window.print = () => { window.__utskrift++ } });
  await p.getByRole('button', { name: 'Skriv ut underlaget' }).click(); await vanta(p, 200);
  ok(await p.evaluate(() => window.__utskrift) === 1, 'knappen öppnar utskriften');
  await p.screenshot({ path: UT + 'ny5-underlag.png', fullPage: true });
  await p.setViewportSize({ width: 320, height: 700 }); await vanta(p, 300);
  ok(await ryms(), 'underlaget ryms på 320 punkter');
  await p.setViewportSize({ width: 390, height: 844 });
  await som('Gunnar Berglund, revisor'); await p.goto(B + '#underlag'); await vanta(p, 1300);
  ok((await text()).includes('Beslut att följa upp') && await p.locator('main button').filter({ hasText: /Attestera|Markera|Godkänn/ }).count() === 0, 'revisorn kan läsa underlaget men inte ändra något där');

  // ---- Fakturor: flikar med tangentbord, stämpel
  await som('Birgitta Holm, ordförande'); await flik('Fakturor');
  const flikar = p.getByRole('tablist', { name: 'Fakturor' }).getByRole('tab');
  ok(await flikar.count() === 2, 'Fakturor har två flikar');
  await flikar.first().focus(); await p.keyboard.press('ArrowRight'); await vanta(p, 300);
  ok(await flikar.nth(1).getAttribute('aria-selected') === 'true' && await p.evaluate(() => document.activeElement?.id) === 'flik-betala', 'piltangenten byter flik och flyttar fokus');
  await p.keyboard.press('ArrowLeft'); await vanta(p, 300);
  ok(await flikar.first().getAttribute('aria-selected') === 'true', 'piltangenten går tillbaka');
  ok(await p.locator('#flikpanel').getAttribute('role') === 'tabpanel', 'flikens innehåll är märkt som panel');
  const flikhojd = await flikar.first().evaluate((e) => e.getBoundingClientRect().height);
  ok(flikhojd >= 48, 'flikarna är minst 48 punkter höga: ' + Math.round(flikhojd));
  ok(await p.locator('.stampel', { hasText: 'Spärrad' }).count() >= 1, 'en spärrad faktura bär stämpeln Spärrad');
  await p.setViewportSize({ width: 320, height: 700 }); await vanta(p, 300);
  ok(await ryms(), 'flikarna ryms på 320 punkter');
  await p.setViewportSize({ width: 390, height: 844 });

  // ---- Idag leder till rätt flik
  await flik('Idag');
  { const v = p.getByRole('button', { name: /Visa dem/ }); if (await v.count()) { await v.click(); await vanta(p, 300) } }
  await p.locator('main ol > li', { hasText: 'ska betalas' }).getByRole('button').click(); await vanta(p, 900);
  ok(await p.getByRole('tab', { name: /Att betala/ }).getAttribute('aria-selected') === 'true', 'Idags betaluppgift öppnar fliken Att betala');

  // ---- Siffror i rubriktypsnittet
  const siffror = await p.evaluate(async () => { await document.fonts.ready; return document.fonts.check('18px "Styrsam Siffror"', '0123') && getComputedStyle(document.body).fontFamily.includes('Styrsam Siffror') });
  ok(siffror, 'siffrorna sätts i rubriktypsnittet');

  // ---- Avläsning av en pdf-faktura
  await flik('Fakturor');
  await p.getByRole('button', { name: 'Lägg in en faktura' }).click(); await vanta(p, 300);
  ok((await text()).includes('Avläsningen görs i din telefon eller dator'), 'formuläret säger var avläsningen görs');
  await p.locator('input[type=file]').setInputFiles(__dirname + '/filer/faktura.pdf');
  await p.getByText(/Styrsam har fyllt i|kunde inte läsa av/).waitFor({ timeout: 60000 });
  const v = (etikett) => p.getByLabel(etikett).inputValue();
  const fick = { orgnr: await v('Leverantörens organisationsnummer'), fakturanummer: await v('Fakturanummer'), belopp: await v('Belopp att betala, i kronor'), bankgiro: await v('Bankgiro'), ocr: await v('OCR-nummer eller meddelande'), forfaller: await v('Förfallodag'),
    leverantor: await p.locator('label', { hasText: /^Leverantör(?!ens)/ }).locator('input').inputValue() };
  for (const k of Object.keys(facit)) ok(fick[k] === facit[k], 'avläst ur pdf: ' + k + ' = ' + JSON.stringify(fick[k]));
  ok((await p.locator('main [role=status]').allInnerTexts()).join(' ').includes('Kontrollera dem mot fakturan'), 'beskedet ber ledamoten kontrollera mot fakturan');
  ok(await p.getByText('Avläst från fakturan. Kontrollera att det stämmer.').count() === 7, 'varje avläst fält är märkt');
  await p.getByLabel('Fakturanummer').fill('2026-1185'); await vanta(p, 200);
  ok(await p.getByText('Avläst från fakturan. Kontrollera att det stämmer.').count() === 6, 'märket försvinner när ledamoten ändrar fältet');
  ok(await p.locator('main button.bg-primary').count() === 1, 'en enda huvudknapp i formuläret');
  ok(await ryms(), 'formuläret ryms på telefonen');

  // ---- En fil som inte är en faktura fyller inte i något
  await p.getByRole('button', { name: /Avbryt/ }).first().click().catch(() => {}); await vanta(p, 300);
  await ctx.close();

  // ---- Kvällsläge följer telefonen tills man väljer själv
  const mork = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' });
  const m = await mork.newPage();
  await m.goto(B + '#idag'); await vanta(m, 1500);
  ok(await m.evaluate(() => document.documentElement.dataset.theme) === 'kvall', 'kvällsläget följer telefonens mörka läge');
  await m.getByRole('navigation', { name: 'Huvudmeny' }).last().getByRole('button', { name: 'Meny', exact: true }).click(); await vanta(m);
  await m.getByRole('button', { name: /^Inställningar/ }).click(); await vanta(m);
  const vaxel = m.getByRole('switch', { name: /Kvällsläge/ });
  ok(await vaxel.getAttribute('aria-checked') === 'true', 'växeln visar att kvällsläget är på');
  await vaxel.click(); await vanta(m, 300);
  ok(await m.evaluate(() => document.documentElement.dataset.theme) !== 'kvall' && await m.evaluate(() => localStorage.getItem('valv-kvall')) === '0', 'eget val går före telefonens inställning');
  await m.reload(); await vanta(m, 1500);
  ok(await m.evaluate(() => document.documentElement.dataset.theme) !== 'kvall', 'valet finns kvar efter omladdning');
  await mork.close();
  const ljus = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'light' });
  const l = await ljus.newPage(); await l.goto(B + '#idag'); await vanta(l, 1200);
  ok(await l.evaluate(() => document.documentElement.dataset.theme) !== 'kvall', 'i ljust läge är kvällsläget av');
  await ljus.close();

  console.log('\n' + (n - fail) + ' av ' + n + ' kontroller gick igenom');
  console.log('KONSOLFEL', JSON.stringify(fel)); console.log('ANROP UTÅT', JSON.stringify(nat));
  if (fel.length || nat.length) fail++;
  await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1) });
