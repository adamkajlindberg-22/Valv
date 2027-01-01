// Bedrägeriskyddet i visningsläget: vad fakturan gäller, varningstecken, falsk faktura, bestridande, bekräftelse och spärr.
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
  const som = async (namn) => { await p.getByLabel('Du ser appen som').selectOption({ label: namn }); await vanta(p, 1100) };
  const flik = async (namn) => { await p.getByRole('button', { name: namn, exact: true }).click(); await vanta(p) };
  const main = () => p.locator('main').innerText();

  await p.goto(B + '#idag'); await vanta(p, 1500);
  ok(/Fakturorna från (Lyftkraft Hiss AB och Exempelregistret AB|Exempelregistret AB och Lyftkraft Hiss AB) är spärrade/.test(await main()) && (await main()).includes('De är spärrade av olika skäl'), 'Idag säger att fakturorna är spärrade av olika skäl');
  await flik('Fakturor');
  const bluff = p.locator('li', { hasText: 'Exempelregistret AB' });
  const bt = await bluff.innerText();
  ok(bt.includes('stoppats som misstänkt bedrägeri i en annan förening'), 'ett bankgiro som en annan förening stoppat spärrar fakturan');
  ok(bt.includes('Namnet låter som ett register') && /Bara 7 dagar att betala|Bara \d dagar att betala/.test(bt), 'varningstecknen syns: registernamn och kort betaltid');
  ok((await p.locator('li', { hasText: 'Lindgrens Fastighetsservice' }).first().innerText()).includes('Gäller avtalet med Lindgrens Fastighetsservice.'), 'fakturan säger vilket avtal den gäller');
  ok((await p.locator('li', { hasText: 'Lumen Elinstallation' }).innerText()).includes('Gäller beslutet i § 6'), 'fakturan säger vilket beslut den gäller');

  // Ordföranden tror att fakturan är falsk.
  { const n = bluff.getByRole('button', { name: /Något stämmer inte med fakturan/ }); if (await n.count()) await n.click(); } await bluff.getByRole('button', { name: /Jag tror att fakturan är falsk/ }).click(); await vanta(p, 300);
  await bluff.getByRole('button', { name: 'Avvisa som misstänkt bedrägeri' }).click(); await vanta(p, 300);
  ok((await bluff.innerText()).includes('Skriv varför ni tror att fakturan är falsk'), 'ett skäl krävs');
  await bluff.getByLabel('Varför tror ni att den är falsk?').fill('Ingen har beställt en registrering');
  await bluff.getByRole('button', { name: 'Avvisa som misstänkt bedrägeri' }).click(); await vanta(p, 1200);
  ok(await p.locator('[data-test=rad-vid-bedrageri]').isVisible(), 'rådet om vad styrelsen gör nu visas');
  const rad = await p.locator('[data-test=rad-vid-bedrageri]').innerText();
  ok(rad.includes('Betala inte fakturan.') && rad.includes('114 14') && rad.includes('ring er bank direkt'), 'rådet säger betala inte, ring banken och anmäl till polisen');
  ok(!(await p.locator('li', { hasText: 'Exempelregistret AB' }).count()), 'fakturan är borta ur listan att attestera');
  const ny = ctx.waitForEvent('page');
  await p.getByRole('button', { name: 'Skriv ut bestridandet' }).click();
  const brev = await ny; await brev.waitForLoadState().catch(() => {}); await vanta(brev, 400);
  const bt2 = await brev.locator('body').innerText();
  ok(bt2.includes('Bestridande av faktura') && bt2.includes('NFR-20931') && bt2.includes('Brf Linden bestrider fakturan i sin helhet'), 'bestridandet skrivs ut med fakturan och föreningen');
  await brev.close();

  // Leverantörer: rapporten och spärren.
  await p.goto(B + '#leverantorer'); await vanta(p, 1200);
  ok((await p.locator('[data-test=misstankta]').innerText()).includes('Du larmade'), 'den som larmade kan inte bekräfta själv');
  ok((await p.locator('[data-test=sparrade]').innerText()).includes('Exempelregistret AB'), 'leverantören står som spärrad');

  // Ledamoten ser misstanken på Idag och bekräftar den, och kan häva spärren.
  await som('Johan Nilsson, ledamot');
  await p.goto(B + '#idag'); await vanta(p, 1200);
  ok((await main()).includes('Bekräfta misstanken om fakturan från Exempelregistret AB'), 'en annan ordinarie ledamot ser misstanken på Idag');
  await p.goto(B + '#leverantorer'); await vanta(p, 1200);
  await p.getByRole('button', { name: /Bekräfta misstanken/ }).click(); await vanta(p, 1000);
  ok((await p.locator('[data-test=misstankta]').innerText()).includes('Bekräftad av'), 'misstanken är bekräftad');
  // Suppleanten kan inte bekräfta eller häva.
  await som('Per Åström, suppleant'); await p.goto(B + '#leverantorer'); await vanta(p, 1200);
  ok(!(await p.getByRole('button', { name: /Häv spärren/ }).count()), 'suppleanten kan inte häva spärren');
  await som('Johan Nilsson, ledamot'); await p.goto(B + '#leverantorer'); await vanta(p, 1200);
  await p.getByRole('button', { name: /Häv spärren/ }).click(); await vanta(p, 1000);
  ok(!(await p.locator('[data-test=sparrade]').count()), 'en annan ordinarie ledamot hävde spärren');

  // Kassören lägger in en faktura och måste säga vad den gäller.
  await som('Anna Ek, kassör'); await flik('Fakturor');
  await p.getByRole('button', { name: 'Lägg in en faktura' }).click(); await vanta(p, 300);
  await p.locator('input[type=file]').setInputFiles({ name: 'f.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
  await vanta(p, 1500);
  await p.locator('label', { hasText: /^Leverantör(?!ens)/ }).locator('input').fill('Takfirman Norr AB');
  await p.getByLabel('Fakturanummer').fill('T-100');
  await p.getByLabel('Belopp att betala, i kronor').fill('14000');
  await p.getByLabel('Bankgiro').fill('5050-1234');
  await p.getByLabel('Förfallodag').fill(new Date(Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) + 'T12:00:00Z') + 25 * 864e5).toISOString().slice(0, 10));
  await p.getByRole('button', { name: 'Spara fakturan' }).click(); await vanta(p, 500);
  ok((await main()).includes('Svara på vad fakturan gäller.'), 'fakturan sparas inte utan svar på vad den gäller');
  await p.getByLabel('Vet inte').check(); await vanta(p, 200);
  await p.getByRole('button', { name: 'Spara fakturan' }).click(); await vanta(p, 1500);
  ok((await main()).includes('Bankgirot är nytt för Styrsam') || (await p.locator('[role=status], [aria-live]').allInnerTexts()).join(' ').length > 0, 'fakturan sparades');
  // Takfirman är ny, så den spärras för bankgirot. Svara på vad den gäller räcker inte för att släppa den.
  const tak = p.locator('li', { hasText: 'Takfirman Norr AB' });
  ok((await tak.innerText()).includes('Första fakturan från leverantören'), 'en ny leverantör spärras först för bankgirot');

  // Ledamoten lägger in en faktura enligt beslut, och två fakturor strax under gränsen kräver två attester.
  await som('Erik Sandberg, sekreterare'); await flik('Fakturor');
  for (const [nr, belopp] of [['NE-1', '15000'], ['NE-2', '14000']]) {
    await p.getByRole('button', { name: 'Lägg in en faktura' }).click(); await vanta(p, 300);
    await p.locator('input[type=file]').setInputFiles({ name: 'f.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
    await vanta(p, 1200);
    await p.locator('label', { hasText: /^Leverantör(?!ens)/ }).locator('input').fill('Norrström Energi');
    await p.getByLabel('Fakturanummer').fill(nr);
    await p.getByLabel('Belopp att betala, i kronor').fill(belopp);
    await p.getByLabel('Bankgiro').fill('820-4471');
    await p.getByLabel('Förfallodag').fill(new Date(Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) + 'T12:00:00Z') + 20 * 864e5).toISOString().slice(0, 10));
    await p.getByLabel('Ett beslut i styrelsen').check(); await vanta(p, 200);
    await p.getByLabel('Vilket beslut?').selectOption({ index: 1 });
    await p.getByRole('button', { name: 'Spara fakturan' }).click(); await vanta(p, 1500);
  }
  const ne = p.locator('li', { hasText: 'NE-1' });
  ok((await ne.innerText()).includes('mer än attestgränsen'), 'uppdelade fakturor varnas');
  await som('Johan Nilsson, ledamot'); await flik('Fakturor');
  await p.locator('li', { hasText: 'NE-1' }).getByRole('button', { name: 'Attestera' }).click(); await vanta(p, 11000);
  ok((await p.locator('li', { hasText: 'NE-1' }).innerText()).includes('Väntar på en attest till'), 'en uppdelad faktura kräver två attester');

  ok(fel.length === 0, 'inga fel i konsolen' + (fel.length ? ': ' + fel.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(`\n${n - fail}/${n} gick igenom`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1) });
