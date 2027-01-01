// Rummen överst på sidorna, sidomenyn på datorn, Kommande med kalenderfilen, föreningens lån och Om något händer, i visningsläget.
const UT = require('./ut.cjs');
const fs = require('fs');
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const B = 'http://localhost:4180/?visning';
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const vanta = (p, ms = 700) => p.waitForTimeout(ms);
const iso = (k) => new Date(Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
(async () => {
  const b = await chromium.launch();
  for (const [bredd, hojd] of [[390, 844], [820, 1100], [1280, 900]]) {
    const ctx = await b.newContext({ viewport: { width: bredd, height: hojd }, locale: 'sv-SE', timezoneId: 'Europe/Stockholm', reducedMotion: 'reduce', acceptDownloads: true });
    const p = await ctx.newPage();
    const fel = [];
    p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) });
    p.on('pageerror', (e) => fel.push('PAGE ' + e.message));
    const t = (s) => `${s} (${bredd})`;
    const main = async () => (await p.locator('main').innerText()).replace(/\u00a0|\u202f/g, ' ');
    const till = async (id) => { await p.evaluate((x) => { location.hash = x }, id); await vanta(p) };
    const matt = async (namn) => {
      const r = await p.evaluate(() => {
        const syns = (e) => e.offsetParent !== null && !e.closest('.sr-only');
        return {
          bred: document.documentElement.scrollWidth > innerWidth + 1,
          sma: [...document.querySelectorAll('main button, main a, main select, main input:not([type=checkbox]):not([type=radio]), main summary, .rals a, .rals button, .rals summary')].filter(syns)
            .map((e) => [e.innerText.trim().slice(0, 30), Math.round(e.getBoundingClientRect().height)]).filter((x) => x[1] < 44),
          litet: [...document.querySelectorAll('main p, main li, main span, main dt, main dd, main b, main button, main a, main summary, .rals a, .rals button, .rals p')]
            .filter((e) => syns(e) && [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim().length > 1)).map((e) => [e.innerText.trim().slice(0, 30), parseFloat(getComputedStyle(e).fontSize)]).filter((x) => x[1] < 17.9),
        };
      });
      ok(!r.bred, t(`${namn}: inget sticker ut åt sidan`));
      ok(!r.sma.length, t(`${namn}: allt som går att trycka på är minst 44 högt ${r.sma.length ? JSON.stringify(r.sma.slice(0, 4)) : ''}`));
      ok(!r.litet.length, t(`${namn}: ingen text är mindre än 18 ${r.litet.length ? JSON.stringify(r.litet.slice(0, 4)) : ''}`));
    };
    await p.goto(B + '#idag'); await vanta(p, 1600);

    // ---------------- Bandet på Idag och sidomenyn
    const antal = parseInt(await p.locator('[data-test=idag-antal]').innerText(), 10);
    ok(antal > 0 && await p.locator('main .kvallshus i.slackt').count() === Math.min(11, antal), t('huset har ett släckt fönster per sak som väntar'));
    ok(await p.locator('[data-test=idag-framover] li').count() === 4, t('Framöver visar de fyra närmaste datumen'));
    ok(await p.locator('[data-test=sidomeny]').count() === (bredd >= 1024 ? 1 : 0), t(bredd >= 1024 ? 'datorn har sidomenyn' : 'sidomenyn finns bara på datorn'));
    ok(await p.locator('nav[aria-label="Huvudmeny"]:visible').count() === 1, t('huvudmenyn syns på ett ställe'));
    await matt('Idag');
    if (bredd >= 1024) {
      const meny = p.locator('[data-test=sidomeny]');
      await meny.getByText('Kontroll', { exact: true }).click(); await vanta(p, 300);
      await meny.getByRole('link', { name: 'Kontrollrapport' }).click(); await vanta(p);
      ok((await p.locator('main h1').innerText()) === 'Kontrollrapport', t('två tryck i sidomenyn räcker till Kontrollrapporten'));
      ok(await meny.locator('a[aria-current=page]').innerText() === 'Kontrollrapport', t('sidomenyn visar sidan man är på'));
      ok(await meny.getByRole('link', { name: 'Protokoll' }).isVisible() === false, t('de andra områdena är ihopfällda'));
      await meny.getByRole('link', { name: 'Sök' }).focus(); await p.keyboard.press('Enter'); await vanta(p);
      ok((await p.locator('main h1').innerText()) === 'Sök i Styrsam', t('sidomenyn går att använda med tangentbordet'));
      await p.emulateMedia({ media: 'print' });
      ok(!(await meny.isVisible()) && !(await p.locator('.rumsbild').isVisible()), t('sidomenyn och bilden följer inte med på papper'));
      await p.emulateMedia({ media: 'screen' });
    }
    // Rubriken går att läsa mot bilden: textens färg mot bandets färg, och bilden är tonad bakom texten.
    for (const [id, rum] of [['moten', 'styrelserum'], ['dokument', 'arkiv'], ['ekonomi', 'kassor'], ['kontroll', 'revisor'], ['leverantorer', 'sparren'], ['styrelsen', 'trapphus'], ['aret', 'vind'], ['meny', 'hus']]) {
      await till(id);
      const r = await p.evaluate(() => { const i = document.querySelector('main .rumsbild'); return i && { src: i.getAttribute('src'), alt: i.alt, hel: i.complete && i.naturalWidth > 0, tom: [...document.querySelectorAll('main h1')].length } });
      ok(r && r.src.includes(rum) && r.alt === '' && r.hel && r.tom === 1, t(`${id} visar rummet ${rum}`));
    }

    // Det som ligger längst ner på sidan går att trycka på, även med menyn längst ner på telefonen.
    for (const id of ['installningar', 'dokument', 'lan', 'budget', 'offerter', 'handelse', 'foreningen', 'ansokningar', 'platser']) {
      await till(id); await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await vanta(p, 300);
      const fri = await p.evaluate(() => {
        const e = [...document.querySelectorAll('main button, main a, main summary')].filter((x) => x.checkVisibility()).sort((x, y) => x.getBoundingClientRect().bottom - y.getBoundingClientRect().bottom).pop(), r = e.getBoundingClientRect();
        const o = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e.contains(o) || o.contains(e) ? '' : e.innerText.slice(0, 30);
      });
      ok(!fri, t(`${id}: menyn täcker inte det sista på sidan ${fri}`));
    }
    await p.evaluate(() => scrollTo(0, 0));

    // ---------------- Kommande
    await till('kommande');
    const langre = p.locator('[data-test=kommande-langre]');
    ok(await langre.count() === 1 && !(await langre.evaluate((d) => d.open)), t('det som ligger mer än tre månader bort är hopfällt'));
    await langre.locator('summary').click(); await vanta(p, 200);
    ok(await langre.locator('[data-test=kommande-rad]').first().isVisible(), t('och går att fälla ut'));
    let m = await main();
    ok(/De närmaste sju dagarna/.test(m) && m.includes('Taklånet') && m.includes('Föreningsstämma') && m.includes('Styrelsemöte') && m.includes('Hissen i trapphus A'), t('Kommande samlar lån, möten, stämman och besiktningar'));
    ok((m.match(/Föreningsstämma/g) || []).length === 1, t('stämman står bara en gång'));
    const rader = await p.locator('[data-test=kommande-rad]').count();
    await matt('Kommande');
    const [fil] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Lägg i min kalender' }).click()]);
    const ics = fs.readFileSync(await fil.path(), 'utf8');
    ok(fil.suggestedFilename().endsWith('.ics') && ics.startsWith('BEGIN:VCALENDAR') && (ics.match(/BEGIN:VEVENT/g) || []).length === rader, t(`kalenderfilen har alla ${rader} händelser`));
    await p.locator('[data-test=kommande-val]').selectOption('Lån'); await vanta(p, 300);
    ok(await p.locator('[data-test=kommande-rad]').count() === 2, t('det går att visa bara lånen'));
    await p.locator('[data-test=kommande-rad] button').first().click(); await vanta(p);
    ok((await p.locator('main h1').innerText()) === 'Föreningens lån', t('raden leder till sidan där den hör hemma'));

    // ---------------- Föreningens lån
    m = await main();
    ok(m.includes('16 500 000 kr') && m.includes('3,05 procent') && m.includes('503 380 kr') && m.includes('165 000 kr mer om året') && m.includes('5 612 kr'), t('skulden, räntan och skulden per kvadratmeter stämmer'));
    await matt('Föreningens lån');
    await p.getByRole('button', { name: 'Lägg till ett lån' }).click(); await vanta(p, 400);
    await p.getByLabel('Vad lånet kallas').fill('Hisslånet');
    await p.getByLabel('Kvar av lånet, i kronor').fill('mycket');
    await p.getByRole('button', { name: 'Spara lånet' }).click(); await vanta(p, 300);
    ok(await p.getByRole('alert').first().innerText().then((x) => x.includes('i kronor')), t('ett belopp med bokstäver stoppas med en förklaring'));
    await p.getByLabel('Kvar av lånet, i kronor').fill('1 500 000'); await p.getByLabel('Ränta i procent').fill('3,05');
    await p.getByLabel('Räntan är bunden till').fill(iso(40));
    await matt('Lägg till ett lån');
    await p.getByRole('button', { name: 'Spara lånet' }).click(); await vanta(p, 900);
    m = await main();
    ok(m.includes('Hisslånet') && m.includes('18 000 000 kr'), t('lånet är sparat och summan ändras'));
    await till('idag'); await vanta(p, 600);
    ok(parseInt(await p.locator('[data-test=idag-antal]').innerText(), 10) === antal + 1, t('Idag påminner när räntan snart ska bindas om'));
    await p.getByRole('button', { name: /saker? till kan vänta/ }).click(); await vanta(p, 300);
    ok((await main()).includes('Räntan på Hisslånet är bunden till'), t('påminnelsen säger vilket lån'));
    await till('lan');
    const rad = p.locator('[data-test=lan-rad]', { hasText: 'Hisslånet' });
    await rad.locator('details.mer > summary').click(); await vanta(p, 200);
    await rad.getByRole('button', { name: 'Ta bort Hisslånet' }).click(); await rad.getByRole('button', { name: 'Ja, ta bort' }).click(); await vanta(p, 900);
    ok(!(await p.locator('[data-test=lan-rad]', { hasText: 'Hisslånet' }).count()), t('lånet går att ta bort'));

    // ---------------- Om något händer
    await till('handelse');
    ok(await p.locator('main a[href="tel:112"]').count() >= 1 && (await p.locator('[data-test=handelse-jour] a').getAttribute('href')) === 'tel:0846500410', t('112 och jouren går att ringa direkt'));
    await p.locator('[data-test=lage-vatten] summary').click(); await vanta(p, 300);
    m = await p.locator('[data-test=lage-vatten]').innerText();
    ok(m.includes('Stäng av vattnet') && m.includes('Röd ratt'), t('vattenläcka visar stegen och var huvudkranen sitter'));
    await p.locator('[data-test=lage-hiss] summary').click(); await vanta(p, 300);
    ok((await p.locator('[data-test=lage-hiss] a').first().getAttribute('href')) === 'tel:0846500430', t('hisstopp visar hissfirmans nummer'));
    await matt('Om något händer');
    await p.getByRole('button', { name: 'Lägg till en plats' }).click(); await vanta(p, 400);
    await p.getByLabel('Vad det gäller').selectOption('nycklar'); await vanta(p, 200);
    ok(await p.getByLabel('Vad som sitter där').inputValue() === 'Nycklarna' && !(await p.getByText('Visa också för de boende').count()), t('var nycklarna finns går inte att visa för de boende'));
    await p.getByLabel('Vad det gäller').selectOption('el'); await p.getByLabel('Vad som sitter där').fill('Jordfelsbrytaren'); await p.getByLabel('Var det sitter').fill('I trapphus B');
    await p.getByRole('checkbox').check(); await p.getByRole('button', { name: 'Spara', exact: true }).click(); await vanta(p, 900);
    ok(await p.locator('[data-test=handelse-rad]', { hasText: 'Jordfelsbrytaren' }).getByText('Syns för de boende').count() === 1, t('platsen är sparad och märkt'));
    await p.screenshot({ path: `${UT}/vardag-handelse-${bredd}.png`, fullPage: true });
    // De boende ser bara det som styrelsen har valt.
    await p.getByLabel('Du ser appen som').selectOption({ label: 'Boende, läser nyheterna' }); await p.waitForSelector('[data-test=boende-handelse]');
    m = await p.locator('[data-test=boende-handelse]').innerText();
    ok(m.includes('Lyftkraft Hiss AB') && m.includes('Jordfelsbrytaren') && !m.includes('Exempellås') && !m.includes('Röd ratt'), t('de boende ser bara det styrelsen har valt'));
    await p.screenshot({ path: `${UT}/vardag-boende-${bredd}.png`, fullPage: true });

    // På papper: svart rubrik på vitt, och stegen vid en vattenläcka står öppna även med webbläsarens egen utskrift.
    await p.goto(B + '#idag'); await p.reload(); await vanta(p, 1300); await p.emulateMedia({ media: 'print' });
    for (const id of ['idag', 'protokoll', 'kontroll', 'stamma', 'rutin', 'handelse']) {
      await till(id);
      const r = await p.evaluate(() => { const h = document.querySelector('main h1'); return { farg: getComputedStyle(h).color, x: h.getBoundingClientRect().left, bild: [...document.querySelectorAll('main .rumsbild, main .kvallshus')].some((e) => e.getClientRects().length) } });
      ok(r.farg === 'rgb(0, 0, 0)' && r.x < 2 && !r.bild, t(`${id}: rubriken är svart i utskriften och bilden är borta ${JSON.stringify(r)}`));
    }
    ok(await p.locator('[data-test=lage-vatten] li').first().evaluate((e) => e.getBoundingClientRect().height > 10 && e.checkVisibility()), t('Om något händer: stegen är öppna i utskriften'));
    await p.screenshot({ path: `${UT}/vardag-papper-${bredd}.png`, fullPage: true });
    await p.emulateMedia({ media: 'screen' });

    // ---------------- Revisorn läser men ändrar inget
    await p.goto(B + '#lan'); await p.reload(); await vanta(p, 1500);
    await p.getByLabel('Du ser appen som').selectOption({ label: 'Gunnar Berglund, revisor' }); await vanta(p, 1100);
    for (const id of ['lan', 'handelse']) { await till(id); ok(!(await p.locator('main').getByRole('button', { name: /^(Lägg till|Ändra|Ta bort)/ }).count()), t(`revisorn kan läsa ${id} men inte ändra`)); }
    ok(fel.length === 0, t(`inga fel i webbläsaren ${fel.slice(0, 2).join(' | ')}`));
    await ctx.close();
  }
  await b.close();
  console.log(`\n${n - fail} av ${n} OK`);
  process.exit(fail ? 1 : 0);
})();
