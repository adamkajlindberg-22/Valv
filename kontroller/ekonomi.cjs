// Budget och årsavgift och Jämför offerter i visningsläget: hela vägen från ett tomt år till en antagen budget, och från
// förfrågan till ett val med skäl. Som ordförande, ledamot med jäv och revisor. KLOCKA=2027-05-20 prövar en annan dag på året.
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const B = 'http://localhost:4180/?visning';
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const tal = (t) => Number((t.match(/-?[\d ]+/g) || ['NaN']).map((x) => x.replace(/ /g, '')).filter(Boolean)[0]);
(async () => {
  const b = await chromium.launch();
  const kor = async ([bredd, hojd]) => {
    const ctx = await b.newContext({ viewport: { width: bredd, height: hojd }, locale: 'sv-SE', timezoneId: 'Europe/Stockholm' });
    const p = await ctx.newPage(), fel = [];
    if (process.env.KLOCKA) await p.clock.setFixedTime(new Date(process.env.KLOCKA + 'T10:00:00'));
    p.setDefaultTimeout(8000);
    p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) });
    p.on('pageerror', (e) => fel.push('PAGE ' + e.message));
    p.on('dialog', (d) => d.accept());   // en halvskriven nyhet får lämnas
    const t = (s) => `${s} (${bredd})`, m = p.locator('main');
    const text = async (l = m) => (await l.innerText()).replace(/[\u00a0\u202f]/g, ' ');
    const knapp = (namn) => m.getByRole('button', { name: namn });
    const till = async (s) => { await p.evaluate((x) => { location.hash = x }, s); await p.waitForTimeout(700) };
    const som = async (namn) => { await p.getByLabel('Du ser appen som').selectOption({ label: namn }); await p.waitForTimeout(1100) };
    const svar = async () => text(p.locator('[data-test=svar]'));
    const matt = async (namn) => {
      const f = await p.evaluate(() => {
        const syns = (e) => e.offsetParent !== null && !e.closest('.sr-only')
        const lag = [...document.querySelectorAll('main button, main a, main select, main input:not([type=radio]):not([type=checkbox]):not(.sr-only), main summary, main label:has(input[type=radio]), main label:has(input[type=checkbox])')]
          .filter(syns).map((e) => ({ t: (e.innerText || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30), h: Math.round(e.getBoundingClientRect().height) })).filter((x) => x.h < 44)
        const liten = [...document.querySelectorAll('main p, main li, main span, main label, main legend, main button, main h2, main dt, main dd')].filter((e) => syns(e) && !e.closest('.text-help') && [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim().length > 2))
          .map((e) => ({ t: e.innerText.trim().slice(0, 30), s: parseFloat(getComputedStyle(e).fontSize) })).filter((x) => x.s < 17.9)
        return { lag, liten, bred: document.documentElement.scrollWidth > innerWidth + 1 }
      });
      ok(!f.lag.length && !f.liten.length && !f.bred, t(`${namn}: tryckytor, textstorlek och bredd${f.lag.length || f.liten.length || f.bred ? ' ' + JSON.stringify({ lag: f.lag.slice(0, 3), liten: f.liten.slice(0, 3), bred: f.bred }) : ''}`));
    };

    /* ---- budgeten ---- */
    await p.goto(B + '#idag'); await m.locator('h1').waitFor(); await p.waitForTimeout(1000);
    const ar = await p.evaluate(() => Number(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }).slice(0, 4)));
    await till('budget'); await m.getByRole('tab').nth(1).waitFor({ timeout: 10000 }).catch(() => {});
    ok((await text(m.locator('h1'))) === 'Budget och årsavgift' && (await m.getByRole('tab').count()) === 2, t('förra årets och årets budget finns som flikar'));
    ok((await svar()) === 'Det går ihop' && (await text()).includes('Antagen'), t('årets budget är antagen och går ihop'));
    await matt('årets budget');
    if (await p.locator('[data-test=folj]').count()) {
      ok(/^El sticker ut/.test(await text(p.locator('[data-test=folj]'))) && /kr mer än väntat/.test(await text(p.locator('[data-test=foljrad]').first())), t('raden som kostar mer än budgeten står först'));
      await knapp('Uppdatera siffrorna').click(); await p.locator('[data-test=utfall-form]').waitFor(); await matt('så har året gått');
      if (await p.locator('[data-test=fyll-fakturor]').count()) { await knapp('Fyll i från fakturorna').click(); ok(await p.locator('[data-test=utfall-form] input[inputmode=numeric]').evaluateAll((l) => l.some((e) => /\d/.test(e.value))), t('fakturorna fyller i raderna')); }
      await knapp('Avbryt').click(); await p.waitForTimeout(300);
    }
    await knapp(`Börja på budgeten för ${ar + 1}`).click(); await p.locator('[data-test=racker]').waitFor(); await p.waitForTimeout(500);
    ok(/^Det saknas [\d ]+ kr$/.test(await svar()) && tal((await svar()).slice(11)) > 10000, t('nästa år fylls i från det som är känt, och det saknas pengar'));
    const forslag = (await text(p.locator('[data-test=racker]'))).match(/([\d,]+) procent/)?.[1];
    await knapp(`Prova ${forslag} procent`).click(); await p.waitForTimeout(300);
    ok(/över$|^Det går ihop$/.test(await svar()), t(`med ${forslag} procent räcker avgiften`));
    // Reglaget med tangentbordet, knapparna, och svaret som följer med på telefon.
    const reglage = p.locator('[data-test=spak-avgift] input[type=range]');
    await reglage.focus(); const fore = await reglage.inputValue(); await p.keyboard.press('ArrowLeft');
    ok(Number(await reglage.inputValue()) === Number(fore) - 0.5 && /^Det saknas/.test(await svar()), t('ett halvt procent lägre räcker inte'));
    if (bredd < 900) {
      // På noll provar man ingenting, och då behövs inte raden. Tidigt på året räcker en halv procent, så då ett steg upp.
      const noll = (await reglage.inputValue()) === '0'; if (noll) await p.keyboard.press('ArrowRight');
      await reglage.evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(200);
      const r = await p.locator('.svarrad').boundingBox();
      ok(r && r.y >= -1 && r.y < 300 && (await text(p.locator('.svarrad'))) === (await svar()), t('svaret syns medan man drar i reglaget'));
      if (noll) { await reglage.focus(); await p.keyboard.press('ArrowLeft'); }
    }
    await m.getByRole('button', { name: 'Årsavgiften, högre' }).click();
    // Knappen ligger kvar under fingret fast texten ovanför byter längd.
    const flytt = async (namn, dit, antal) => { const k = m.getByRole('button', { name: `${namn}, ${dit}` }); await k.evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(150); const y0 = (await k.boundingBox()).y; let mest = 0; for (let i = 0; i < antal; i++) { await k.click(); await p.waitForTimeout(60); mest = Math.max(mest, Math.abs((await k.boundingBox()).y - y0)) } return mest };
    const hopp = [await flytt('Årsavgiften', 'lägre', 8), await flytt('Årsavgiften', 'högre', 8), await flytt('Räntan på lånen', 'högre', 4), await flytt('Räntan på lånen', 'lägre', 4)];
    ok(Math.max(...hopp) < 3, t(`reglagens knappar ligger still när man trycker (${hopp.map(Math.round)})`));
    const utanRanta = await svar();
    await m.getByRole('button', { name: 'Räntan på lånen, högre' }).click(); await p.waitForTimeout(200);
    ok((await svar()) !== utanRanta && /är den högre räntan/.test(await text(p.locator('[data-test=gar-ihop]'))), t('en högre ränta syns i svaret'));
    await m.getByRole('button', { name: 'Räntan på lånen, lägre' }).click();
    const hus = await text(p.locator('[data-test=gar-ihop]'));
    ok(hus.includes(`betalar ${(4000 * (1 + Number(forslag.replace(',', '.')) / 100)).toLocaleString('sv-SE').replace(/[\u00a0\u202f]/g, ' ')} kr`), t('hushållet som betalar 4 000 kronor får se sin nya avgift'));
    await matt('nästa års budget');
    ok(await knapp('Styrelsen har antagit budgeten').isDisabled(), t('en avgift som inte är sparad går inte att anta'));
    await knapp('Spara avgiften i budgeten').click(); await p.waitForTimeout(600);
    await till('lan'); await till('budget');
    ok((await reglage.inputValue()) === forslag.replace(',', '.'), t('avgiften ligger kvar när man kommer tillbaka'));
    // Beloppen: ett fel stoppar, en egen rad och summan som följer med.
    await knapp('Ändra beloppen').click(); await p.locator('[data-test=budget-form]').waitFor(); await matt('beloppen');
    const forsta = p.locator('[data-test=budget-form] input[inputmode=numeric]').first();
    await forsta.fill('många'); await knapp('Spara beloppen').click();
    ok(await p.locator('[data-test=budget-form]').getByRole('alert').count() > 0, t('ett belopp som inte är siffror sparas inte'));
    await forsta.fill('2646000'); await forsta.blur(); ok((await forsta.inputValue()).replace(/\s/g, ' ') === '2 646 000', t('beloppet får sina mellanrum'));
    const fot = await p.locator('.budgetfot').boundingBox(), nav = bredd < 768 ? await p.locator('nav[aria-label=Huvudmeny]').last().boundingBox() : null;
    ok(!nav || fot.y + fot.height <= nav.y + 1, t('raden med Spara ligger ovanför menyn'));
    await knapp('Spara beloppen').click(); await p.locator('[data-test=svar]').waitFor(); await p.waitForTimeout(500);
    if (bredd > 900) {
      await p.evaluate(() => { const o = window.open; window.open = (...a) => { const w = o(...a); if (w) w.print = () => {}; return w } });
      const [papper] = await Promise.all([p.waitForEvent('popup'), knapp('Skriv ut till mötet').click()]); await papper.waitForTimeout(500);
      const pdf = await papper.pdf({ format: 'A4', preferCSSPageSize: true }); ok((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length === 1, t('budgeten till mötet ryms på ett blad')); await papper.close();
    }
    // Styrelsen antar budgeten, och nyheten till de boende är skriven.
    await knapp('Styrelsen har antagit budgeten').click(); await p.locator('[data-test=anta] button[type=submit]').click(); await p.waitForTimeout(800);
    ok(!(await knapp('Ändra beloppen').count()) && (await text()).includes('Antagen'), t('en antagen budget går inte att ändra'));
    ok((await m.getByRole('tab', { selected: true }).innerText()) === String(ar + 1), t('samma år visas efter att budgeten har antagits'));
    await knapp('Berätta för de boende').click(); await m.locator('textarea').first().waitFor(); await p.waitForTimeout(300);
    const nyhet = await m.locator('input:not([type=checkbox]):not([type=radio]), textarea').evaluateAll((l) => l.map((e) => e.value).join(' '));
    ok(/avgift/i.test(nyhet) && nyhet.includes(forslag), t(`nyheten till de boende har den nya avgiften (${forslag}): ${nyhet.slice(0, 160).replace(/\n/g, ' ')}`));

    /* ---- offerterna ---- */
    await till('underhall'); await m.locator('li', { hasText: 'taket' }).locator('summary').first().click(); await m.getByRole('button', { name: /Ta in offerter på lägga om taket/ }).click();
    await p.locator('[data-test=arbete-form]').waitFor();
    ok(/taket/.test(await m.getByLabel('Arbetet, kort').inputValue()), t('raden i underhållsplanen blir en förfrågan'));
    await matt('nytt arbete');
    await m.getByLabel('Vad som ska ingå').fill('Hela taket, cirka 820 kvadratmeter, med ställning och bortforsling.');
    await knapp('Skriv förfrågan').click(); await p.locator('[data-test=forfragan-text]').waitFor(); await p.waitForTimeout(400);
    const brev = await text(p.locator('[data-test=forfragan-text]'));
    ok(['820 kvadratmeter', 'moms', 'F-skatt', 'Birgitta Holm', 'Brf Linden'].every((x) => brev.includes(x)), t('förfrågan har underlaget, frågorna och avsändaren'));
    await matt('förfrågan');
    await knapp('Lägg in en offert').first().click(); await p.locator('[data-test=offert-form]').waitFor(); await matt('ny offert');
    await knapp('Spara offerten').click(); ok(/firma/.test(await text(p.locator('[data-test=offert-form]').getByRole('alert').first())), t('en offert utan firma sparas inte'));
    await m.getByLabel('Firma').fill('Takfirman Exempel AB'); await m.getByLabel('Pris i kronor').fill('1500000'); await m.getByLabel('Nej, utan moms').check();
    ok(/1 875 000 kr/.test(await text()), t('ett pris utan moms räknas om'));
    await knapp('Spara offerten').click(); await p.locator('[data-test=offert]').waitFor();
    ok(/1 875 000 kr/.test(await text(p.locator('[data-test=offert]'))) && /minst en offert till/.test(await text()), t('en ensam offert räcker inte att jämföra med'));
    await till('idag'); await till('offerter');
    await m.locator('[data-test=arbete]', { hasText: 'Städning' }).click(); await p.locator('[data-test=offerter]').waitFor(); await p.waitForTimeout(300);
    const kort = p.locator('[data-test=offert]');
    ok(/Lägst pris/.test(await text(kort.first())) && /208 000 kr/.test(await text(kort.first())) && /23 000 kr mer/.test(await text(kort.last())), t('priserna jämförs med moms, den lägsta först'));
    await matt('jämförelsen');
    if (bredd > 900) {
      const y = await kort.evaluateAll((l) => l.map((k) => [...k.querySelectorAll('dt')].map((d) => Math.round(d.getBoundingClientRect().y))));
      ok(y[0].every((v, i) => Math.abs(v - y[1][i]) <= 1), t('raderna ligger i höjd med varandra'));
    }
    await kort.last().getByRole('button', { name: /^Välj/ }).click(); await knapp('Spara valet').click();
    ok(/varför/.test(await text(p.locator('[data-test=valj-form]').getByRole('alert'))), t('den dyrare kräver ett skäl'));
    await p.locator('[data-test=valj-form] textarea').fill('De har skött huset bra i sju år.'); await knapp('Spara valet').click(); await p.locator('[data-test=vald]').waitFor(); await p.waitForTimeout(400);
    ok(/sju år/.test(await text(p.locator('[data-test=vald]'))) && !(await knapp('Lägg in en offert').count()) && !(await m.getByRole('button', { name: 'Ta bort arbetet' }).count()), t('valet sparas med skälet, och offerterna ligger fast'));
    await matt('valet');
    await knapp('Fråga styrelsen').click(); await p.locator('[data-test=forslag-form]').waitFor();
    ok(/231 000 kr/.test((await p.locator('[data-test=forslag-form] textarea').first().inputValue()).replace(/[\u00a0\u202f]/g, ' ')), t('frågan till styrelsen är färdigskriven'));
    ok(/Ifyllt från Jämför offerter/.test(await text(p.locator('[data-test=utkast-rad]'))), t('frågan säger varifrån texten kommer'));
    await knapp('Avbryt').click(); await till('offerter'); await m.locator('[data-test=arbete]', { hasText: 'Städning' }).click();
    await p.locator('[data-test=vald] summary').click(); await knapp('Ångra valet').click(); await p.waitForTimeout(600);
    ok(await knapp('Lägg in en offert').count() === 1, t('valet går att ångra'));

    /* ---- den med jäv och revisorn ---- */
    await som('Erik Sandberg, sekreterare'); await till('offerter'); await m.locator('[data-test=arbete]', { hasText: 'Städning' }).click();
    await knapp('Lägg in en offert').click(); await m.getByLabel('Firma').fill('Lumen Elinstallation AB'); await m.getByLabel('Pris per år i kronor').fill('150000'); await knapp('Spara offerten').click();
    const lumen = p.locator('[data-test=offert]', { hasText: 'Lumen' }); await lumen.waitFor(); await p.waitForTimeout(300);
    ok(/Du har uppgett en koppling/.test(await text(lumen)) && await lumen.getByRole('button', { name: /^Välj/ }).isDisabled(), t('den som har en koppling till firman kan inte välja den'));
    await som('Gunnar Berglund, revisor'); await till('offerter'); await m.locator('[data-test=arbete]', { hasText: 'Städning' }).click(); await p.locator('[data-test=offerter]').waitFor();
    ok(!(await knapp(/^(Välj|Lägg in|Ändra|Ta bort)/).count()), t('revisorn ser offerterna men ändrar inget'));
    await till('budget'); ok(!(await knapp(/^(Ändra|Börja|Uppdatera|Spara|Styrelsen har)/).count()) && await m.locator('[data-test=svar]').count() === 1, t('revisorn ser budgeten men ändrar inget'));

    /* ---- vägarna dit ---- */
    await som('Birgitta Holm, ordförande'); await till('aret');
    await m.getByRole('button', { name: /^Öppna budgeten/ }).first().click(); await p.waitForTimeout(500); ok(/#budget$/.test(p.url()), t('Årets uppgifter leder till budgeten'));
    await till('kommande'); ok(/Offerten från Exempelstäd AB/.test(await text()), t('dagen då offerten går ut står i Kommande'));
    await till('sok'); await m.locator('input').first().fill('exempelstäd'); await p.waitForTimeout(700); ok(/Städning och fastighetsskötsel/.test(await text()), t('en firma som har lämnat offert går att söka fram'));
    ok(fel.length === 0, t('inga fel i konsolen' + (fel.length ? ': ' + fel.slice(0, 3).join(' | ') : '')));
    await ctx.close();
  };
  await Promise.all([[390, 844], [1280, 900]].map((s) => kor(s).catch((e) => { ok(false, `kontrollen stannade (${s[0]}): ${e.message.split('\n').slice(0, 3).join(' ')}`) })));
  console.log(fail ? `${fail} FEL av ${n}` : `${n} ok`);
  await b.close(); process.exit(fail ? 1 : 0);
})();
