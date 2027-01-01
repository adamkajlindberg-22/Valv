// Kontrollrapporten, brevhuvudet på utskrifter, den grupperade menyn, inloggningen och knapparna på Idag.
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const B = 'http://localhost:4180/';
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
  const roller = async () => p.getByLabel('Du ser appen som').locator('option').allInnerTexts();
  const flik = async (namn) => { await p.getByRole('navigation', { name: 'Huvudmeny' }).filter({ visible: true }).first().getByRole('button', { name: namn, exact: true }).click(); await vanta(p) };
  const rapport = async () => { await flik('Meny'); await p.getByRole('button', { name: /^Kontrollrapport/ }).click(); await vanta(p, 1300); { const alla = p.getByRole('button', { name: 'Visa alla avsnitt' }); if (await alla.count()) { await alla.first().click(); await p.waitForTimeout(300); } } };
  const main = () => p.locator('main').innerText();

  await p.goto(B + '?visning#idag'); await vanta(p, 1600);
  { const v = p.getByRole('button', { name: /Visa dem/ }); if (await v.count()) { await v.click(); await vanta(p, 300) } }

  // Idag: knapparna säger vad man gör
  ok(await p.getByRole('button', { name: 'Se varför de är spärrade' }).count() === 1, 'Idag: knappen på den spärrade fakturan säger vad man får se');
  ok(await p.getByRole('button', { name: 'Granska och attestera' }).count() === 1, 'Idag: knappen på attesten säger vad man gör');
  ok(await p.getByRole('button', { name: 'Se vad som ska betalas' }).count() === 1, 'Idag: knappen på betalningen säger vad man får se');
  ok(await p.getByRole('button', { name: 'Gå till fakturorna' }).count() === 0, 'Idag: ingen knapp heter Gå till fakturorna längre');
  ok(((await main()).match(/Styrsam flyttar aldrig pengar/g) || []).length <= 1, 'Idag: löftet om pengarna upprepas inte bland de tre första');
  await p.getByRole('button', { name: 'Se vad som ska betalas' }).click(); await vanta(p);
  ok(await p.getByRole('tab', { name: /Att betala/ }).getAttribute('aria-selected') === 'true', 'Idag: Se vad som ska betalas öppnar fliken Att betala');

  // Menyn i två grupper
  await flik('Meny');
  ok(await p.getByRole('heading', { name: 'Möten och beslut' }).isVisible() && await p.getByRole('heading', { name: 'Ekonomi', exact: true }).isVisible() && await p.getByRole('heading', { name: 'Huset och pappren' }).isVisible() && await p.getByRole('heading', { name: 'Kontroll', exact: true }).isVisible() && await p.getByRole('heading', { name: 'Föreningen och du' }).isVisible(), 'Meny: fem grupper med rubrik');
  ok((await p.locator('main ul.ark').evaluateAll((l) => l.map((u) => u.children.length))).join() === '5,4,6,7,9', 'Meny: fem, fyra, sex, sju och nio rader i grupperna');
  const laga = await p.locator('main ul.ark button').evaluateAll((l) => l.filter((e) => e.getBoundingClientRect().height < 48).length);
  ok(laga === 0, 'Meny: varje rad är minst 48 punkter hög');
  for (const t of ['Dokument och avtal', 'Beslut att följa upp', 'Styrelsemöten', 'Underhållsplan', 'Årets uppgifter', 'Leverantörer', 'Styrelsen', 'Föreningen']) {
    await flik('Meny'); await p.getByRole('button', { name: new RegExp('^' + t + '(?!s )') }).click(); await vanta(p, 700);
    ok(await p.getByRole('heading', { level: 1 }).innerText() !== 'Meny', `Meny: raden ${t} öppnar sin sida`);
  }

  // Kontrollrapporten
  await rapport();
  ok(await p.getByRole('heading', { level: 1, name: 'Kontrollrapport' }).isVisible(), 'Rapport: sidan öppnas från menyn');
  let t = await main();
  ok(/Fakturor som kom in .* till .*\./.test(await p.locator('[data-test="period"]').innerText()), 'Rapport: perioden står utskriven');
  ok(await p.locator('[data-test="utslag"]').innerText() === 'Inga avvikelser mot attestreglerna', 'Rapport: inga avvikelser i den påhittade föreningen');
  ok(/Alla 8 attesterade fakturor har så många attester som reglerna kräver, och ingen har attesterat en faktura som den själv lade in\./.test(t), 'Rapport: utslaget säger hur många fakturor det gäller');
  const rad = async (namn) => (await p.locator('ul.ark > li', { hasText: namn }).first().innerText()).replace(/\s+/g, ' ');
  ok(/^Kom in 13 fakturor, 242 250 kr$/.test(await rad('Kom in')), 'Rapport: 13 fakturor kom in, 242 250 kr');
  ok(/^Attesterade 8 fakturor, 146 730 kr$/.test(await rad('Attesterade')), 'Rapport: 8 attesterade, 146 730 kr');
  ok(/^Väntar på attest 3 fakturor, 81 220 kr$/.test(await rad('Väntar på attest')), 'Rapport: 3 väntar på attest');
  ok(/^Spärrade i dag 2 fakturor, 14 300 kr$/.test(await rad('Spärrade i dag')), 'Rapport: 2 spärrade i dag');
  ok(/En faktura över 25\s000\skr kräver två ledamöter/.test(t), 'Rapport: attestgränsen står med');
  ok(/2 attesterade fakturor krävde två ledamöter, sammanlagt 47 800 kr: 1 över gränsen och 1 efter ett nytt eller ändrat bankgiro\./.test((await p.locator('[data-test="tva"]').innerText()).replace(/\s+/g, ' ')), 'Rapport: två fakturor krävde två ledamöter');
  ok(/LH-5377[\s\S]*Leila Haddad bekräftade bankgirot[\s\S]*talade med Karin Sjöberg/.test(t), 'Rapport: det bekräftade bankgirot visar vem som ringde och vad som sades');
  ok(/LH-5521[\s\S]*Spärrad\. Ingen har bekräftat bankgirot än\./.test(t), 'Rapport: den spärrade fakturan står som spärrad');
  ok(/Birgitta Holm\s*5 attester[\s\S]*Johan Nilsson\s*4 attester[\s\S]*Leila Haddad\s*2 attester/.test(t), 'Rapport: vem som har attesterat, flest först');
  ok(/^Markerade som betalda 7 fakturor, 134 250 kr$/.test(await rad('Markerade som betalda')), 'Rapport: 7 markerade som betalda');
  ok(/Styrsam ser inte föreningens bankkonto/.test(t) && (/har gått förbi attesten/.test(t) || /gäller bara de utdrag som styrelsen har läst in/.test(t)), 'Rapport: säger vad den inte visar');
  ok(/Framtagen ur Styrsam .* av Birgitta Holm\./.test(t), 'Rapport: vem som tog fram den och när');
  ok(await p.getByRole('button', { name: 'Skriv ut rapporten' }).count() === 1 && await p.locator('main button.bg-ink, main a.bg-ink').count() <= 1, 'Rapport: en huvudknapp');
  ok(!/!/.test(t) && !/dashboard|workflow|synka|notifikation/i.test(t), 'Rapport: inga utropstecken och inga förbjudna ord');
  ok(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'Rapport: inget sticker ut i sidled på telefonen');

  const ARET = Number(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }).slice(0, 4));
  // Perioden går att byta
  await p.locator('main select').selectOption({ label: `${ARET}, hittills` }); await vanta(p, 400);
  ok(new RegExp(`1\\s+januari ${ARET} till`).test(await p.locator('[data-test="period"]').innerText()), 'Rapport: perioden byts till året hittills');
  // Exempelfakturorna kom in det senaste året. Tidigt på året ligger därför bara en del av dem i årets rapport.
  const iAr = Number((await rad('Kom in')).match(/^Kom in (\d+) /)?.[1] ?? -1), dagPaAret = Math.floor((Date.now() - new Date(ARET, 0, 1)) / 864e5);
  ok(dagPaAret > 330 ? iAr === 13 : iAr >= 0 && iAr <= 13, `Rapport: året hittills har de fakturor som kom in i år, ${iAr} stycken`);

  // Adressen fungerar efter en omladdning
  ok(/#kontroll$/.test(p.url()), 'Rapport: sidan har en egen adress');

  // Utskriften: brevhuvud, inga menyer och inget val av period
  await p.emulateMedia({ media: 'print' }); await vanta(p, 300);
  ok(await p.locator('.brevhuvud').isVisible() && /Brf Linden, \d+ \w+ \d{4}/.test(await p.locator('.brevhuvud').innerText()), 'Utskrift: brevhuvud med Styrsam, föreningen och dagen');
  ok(!(await p.getByRole('navigation', { name: 'Huvudmeny' }).first().isVisible()) && !(await p.locator('main select').isVisible()) && !(await p.getByRole('button', { name: 'Skriv ut rapporten' }).isVisible()), 'Utskrift: meny, periodval och knapp syns inte');
  ok(await p.locator('[data-test="period"]').isVisible(), 'Utskrift: perioden står kvar som text');
  await p.emulateMedia({ media: 'screen' }); await vanta(p, 200);
  ok(!(await p.locator('.brevhuvud').isVisible()), 'Skärm: brevhuvudet syns bara på papper');
  await flik('Meny'); await p.getByRole('button', { name: /^Styrelsemöten/ }).click(); await vanta(p, 900); await p.getByRole('button', { name: /^Se underlaget/ }).click(); await vanta(p, 900);
  await p.emulateMedia({ media: 'print' }); await vanta(p, 200);
  ok(await p.locator('.brevhuvud').isVisible(), 'Utskrift: underlaget till mötet har samma brevhuvud');
  await p.emulateMedia({ media: 'screen' });

  // En ny attest syns i rapporten: Johan attesterar fakturan på 46 250 kr som Birgitta redan har attesterat.
  const val = await roller();
  await som(val.find((v) => /^Johan Nilsson/.test(v))); await flik('Fakturor');
  await p.locator('li', { hasText: 'Lumen Elinstallation' }).getByRole('button', { name: 'Attestera' }).click(); await vanta(p, 11500);
  await rapport(); t = await main();
  ok(/Alla 9 attesterade fakturor/.test(t), 'Rapport: en ny attest räknas med direkt');
  ok(/3 attesterade fakturor krävde två ledamöter, sammanlagt 94 050 kr: 2 över gränsen och 1 efter/.test((await p.locator('[data-test="tva"]').innerText()).replace(/\s+/g, ' ')), 'Rapport: fakturan över gränsen räknas bland dem som krävde två');
  ok(/Johan Nilsson\s*5 attester/.test(t) && /Framtagen ur Styrsam .* av Johan Nilsson\./.test(t), 'Rapport: Johans attest och namn står med');

  // Revisorn och suppleanten får läsa rapporten
  for (const r of [/^Gunnar Berglund/, /^Per Åström/]) {
    await som(val.find((v) => r.test(v))); await rapport();
    ok(await p.locator('[data-test="utslag"]').innerText() === 'Inga avvikelser mot attestreglerna', `Rapport: ${r.source.slice(1)} kan läsa rapporten`);
  }

  // Smal telefon
  await p.setViewportSize({ width: 320, height: 640 }); await vanta(p, 400);
  ok(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'Rapport: inget sticker ut på en smal telefon');
  await flik('Meny');
  ok(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'Meny: inget sticker ut på en smal telefon');

  // Inbjudan: rubriken delar inga ord
  await p.setViewportSize({ width: 390, height: 844 });
  await som(val.find((v) => /ny ledamot/i.test(v)));
  const h1 = p.getByRole('heading', { level: 1 });
  ok(await h1.evaluate((e) => getComputedStyle(e).hyphenateLimitChars !== undefined ? /12/.test(getComputedStyle(e).hyphenateLimitChars) : true), 'Rubriker: ord under tolv bokstäver avstavas inte');
  ok(fel.length === 0, 'inga fel i konsolen ' + fel.join(' | ').slice(0, 300));
  ok(nat.length === 0, 'inga anrop lämnar webbläsaren ' + nat.join(' | ').slice(0, 200));
  await ctx.close();

  // Inloggningen på dator: ett ark mitt på sidan
  const c2 = await b.newContext({ viewport: { width: 1280, height: 900 } }); const q = await c2.newPage();
  await q.goto(B + '#logga-in'); await vanta(q, 1200);
  const ruta = await q.locator('main > div > div').first().boundingBox();
  ok(ruta && Math.abs(ruta.x - (1280 - ruta.x - ruta.width)) <= 2, 'Inloggning: arket står mitt på sidan på en dator');
  ok(await q.getByRole('heading', { level: 1, name: 'Logga in' }).isVisible() && await q.getByRole('button', { name: 'Skicka kod' }).isVisible() && await q.getByLabel('E-postadress').isVisible(), 'Inloggning: rubrik, fält och knapp finns kvar');
  ok(await q.getByRole('link', { name: 'Prova utan konto' }).isVisible(), 'Inloggning: länken Prova utan konto finns kvar');
  await c2.close();
  await b.close();
  console.log(`\n${n - fail} av ${n} gick igenom`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1) });
