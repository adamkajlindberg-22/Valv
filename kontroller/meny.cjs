// Menyn efter roll, områdesraden överst på sidorna, avsnitten som fälls ut, det lägre bandet på Idag och fakturakortet.
// Körs i visningsläget som alla sex rollerna, på telefon och dator.
const { chromium } = require('playwright');
const B = 'http://localhost:4180/?visning';
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const vanta = (p, ms = 900) => p.waitForTimeout(ms);
const ROLLER = [['Birgitta Holm, ordförande', 27], ['Erik Sandberg, sekreterare', 16], ['Anna Ek, kassör', 24], ['Johan Nilsson, ledamot', 19], ['Per Åström, suppleant', 14], ['Gunnar Berglund, revisor', 18]];
const ALLA = 31;
(async () => {
  const b = await chromium.launch();
  for (const [bredd, hojd] of [[390, 844], [1280, 900]]) {
    const ctx = await b.newContext({ viewport: { width: bredd, height: hojd }, locale: 'sv-SE', timezoneId: 'Europe/Stockholm' });
    const p = await ctx.newPage();
    const fel = [];
    p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) });
    p.on('pageerror', (e) => fel.push('PAGE ' + e.message));
    const t = (s) => `${s} (${bredd})`;
    const som = async (namn) => { await p.getByLabel('Du ser appen som').selectOption({ label: namn }); await vanta(p, 1100) };
    const sida = async (s) => { await p.goto(B + '#' + s); await vanta(p, 1400); };
    const main = async () => (await p.locator('main').innerText()).replace(/\u00a0|\u202f/g, ' ');
    const rader = () => p.locator('main ul.ark > li').count();
    const sma = () => p.evaluate(() => [...document.querySelectorAll('main button, main a, main select, main summary')]
      .filter((e) => e.offsetParent !== null).map((e) => ({ t: (e.innerText || e.tagName).trim().slice(0, 30), h: Math.round(e.getBoundingClientRect().height) })).filter((x) => x.h < 44));
    const bredare = () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);

    await p.goto(B + '#idag'); await vanta(p, 1500);

    // Menyn: varje roll ser först sitt urval, och knappen längst ned visar resten.
    for (const [namn, antal] of ROLLER) {
      await som(namn); await sida('meny');
      const fick = await rader();
      ok(fick === antal, t(`${namn.split(',')[1].trim()}: menyn har ${antal} rader (fick ${fick})`));
      const knapp = p.locator('[data-test=meny-hela] button');
      ok((await knapp.innerText()).replace(/\s+/g, ' ') === `Visa hela menyn, ${ALLA - antal} rader till`, t(`${namn.split(',')[1].trim()}: knappen säger hur många rader som är dolda`));
    }
    await som('Gunnar Berglund, revisor'); await sida('meny');
    let m = await main();
    ok(/Det du som revisor brukar behöva/.test(m), t('Meny: ingressen säger vems urval det är'));
    ok(!/Styrelsemöten/.test(m) && !/Ny i styrelsen/.test(m) && /Kontrollrapport/.test(m) && /Revisorns frågor/.test(m), t('Revisorn: ser kontrollen men inte styrelsemöten eller Ny i styrelsen'));
    ok(/Sök i Styrsam/.test(m), t('Meny: sökningen står kvar överst'));
    ok((await sma()).length === 0 && !(await bredare()), t('Meny: tryckytorna är minst 44 och sidan sticker inte ut'));
    await p.locator('[data-test=meny-hela] button').click(); await vanta(p, 400);
    ok(await rader() === ALLA, t(`Visa hela menyn: alla ${ALLA} rader syns`));
    ok(/Styrelsemöten/.test(await main()) && /Det som inte behövs varje dag/.test(await main()), t('Visa hela menyn: också styrelsemöten syns, och ingressen ändras'));
    await p.reload(); await vanta(p, 1500); await som('Gunnar Berglund, revisor'); await sida('meny');
    ok(await rader() === ALLA, t('Valet att se hela menyn sparas på enheten'));
    await p.getByRole('button', { name: 'Visa bara det jag brukar behöva' }).click(); await vanta(p, 400);
    ok(await rader() === 18, t('Visa bara det jag brukar behöva: tillbaka till urvalet'));
    // En sida som inte står i urvalet går ändå att nå.
    await sida('moten');
    ok(/Styrelsemöten/.test(await p.locator('main h1').innerText()), t('Revisorn: en sida utanför urvalet går att öppna med sin adress'));

    // Områdesraden.
    await som('Birgitta Holm, ordförande');
    for (const [s, omrade] of [['kontroll', 'Kontroll'], ['moten', 'Möten och beslut'], ['budget', 'Ekonomi'], ['dokument', 'Huset och pappren'], ['styrelsen', 'Föreningen och du']]) {
      await sida(s);
      const o = p.locator('main [data-test=omrade]');
      // Skylten hjälper på platta. På telefon skulle den täcka bilden av rummet, och på dator säger sidomenyn var man är.
      const fonster = p.viewportSize(), syns = {};
      for (const w of [390, 820, 1280]) { await p.setViewportSize({ width: w, height: fonster.height }); syns[w] = await o.isVisible(); }
      await p.setViewportSize(fonster);
      ok(await o.count() === 1 && (await o.textContent()).trim() === omrade && !syns[390] && syns[820] && !syns[1280], t(`${s}: skylten ${omrade} syns på platta och täcker inte bilden på telefonen`));
    }
    await sida('meny'); ok(await p.locator('main [data-test=omrade]').count() === 0, t('Meny: ingen områdesrad'));
    await sida('ekonomi'); ok(await p.locator('main [data-test=omrade]').count() === 0, t('Fakturor: ingen områdesrad'));

    // Stämman har Tillbaka, och klockslag skrivs med punkt.
    await sida('stamma');
    m = await main();
    ok(/klockan 18\.30/.test(m) && !/18:30/.test(m), t('Stämman: klockslaget skrivs 18.30'));
    await p.locator('main').getByRole('button', { name: 'Tillbaka' }).click(); await vanta(p, 700);
    ok(/#meny$/.test(p.url()), t('Stämman: Tillbaka leder till menyn'));
    await sida('moten');
    ok(/klockan 18\.30/.test(await main()), t('Styrelsemöten: klockslaget skrivs 18.30'));

    // Så fungerar det står i ingressen och öppnar förklaringen.
    const lank = p.locator('main [data-test=sa-fungerar-det]');
    ok(await lank.getAttribute('aria-expanded') === 'false', t('Så fungerar det: stängd från början'));
    const fore = (await main()).length;
    await lank.click(); await vanta(p, 300);
    ok(await lank.getAttribute('aria-expanded') === 'true' && (await main()).length > fore + 100, t('Så fungerar det: öppnar förklaringen'));
    ok((await lank.boundingBox()).height >= 44, t('Så fungerar det: tryckytan är minst 44 hög'));

    // Kontrollrapporten: avsnitten är stängda utom det första.
    await sida('kontroll'); await vanta(p, 800);
    const rubriker = p.locator('main .avsnitt h2 button');
    const antal = await rubriker.count();
    const oppna = await p.locator('main .avsnitt h2 button[aria-expanded=true]').count();
    ok(antal >= 10 && oppna === 1, t(`Kontrollrapport: ${antal} avsnitt och bara det första är öppet (${oppna})`));
    ok(await p.locator('#k-fakturor-innehall').isVisible() && !(await p.locator('#k-inte-innehall').isVisible()), t('Kontrollrapport: Fakturor syns, Det rapporten inte visar är stängt'));
    const hojdStangd = await p.evaluate(() => document.documentElement.scrollHeight);
    await p.locator('#k-inte button').click(); await vanta(p, 300);
    ok(await p.locator('#k-inte-innehall').isVisible(), t('Kontrollrapport: ett avsnitt öppnas när man trycker på rubriken'));
    await p.locator('#k-inte button').click(); await vanta(p, 300);
    await p.getByRole('button', { name: 'Visa alla avsnitt' }).click(); await vanta(p, 400);
    ok(await p.locator('main .avsnitt h2 button[aria-expanded=true]').count() === antal, t('Visa alla avsnitt: alla öppnas'));
    ok(await p.evaluate(() => document.documentElement.scrollHeight) > hojdStangd * 1.5, t('Kontrollrapport: stängd är sidan mycket kortare än öppen'));
    await p.getByRole('button', { name: 'Stäng alla avsnitt' }).click(); await vanta(p, 400);
    ok(await p.locator('main .avsnitt h2 button[aria-expanded=true]').count() === 0, t('Stäng alla avsnitt: alla stängs'));
    await p.emulateMedia({ media: 'print' }); await vanta(p, 300);
    ok(await p.locator('#k-inte-innehall').isVisible() && await p.locator('#k-vem-innehall').isVisible(), t('Kontrollrapport: i utskriften står stängda avsnitt öppna'));
    await p.emulateMedia({ media: 'screen' });
    ok((await sma()).length === 0 && !(await bredare()), t('Kontrollrapport: tryckytorna är minst 44 och sidan sticker inte ut'));

    // Underlaget till förvaltningsberättelsen har samma avsnitt, med antal rader.
    await sida('forvaltning'); await vanta(p, 900);
    const fa = await p.locator('main .avsnitt h2 button').count();
    ok(fa >= 4 && await p.locator('main .avsnitt h2 button[aria-expanded=true]').count() === 0, t(`Förvaltningsberättelsen: ${fa} avsnitt, alla stängda`));
    await p.locator('main .avsnitt h2 button').first().click(); await vanta(p, 300);
    ok(await p.locator('main .avsnitt h2 button[aria-expanded=true]').count() === 1, t('Förvaltningsberättelsen: ett avsnitt öppnas'));

    // Idag: lägre band, och rött bara som ram och siffra.
    await sida('idag');
    const band = await p.locator('main header.kvallsband').boundingBox();
    // Bandet får ta plats på en stor skärm, men det första som ska göras måste synas utan att man rullar.
    ok(band.height < (bredd < 700 ? 215 : hojd * 0.36), t(`Idag: bandet tar högst en dryg tredjedel av skärmen (${Math.round(band.height)} av ${hojd})`));
    await p.evaluate(() => scrollTo(0, 0));
    const forsta = await p.locator('main .knapp').first().boundingBox();
    if (bredd >= 700) ok(forsta && forsta.y + forsta.height <= hojd, t(`Idag: första uppgiftens knapp syns utan att rulla (${Math.round(forsta?.y ?? -1)} av ${hojd})`));
    ok(/^\d+ saker väntar, \d+\spå\sdig$/.test((await p.locator('[data-test=idag-antal]').innerText()).trim()), t('Idag: bandet säger hur många saker som väntar och hur många som är ens egna'));
    const farger = await p.evaluate(() => { const li = document.querySelector('main ol > li'); const s = (e) => getComputedStyle(e).color; return { titel: s(li.querySelector('p.font-bold')), siffra: s(li.querySelector('span[aria-hidden]')), text: s(document.querySelector('main ol > li p.text-muted')) } });
    ok(farger.titel !== farger.siffra, t('Idag: varningens rubrik är inte röd, bara siffran'));
    ok(await p.locator('main ol > li').count() === 3, t('Idag: tre saker visas först'));
    ok(((await p.locator('main ol > li').first().locator('.sr-only').textContent()) || '').trim() === 'Varning:', t('Idag: varningen sägs också för skärmläsare'));

    // Fakturor: belopp och förfallodag först, Attestera är huvudknappen, och klockslag skrivs med punkt.
    await som('Johan Nilsson, ledamot'); await sida('ekonomi');
    const kort = p.locator('main ul.ark > li').filter({ has: p.getByRole('button', { name: /^Attestera/ }) }).first();
    const ktext = (await kort.innerText()).replace(/\u00a0|\u202f/g, ' ');
    ok(ktext.indexOf(' kr') > 0 && ktext.indexOf(' kr') < ktext.indexOf('Förfaller') && ktext.indexOf('Förfaller') < ktext.indexOf('Faktura '), t('Fakturor: leverantör och belopp först, sedan förfallodag, sedan nummer och bankgiro'));
    ok(await kort.getByRole('button', { name: /^Attestera/ }).evaluate((e) => e.classList.contains('knapp-primar')), t('Fakturor: Attestera är huvudknappen'));
    const kb = await kort.getByRole('button', { name: /^Attestera/ }).boundingBox(), kk = await kort.boundingBox();
    if (bredd < 700) ok(kb.width > kk.width * 0.8, t('Fakturor: Attestera går över hela kortet på telefon'));
    ok(!(await bredare()), t('Fakturor: sidan sticker inte ut åt sidan'));
    if (bredd < 700) ok(await p.getByRole('navigation', { name: 'Huvudmeny' }).last().locator('button svg').count() === 4, t('Huvudmenyn längst ned har fyra ikoner'));

    ok(fel.length === 0, t('inga fel i konsolen' + (fel.length ? ' ' + JSON.stringify(fel.slice(0, 3)) : '')));
    await ctx.close();
  }
  // På en låg datorskärm får inte hela sidomenyn plats. Den valda sidan ska ändå synas, och det man fäller ut.
  {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 680 }, reducedMotion: 'reduce' })).newPage(); await p.goto(B + '#idag'); await p.waitForSelector('.rals'); await vanta(p);
    const missar = [];
    for (const [s, namn] of [['ansokningar', 'Ansökningar'], ['platser', 'Platser och kö'], ['behorigheter', 'Behörigheter'], ['installningar', 'Inställningar'], ['abonnemang', 'Föreningen'], ['underlag', 'Styrelsemöten'], ['lan', 'Föreningens lån'], ['budget', 'Budget och årsavgift'], ['offerter', 'Jämför offerter'], ['idag', 'Idag']]) {
      await p.evaluate((x) => { location.hash = x }, s); await vanta(p, 400);
      const v = await p.evaluate(() => { const m = document.querySelector('.rals'), e = m.querySelector('[aria-current]'), a = m.getBoundingClientRect(), r = e?.getBoundingClientRect(); return r && r.top >= a.top && r.bottom <= a.bottom && scrollY === 0 ? e.textContent.trim() : 'syns inte' });
      if (v !== namn) missar.push(`${s}: ${v}`);
    }
    ok(missar.length === 0, `låg skärm: den valda sidan syns i sidomenyn ${missar.join(', ')}`);
    await p.locator('.rals summary').last().click(); await vanta(p, 400);
    ok(await p.evaluate(() => { const a = document.querySelector('.rals').getBoundingClientRect(), d = document.querySelector('.rals details[open]').getBoundingClientRect(); return d.top >= a.top && d.bottom <= a.bottom }), 'låg skärm: området man fäller ut syns helt');
  }
  await b.close();
  console.log(`${n - fail}/${n} gick igenom`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1) });
