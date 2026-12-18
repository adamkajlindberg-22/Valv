// Revisorns frågor, Ny i styrelsen och Tyck till i visningsläget, som revisor, ordförande, ledamot och suppleant.
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const B = 'http://localhost:4180/?visning';
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const vanta = (p, ms = 900) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  for (const [bredd, hojd] of [[390, 844], [1280, 900]]) {
    const ctx = await b.newContext({ viewport: { width: bredd, height: hojd }, locale: 'sv-SE', timezoneId: 'Europe/Stockholm' });
    const p = await ctx.newPage();
    const fel = [];
    p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) });
    p.on('pageerror', (e) => fel.push('PAGE ' + e.message));
    const som = async (namn) => { await p.getByLabel('Du ser appen som').selectOption({ label: namn }); await vanta(p, 1100) };
    const main = async () => (await p.locator('main').innerText()).replace(/\u00a0|\u202f/g, ' ');
    const hela = async () => (await p.locator('body').innerText()).replace(/\u00a0|\u202f/g, ' ');
    const bredare = () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    const sma = () => p.evaluate(() => [...document.querySelectorAll('main button, main a, main select, main input:not([type=radio]):not([type=checkbox]):not(.sr-only), main summary, main label:has(input[type=radio]), main label:has(input[type=checkbox])')]
      .filter((e) => e.offsetParent !== null).map((e) => ({ t: (e.innerText || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30), h: Math.round(e.getBoundingClientRect().height) })).filter((x) => x.h < 44));
    const litet = () => p.evaluate(() => [...document.querySelectorAll('main p, main li, main span, main label, main legend, main button, main h2')]
      .filter((e) => e.offsetParent !== null && !e.closest('.sr-only') && [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim().length > 2))
      .map((e) => ({ t: e.innerText.trim().slice(0, 30), s: parseFloat(getComputedStyle(e).fontSize) })).filter((x) => x.s < 17.9));
    const t = (s) => `${s} (${bredd})`;
    const matt = async (namn) => {
      const s = await sma(), l = await litet();
      ok(s.length === 0, t(`${namn}: allt som går att trycka på är minst 44 högt${s.length ? ' ' + JSON.stringify(s.slice(0, 4)) : ''}`));
      ok(l.length === 0, t(`${namn}: ingen text är mindre än 18${l.length ? ' ' + JSON.stringify(l.slice(0, 4)) : ''}`));
      ok(!(await bredare()), t(`${namn}: sidan sticker inte ut åt sidan`));
    };
    const idagAllt = async () => { await p.goto(B + '#idag'); await vanta(p, 1300); const fler = p.getByRole('button', { name: /kan vänta/ }); if (await fler.count()) { await fler.first().click(); await vanta(p, 400); } return main(); };
    const forstaTre = async () => { await p.goto(B + '#idag'); await vanta(p, 1300); return main(); };
    const sida = async (s) => { await p.goto(B + '#' + s); await vanta(p, 1400); };
    const rubrik = async () => (await p.locator('main h1').first().innerText()).replace(/\s+/g, ' ');
    const vantar = () => p.locator('[data-test=fragor-vantar] [data-test=revisorsfraga]');
    const besvarade = () => p.locator('[data-test=fragor-besvarade] [data-test=revisorsfraga]');
    const knapp = (namn) => p.locator('main').getByRole('button', { name: namn });

    await p.goto(B + '#idag'); await vanta(p, 1500);

    // ---- Revisorn
    await som('Gunnar Berglund, revisor');
    let s = await forstaTre();
    ok(s.includes('Styrelsen har svarat på din fråga'), t('revisorn ser bland de tre första på Idag att styrelsen har svarat'));
    ok(!s.includes('Revisorn har ställt'), t('revisorn får ingen uppgift om att svara på sin egen fråga'));
    await knapp('Läs svaret').click(); await vanta(p, 1300);
    ok(await rubrik() === 'Revisorns frågor', t('knappen på Idag leder till Revisorns frågor'));
    ok(await vantar().count() === 1 && await besvarade().count() === 1, t('en fråga väntar och en är besvarad från början'));
    s = await main();
    ok(s.includes('Fakturan från Lindgrens Fastighetsservice, nummer 24-1142, 18 750,00 kr'), t('frågan säger vilken faktura den gäller'));
    ok(s.includes('Två offerter har kommit in') && /Besvarad .* av Anna Ek/.test(s), t('svaret står vid frågan med vem som svarade'));
    ok(await knapp('Ställ en fråga till styrelsen').count() === 1, t('revisorn kan ställa en fråga'));
    ok(await knapp(/^Svara revisorn/).count() === 0, t('revisorn kan inte svara på frågorna'));
    ok(await knapp(/^Ta tillbaka frågan/).count() === 1, t('bara den obesvarade frågan går att ta tillbaka'));
    await matt('Revisorns frågor som revisor');

    await knapp('Ställ en fråga till styrelsen').click(); await vanta(p, 500);
    ok(await rubrik() === 'Ställ en fråga till styrelsen', t('formuläret för en ny fråga öppnas'));
    await matt('Formuläret för en ny fråga');
    const form = p.locator('[data-test=ny-fraga]');
    await form.getByRole('button', { name: 'Ställ frågan' }).click(); await vanta(p, 300);
    ok((await main()).includes('Skriv frågan.'), t('en tom fråga går inte att ställa'));
    await form.locator('select').first().selectOption('faktura'); await vanta(p, 200);
    await form.locator('textarea').fill('Finns det ett avtal bakom den här fakturan?');
    await form.getByRole('button', { name: 'Ställ frågan' }).click(); await vanta(p, 300);
    ok((await main()).includes('Välj fakturan frågan gäller.'), t('en fråga om en faktura kräver att fakturan väljs'));
    await form.locator('select').first().selectOption('allmant'); await vanta(p, 200);
    await form.locator('textarea').fill('Hur ofta stämmer kassören av mot banken?');
    await form.getByRole('button', { name: 'Ställ frågan' }).click(); await vanta(p, 1200);
    ok((await hela()).includes('Frågan är ställd. Styrelsen ser den på Idag.'), t('revisorn får veta att frågan är ställd'));
    ok(await vantar().count() === 2, t('den nya frågan står bland dem som väntar'));

    // Från en faktura: formuläret öppnas med fakturan vald.
    await sida('ekonomi');
    ok(!(await main()).includes('Din attest är den andra'), t('revisorn får inte höra att hans attest är den andra'));
    ok((await main()).includes('En attest till behövs.'), t('revisorn ser att en attest till behövs'));
    await knapp(/^Fråga styrelsen om fakturan/).first().click(); await vanta(p, 1400);
    ok(await rubrik() === 'Ställ en fråga till styrelsen', t('länken på fakturan öppnar formuläret'));
    const valdFaktura = await p.locator('[data-test=ny-fraga] select').nth(1).evaluate((e) => e.options[e.selectedIndex].text);
    ok(/Lindgrens Fastighetsservice, faktura 24-1187/.test(valdFaktura), t('fakturan är redan vald: ' + valdFaktura.slice(0, 50)));
    await p.locator('[data-test=ny-fraga] textarea').fill('Varför är beloppet samma som förra månaden?');
    await p.locator('[data-test=ny-fraga]').getByRole('button', { name: 'Ställ frågan' }).click(); await vanta(p, 1200);
    ok((await main()).includes('Fakturan från Lindgrens Fastighetsservice, nummer 24-1187, 18 750,00 kr'), t('frågan om fakturan sparar leverantör, nummer och belopp'));
    await knapp('Ställ en fråga till styrelsen').click(); await vanta(p, 500);
    await p.locator('[data-test=ny-fraga] select').first().selectOption('beslut'); await vanta(p, 200);
    await p.locator('[data-test=ny-fraga] select').nth(1).selectOption({ index: 1 });
    await p.locator('[data-test=ny-fraga] textarea').fill('Är beslutet genomfört?');
    await p.locator('[data-test=ny-fraga]').getByRole('button', { name: 'Ställ frågan' }).click(); await vanta(p, 1200);
    ok(await vantar().count() === 4, t('fyra frågor väntar på svar'));
    ok((await p.locator('[data-test=fraga-galler]').allInnerTexts()).some((x) => x.startsWith('Beslutet: ')), t('frågan om ett beslut säger vilket beslut'));
    await sida('ekonomi');
    const flikBetala = p.getByRole('tab', { name: /Att betala/ }); if (await flikBetala.count()) { await flikBetala.click(); await vanta(p, 600); }
    ok(await knapp(/^Fråga styrelsen om fakturan/).count() > 0, t('revisorn kan fråga om en faktura som ska betalas eller är betald'));

    // Ta tillbaka den allmänna frågan.
    await sida('revisorsfragor');
    await p.locator('[data-test=revisorsfraga]', { hasText: 'Hur ofta stämmer kassören av mot banken?' }).getByRole('button', { name: /^Ta tillbaka frågan/ }).click(); await vanta(p, 1200);
    ok((await hela()).includes('Frågan är tagen tillbaka.'), t('revisorn får veta att frågan är tagen tillbaka'));
    ok(await vantar().count() === 3 && !(await main()).includes('Hur ofta stämmer kassören'), t('den tillbakatagna frågan är borta'));
    const [utskrift] = await Promise.all([ctx.waitForEvent('page'), knapp('Skriv ut frågorna och svaren').click()]);
    await utskrift.waitForLoadState(); const ut = (await utskrift.locator('body').innerText()).replace(/\u00a0|\u202f/g, ' ');
    ok(ut.includes('Brf Linden') && ut.includes('Två offerter har kommit in') && ut.includes('Varför är beloppet samma som förra månaden?'), t('utskriften har föreningen, frågorna och svaret'));
    await utskrift.close();
    await sida('kontroll'); { const alla = p.getByRole('button', { name: 'Visa alla avsnitt' }); if (await alla.count()) { await alla.first().click(); await vanta(p, 300); } }
    s = (await p.locator('[data-test=k-fragor]').innerText()).replace(/\s+/g, ' ');
    ok(s.includes('Revisorn har ställt 4 frågor till styrelsen i Styrsam. En är besvarad och 3 väntar på svar.'), t('kontrollrapporten säger hur många frågor som är ställda och besvarade: ' + s.slice(0, 90)));
    await knapp('Visa frågorna och svaren').click(); await vanta(p, 1200);
    ok(await rubrik() === 'Revisorns frågor', t('kontrollrapporten länkar till frågorna'));

    // ---- Ordföranden svarar
    await som('Birgitta Holm, ordförande');
    s = await idagAllt();
    ok(s.includes('Revisorn har ställt 3 frågor till styrelsen'), t('ordföranden ser på Idag att revisorn har frågat'));
    ok(s.indexOf('Revisorn har ställt') < s.indexOf('Följ upp:'), t('frågan står före uppföljningarna på Idag'));
    await knapp('Läs frågorna och svara').click(); await vanta(p, 1300);
    ok(await knapp('Ställ en fråga till styrelsen').count() === 0, t('ordföranden kan inte ställa frågor som revisor'));
    ok(await knapp(/^Ta tillbaka frågan/).count() === 0, t('ordföranden kan inte ta tillbaka revisorns frågor'));
    ok(await knapp(/^Svara revisorn/).count() === 3, t('ordföranden kan svara på de tre frågorna'));
    await matt('Revisorns frågor som ordförande');
    await p.locator('[data-test=revisorsfraga]', { hasText: 'Varför är beloppet samma' }).getByRole('button', { name: /^Svara revisorn/ }).click(); await vanta(p, 400);
    const svara = p.locator('[data-test=svara-form]');
    await svara.getByRole('button', { name: 'Spara svaret' }).click(); await vanta(p, 300);
    ok((await main()).includes('Skriv svaret.'), t('ett tomt svar går inte att spara'));
    ok((await main()).includes('Svaret går inte att ändra när det är sparat.'), t('den som svarar får veta att svaret inte går att ändra'));
    await matt('Formuläret för svaret');
    await svara.locator('textarea').fill('Det är den fasta månadsavgiften enligt avtalet med Lindgrens.');
    await svara.getByRole('button', { name: 'Spara svaret' }).click(); await vanta(p, 1200);
    ok((await hela()).includes('Svaret är sparat. Revisorn ser det här.'), t('ordföranden får veta att svaret är sparat'));
    ok(await besvarade().count() === 2 && await vantar().count() === 2, t('frågan har flyttat till de besvarade'));
    const kortet = p.locator('[data-test=fragor-besvarade] [data-test=revisorsfraga]', { hasText: 'Varför är beloppet samma' });
    ok(/fasta månadsavgiften[\s\S]*av Birgitta Holm \(du\)|fasta månadsavgiften[\s\S]*av Birgitta Holm/.test(await kortet.innerText()), t('svaret står vid frågan med ordförandens namn'));
    ok(await kortet.getByRole('button').count() === 0, t('ett sparat svar går inte att ändra eller svara på igen'));
    ok((await idagAllt()).includes('Revisorn har ställt 2 frågor till styrelsen'), t('Idag räknar bara de frågor som väntar'));
    await sida('ekonomi');
    ok(await knapp(/^Fråga styrelsen om fakturan/).count() === 0, t('ordföranden har ingen länk för att fråga styrelsen om fakturan'));

    // ---- Suppleanten: läser frågorna, och får genomgången för den som är ny
    await som('Per Åström, suppleant');
    await sida('revisorsfragor');
    ok(await p.locator('[data-test=revisorsfraga]').count() === 4, t('suppleanten läser frågorna och svaren'));
    ok(await knapp(/^Svara revisorn/).count() === 0 && await knapp('Ställ en fråga till styrelsen').count() === 0, t('suppleanten kan varken fråga eller svara'));
    s = await forstaTre();
    ok(s.includes('Ny i styrelsen eller i Styrsam? Börja här'), t('den som valdes in nyligen ser genomgången bland de tre första på Idag'));
    ok(!s.includes('Revisorn har ställt'), t('suppleanten får ingen uppgift om att svara revisorn'));
    await knapp('Börja här').click(); await vanta(p, 1600);
    ok(await rubrik() === 'Ny i styrelsen', t('knappen leder till Ny i styrelsen'));
    ok((await p.locator('[data-test=ny-roll]').innerText()).includes('Din roll: suppleant'), t('sidan säger vilken roll personen har'));
    s = (await p.locator('[data-test=ny-roll]').innerText()).replace(/\s+/g, ' ');
    ok(s.includes('attesterar suppleanter inte fakturor'), t('suppleanten får veta att suppleanter inte attesterar i föreningen'));
    s = (await p.locator('[data-test=ny-styrelsen]').innerText()).replace(/\s+/g, ' ');
    ok(s.includes('Per Åström (du)') && s.includes('Birgitta Holm') && s.includes('Gunnar Berglund') && /Birgitta Holm\s*Ordförande, firmatecknare/.test(s), t('de andra i styrelsen står med roll, och du är utmärkt'));
    ok(await p.locator('[data-test=ny-steg]').count() === 5, t('fem saker att göra först'));
    s = (await p.locator('[data-test=ny-forst]').innerText()).replace(/\s+/g, ' ');
    ok(s.includes('Du har svarat på kallelsen till mötet') && (s.match(/Klart/g) || []).length === 1, t('det som redan är gjort är märkt Klart, och bara det'));
    ok(s.includes('Lämna din jävsdeklaration') && s.includes('Läs rutinen mot bedrägerier'), t('jävsdeklarationen och rutinen står bland det första'));
    s = (await p.locator('[data-test=ny-faktura]').innerText()).replace(/\s+/g, ' ');
    ok(await p.locator('[data-test=ny-faktura] ol > li').count() === 4 && s.includes('25 000 kr') && s.includes('Styrsam flyttar aldrig pengar'), t('fyra steg för en faktura, med föreningens attestgräns'));
    ok((await p.locator('[data-test=ny-vantar]').innerText()).includes('fakturor väntar på attest'), t('sidan visar vad som väntar i styrelsen just nu'));
    await matt('Ny i styrelsen');
    await knapp('Gå till jävsdeklarationen').click(); await vanta(p, 1200);
    ok(/Jäv/.test(await rubrik()), t('länken till jävsdeklarationen fungerar: ' + await rubrik()));
    await sida('ny'); await knapp('Gå till Idag').click(); await vanta(p, 1300);
    ok(!(await main()).includes('Börja här'), t('genomgången försvinner från Idag när sidan har öppnats'));
    ok((await idagAllt()).includes('Lämna din jävsdeklaration'), t('de vanliga uppgifterna står kvar på Idag'));

    // ---- En ledamot som har suttit länge: ingen rad på Idag, men sidan finns i menyn
    await som('Johan Nilsson, ledamot');
    ok(!(await idagAllt()).includes('Börja här'), t('den som har suttit länge får ingen genomgång på Idag'));
    await sida('ekonomi');
    ok((await main()).includes('Din attest är den andra'), t('den som får attestera ser fortfarande att attesten är den andra'));
    await sida('meny');
    s = await main();
    ok(s.includes('Revisorns frågor') && s.includes('Ny i styrelsen') && s.includes('Tyck till om Styrsam'), t('menyn har de tre nya raderna'));
    await matt('Menyn');
    await p.locator('main').getByText('Ny i styrelsen', { exact: true }).click(); await vanta(p, 1600);
    ok((await p.locator('[data-test=ny-roll]').innerText()).includes('Din roll: ledamot'), t('ledamoten öppnar genomgången från menyn'));
    ok((await p.locator('[data-test=ny-roll]').innerText()).includes('attesterar'), t('ledamoten får veta att ledamöter attesterar'));

    // ---- Tyck till
    await sida('meny');
    await p.locator('main').getByText('Tyck till om Styrsam', { exact: true }).click(); await vanta(p, 1000);
    ok(await rubrik() === 'Tyck till om Styrsam', t('menyn leder till Tyck till'));
    ok((await main()).includes('inte till styrelsen'), t('sidan säger att synpunkten går till oss och inte till styrelsen'));
    await matt('Tyck till');
    const tyck = p.locator('[data-test=tyck-till]');
    await tyck.getByRole('button', { name: 'Skicka synpunkten' }).click(); await vanta(p, 300);
    ok((await main()).includes('Skriv vad du tycker.'), t('en tom synpunkt går inte att skicka'));
    await tyck.locator('select').selectOption({ index: 2 });
    await tyck.locator('textarea').fill('Det är svårt att hitta var man byter attestgräns.');
    await tyck.getByLabel(/Jag vill ha svar/).check();
    await tyck.getByRole('button', { name: 'Skicka synpunkten' }).click(); await vanta(p, 1000);
    s = (await p.locator('[data-test=synpunkt-tack]').innerText()).replace(/\s+/g, ' ');
    ok(s.includes('I Prova utan konto skickas ingenting.'), t('visningsläget säger att ingenting skickas: ' + s.slice(0, 70)));
    ok(!/[!]/.test(await main()), t('inget utropstecken på sidan'));
    await matt('Tyck till efter att synpunkten är skickad');
    await knapp('Skriv en till').click(); await vanta(p, 400);
    ok(await tyck.locator('textarea').inputValue() === '', t('Skriv en till ger ett tomt formulär'));
    await som('Gunnar Berglund, revisor');
    await sida('tycktill');
    ok(await p.locator('[data-test=tyck-till]').count() === 1, t('revisorn kan också tycka till'));

    // ---- Läsläge: ingen frågar eller svarar, men allt går att läsa
    await p.locator('summary', { hasText: 'Prova läsläge' }).click(); await vanta(p, 300);
    await p.getByLabel('Föreningens abonnemang').selectOption({ label: 'Låst' }); await vanta(p, 1200);
    await sida('revisorsfragor');
    ok(await p.locator('[data-test=revisorsfraga]').count() === 4, t('i läsläge går frågorna att läsa'));
    ok(await knapp('Ställ en fråga till styrelsen').count() === 0 && await knapp(/^Ta tillbaka frågan/).count() === 0, t('i läsläge kan revisorn inte fråga eller ta tillbaka'));
    await som('Birgitta Holm, ordförande');
    await sida('revisorsfragor');
    ok(await knapp(/^Svara revisorn/).count() === 0, t('i läsläge kan ordföranden inte svara'));

    ok(fel.length === 0, t(`inga fel i konsolen ${JSON.stringify(fel.slice(0, 3))}`));
    await ctx.close();
  }
  await b.close();
  console.log(`\n${n - fail} av ${n} kontroller gick igenom.`);
  process.exit(fail ? 1 : 0);
})();
