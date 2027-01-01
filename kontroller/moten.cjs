// Styrelsemöten, underhållsplanen, sök och större tryckytor i visningsläget.
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const B = 'http://localhost:4180/?visning';
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const vanta = (p, ms = 900) => p.waitForTimeout(ms);
// Dagen i Sverige, som appen räknar den, även strax efter midnatt.
const idag = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
(async () => {
  const b = await chromium.launch();
  for (const [bredd, hojd] of [[390, 844], [1280, 900]]) {
    const ctx = await b.newContext({ viewport: { width: bredd, height: hojd }, locale: 'sv-SE' });
    const p = await ctx.newPage();
    const fel = [];
    p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) });
    p.on('pageerror', (e) => fel.push('PAGE ' + e.message));
    const som = async (namn) => { await p.getByLabel('Du ser appen som').selectOption({ label: namn }); await vanta(p, 1100) };
    const main = async () => (await p.locator('main').innerText()).replace(/\u00a0|\u202f/g, ' ');
    const bredare = () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    const t = (s) => `${s} (${bredd})`;

    // Menyn: sök överst och fyra grupper.
    await p.goto(B + '#meny'); await vanta(p, 1500);
    let m = await main();
    ok(['Möten och beslut', 'Ekonomi', 'Huset och pappren', 'Kontroll', 'Föreningen och du'].every((r) => m.includes(r)), t('menyn har fem grupper'));
    ok(m.includes('Styrelsemöten') && m.includes('Underhållsplan') && !m.includes('Underlag till nästa möte'), t('menyn har Styrelsemöten och Underhållsplan'));
    ok(await p.locator('[data-test=meny-sok]').count() === 1, t('sök står överst i menyn'));
    ok(!(await bredare()), t('menyn sticker inte ut åt sidan'));

    // Idag säger när nästa möte är.
    await p.goto(B + '#idag'); await vanta(p, 1500);
    const rad = await p.locator('[data-test=idag-mote]').innerText();
    ok(/^Nästa styrelsemöte\s+\S+ \d+ \S+.* klockan 18\.30, Föreningslokalen, Lindvägen 4\./.test(rad), t('Idag säger när nästa möte är'));
    const lh = await p.locator('[data-test=idag-mote] button').boundingBox();
    ok(lh.height >= 44, t(`länken Se dagordningen är minst 44 hög (${Math.round(lh.height)})`));
    await p.locator('[data-test=idag-mote] button').click(); await vanta(p, 1200);

    // Mötet med dagordningen.
    m = await main();
    ok(m.includes('Styrelsemöten') && m.includes('Kallelsen är inte skickad'), t('mötet säger att kallelsen inte är skickad'));
    ok(await p.locator('[data-test=dagordning] > li').count() === 13, t('dagordningen har tretton punkter'));
    ok(!(await bredare()), t('mötessidan sticker inte ut åt sidan'));

    // Kallelsen: texten, mejlet och att den är skickad.
    await p.getByRole('button', { name: 'Skicka kallelsen' }).click(); await vanta(p, 400);
    const k = await p.locator('[data-test=kallelse]').innerText();
    ok(k.includes('Kallelse till styrelsemöte i Brf Linden') && k.includes('Tid: klockan 18.30') && k.includes('13. Mötets avslutande') && k.includes('Birgitta Holm'), t('kallelsen har dag, tid, dagordning och avsändare'));
    const href = await p.getByRole('link', { name: 'Öppna ett mejl till styrelsen' }).getAttribute('href');
    ok(/^mailto:[^?]*@[^?]*,[^?]*@/.test(href) && href.includes('subject=Kallelse') && decodeURIComponent(href).includes('Dagordning'), t('mejlet har styrelsens adresser, ämne och dagordning'));
    ok(k.includes('Styrsam skickar ingenting.'), t('sidan säger att Styrsam inte skickar något'));
    await p.getByRole('button', { name: 'Kallelsen är skickad' }).click(); await vanta(p, 1200);
    m = await main();
    ok(/Kallelsen skickades \d+ \w+/.test(m) && !m.includes('Kallelsen är inte skickad'), t('mötet säger när kallelsen skickades'));
    ok(await p.getByRole('button', { name: 'Visa kallelsen' }).count() === 1, t('kallelsen går att visa igen'));

    // En ändring efter kallelsen syns.
    await p.getByRole('button', { name: 'Ändra mötet' }).click(); await vanta(p, 500);
    ok((await main()).includes('Kallelsen är redan skickad. Ändrar du något här behöver den skickas igen.'), t('formuläret varnar att kallelsen är skickad'));
    await p.getByLabel(/^Plats/).fill('Hemma hos Erik, Lindvägen 6');
    await p.getByRole('button', { name: 'Spara ändringarna' }).click(); await vanta(p, 1200);
    m = await main();
    ok(m.includes('Hemma hos Erik, Lindvägen 6') && m.includes('Ändrat sedan kallelsen skickades'), t('det syns att mötet ändrades efter kallelsen'));

    // Ett möte på distans: länken blir en knapp, och i texten står det videomöte i stället för adressen.
    const LANK = 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_' + 'NjM0ZTk2Y2It'.repeat(12) + '%40thread.v2/0?context=%7b%22Tid%22%3a%22' + '0'.repeat(36) + '%22%7d';
    await p.getByRole('button', { name: 'Ändra mötet' }).click(); await vanta(p, 500);
    await p.getByLabel(/^Plats/).fill(`Föreningslokalen eller ${LANK}`);
    await p.getByRole('button', { name: 'Spara ändringarna' }).click(); await vanta(p, 1200);
    m = await main();
    const anslut = p.locator('[data-test=mote] [data-test=anslut]');
    ok(m.includes('Föreningslokalen eller videomöte. ') && !m.includes('teams.microsoft.com'), t('platsen säger videomöte, inte hela adressen'));
    ok(await anslut.count() === 1 && await anslut.getAttribute('href') === LANK && await anslut.getAttribute('target') === '_blank' && /noopener/.test(await anslut.getAttribute('rel')), t('hela länken öppnas i en egen flik'));
    ok((await anslut.innerText()).startsWith('Anslut till mötet') && (await anslut.boundingBox()).height >= 44, t('knappen heter Anslut till mötet och är stor nog'));
    ok(!(await bredare()), t('en lång länk gör inte sidan bredare'));
    await p.getByRole('button', { name: /(Skicka|Visa) kallelsen/ }).first().click(); await vanta(p, 400);
    const kl = await p.locator('[data-test=kallelse] pre').innerText();
    ok(kl.includes('Plats: Föreningslokalen eller videomöte') && kl.includes(`\nAnslut till mötet: ${LANK}`), t('kallelsen har hela länken på en egen rad'));
    await p.goto(B + '#idag'); await vanta(p, 1400);
    const nasta = p.locator('[data-test=idag-mote]');
    ok((await nasta.innerText()).includes('Föreningslokalen eller videomöte.') && await nasta.locator('[data-test=anslut]').getAttribute('href') === LANK, t('Idag har länken till mötet'));
    ok(!(await main()).includes('teams.microsoft.com') && !(await bredare()), t('adressen står aldrig utskriven på Idag'));
    await p.goto(B + '#kommande'); await vanta(p, 1400);
    ok((await main()).includes('videomöte') && !(await main()).includes('teams.microsoft.com'), t('Kommande säger videomöte'));
    await p.goto(B + '#moten'); await vanta(p, 1400);

    // Ett möte i dag: förslag på dagordning, fel utan dag, och protokollet börjar från dagordningen.
    await p.getByRole('button', { name: 'Bestäm ett möte till' }).click(); await vanta(p, 500);
    ok(/Styrsam har lagt till \d+ punkter om det som väntar på styrelsen just nu/.test(await p.locator('[data-test=mote-forslag]').innerText()), t('Styrsam säger vilka punkter som är tillagda'));
    const punkter = await p.locator('[data-test=mote-punkt] textarea').evaluateAll((l) => l.map((x) => x.value));
    ok(punkter[0] === 'Mötets öppnande' && punkter.some((x) => x.startsWith('Spärrade fakturor från')) && punkter[punkter.length - 1] === 'Mötets avslutande', t('förslaget har de vanliga punkterna och det som väntar'));
    const hel = await p.locator('[data-test=mote-punkt] textarea').evaluateAll((l) => l.every((x) => x.scrollHeight <= x.clientHeight + 2));
    ok(hel, t('hela texten syns i varje punkt'));
    ok(!(await bredare()), t('formuläret sticker inte ut åt sidan'));
    await p.getByRole('button', { name: 'Spara mötet' }).click(); await vanta(p, 300);
    ok((await main()).includes('Välj vilken dag mötet är.'), t('utan dag säger formuläret vad som saknas'));
    await p.getByLabel('Dag', { exact: true }).fill(idag);
    await p.getByRole('button', { name: 'Ta bort punkt 2', exact: true }).click();
    await p.getByRole('button', { name: 'Lägg till en punkt' }).click();
    const antal = await p.locator('[data-test=mote-punkt]').count();
    const ny = await p.locator('[data-test=mote-punkt] textarea').evaluateAll((l) => l.findIndex((x) => x.value === ''));
    ok(ny === antal - 4, t('en ny punkt hamnar före Övriga frågor'));
    await p.locator('[data-test=mote-punkt] textarea').nth(ny).fill('Cykelrummet');
    await p.getByRole('button', { name: 'Spara mötet' }).click(); await vanta(p, 1300);
    ok(await p.locator('[data-test=mote]').count() === 2, t('två möten står på sidan'));
    await p.goto(B + '#idag'); await vanta(p, 1500);
    ok((await main()).includes('Styrelsemöte i dag klockan 18.30'), t('Idag säger att mötet är i dag'));
    await p.goto(B + '#moten'); await vanta(p, 1300);
    await p.getByRole('button', { name: 'Skriv protokollet' }).click(); await vanta(p, 1600);
    ok(await p.locator('[data-test=protokoll-punkt]').count() === antal, t('protokollet börjar med dagordningens punkter'));
    ok((await main()).includes('Cykelrummet') || (await p.locator('[data-test=protokoll-punkt] input').evaluateAll((l) => l.some((x) => x.value === 'Cykelrummet'))), t('den egna punkten finns i protokollet'));
    await p.goto(B + '#moten'); await vanta(p, 1300);
    const forsta = p.locator('[data-test=mote]').first();
    ok(await forsta.getByRole('button', { name: 'Fortsätt på protokollet' }).count() === 1 && await forsta.getByRole('button', { name: 'Ändra mötet' }).count() === 0, t('ett möte med protokoll går inte att ändra'));

    // Revisorn läser men ändrar inte.
    await som('Gunnar Berglund, revisor');
    await p.goto(B + '#moten'); await vanta(p, 1300);
    m = await main();
    ok(m.includes('Dagordning') && await p.getByRole('button', { name: /Skicka kallelsen|Ändra mötet|Bestäm ett möte|Skriv protokollet|Fortsätt på protokollet/ }).count() === 0, t('revisorn ser mötet men kan inte ändra'));
    await p.goto(B + '#underhall'); await vanta(p, 1300);
    ok((await main()).includes('Underhållsplan') && await p.getByRole('button', { name: /Lägg till ett arbete|Det är gjort|Ta bort/ }).count() === 0, t('revisorn ser planen men kan inte ändra'));

    // Underhållsplanen.
    await som('Anna Ek, kassör');
    await p.goto(B + '#underhall'); await vanta(p, 1300);
    m = await main();
    ok(new RegExp(`${Number(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }).slice(0, 4)) + 3}[\\s\\S]*1 990 000 kr`).test(m) && m.includes('Tak.') && m.includes('1 850 000 kr'), t('planen visar arbetena år för år med summa'));
    ok((await p.locator('[data-test=underhall-summa]').innerText()).length > 20, t('planen har en summa för tio år'));
    ok(await p.locator('[data-test=underhall-rad]').count() === 5, t('fem arbeten är kvar att göra'));
    ok(!(await bredare()), t('planen sticker inte ut åt sidan'));
    await p.getByRole('button', { name: 'Lägg till ett arbete' }).click(); await vanta(p, 400);
    await p.getByRole('button', { name: 'Lägg till i planen' }).click(); await vanta(p, 300);
    ok(await p.locator('[data-test=underhall-form] [role=alert]').count() === 1, t('ett tomt arbete sparas inte'));
    await p.getByLabel('Del av huset').fill('Hiss');
    await p.getByLabel('Vad som ska göras').fill('Byta styrsystemet');
    await p.getByLabel('Planerat år').fill('2030');
    await p.getByLabel('Ungefärlig kostnad i kronor').fill('350000');
    await p.getByRole('button', { name: 'Lägg till i planen' }).click(); await vanta(p, 1300);
    m = await main();
    ok(/2030[\s\S]*Hiss\. Byta styrsystemet[\s\S]*350 000 kr/.test(m) && await p.locator('[data-test=underhall-rad]').count() === 6, t('det nya arbetet står under 2030'));
    await p.getByRole('button', { name: /Det är gjort\s*: Hiss/ }).click(); await vanta(p, 1300);
    ok(await p.locator('[data-test=underhall-rad]').count() === 5 && (await main()).includes('Gjort: 2 arbeten'), t('ett gjort arbete flyttas till Gjort'));
    await p.locator('[data-test=underhall-rad]', { hasText: 'Trapphus.' }).locator('details.mer > summary').click(); await vanta(p, 200);
    await p.getByRole('button', { name: /^Ta bort\s*Trapphus/ }).click(); await vanta(p, 300);
    await p.getByRole('button', { name: 'Ja, ta bort' }).click(); await vanta(p, 1300);
    ok(await p.locator('[data-test=underhall-rad]').count() === 4 && !(await main()).includes('Trapphus.'), t('ett arbete går att ta bort efter en fråga'));

    // Sök i allt.
    await p.goto(B + '#meny'); await vanta(p, 1300);
    await p.locator('[data-test=meny-sok]').click(); await vanta(p, 1300);
    ok((await p.locator('[data-test=sok-status]').innerText()) === 'Skriv minst två bokstäver.', t('söket säger vad som behövs'));
    await p.locator('[data-test=sok-falt]').fill('tak'); await vanta(p, 500);
    const grupper = await p.locator('[data-test=sok-grupp] h2').allInnerTexts();
    ok(/\d+ träffar\./.test(await p.locator('[data-test=sok-status]').innerText()) && grupper.some((g) => g.startsWith('Beslut')) && grupper.some((g) => g.startsWith('Underhållsplan')), t('tak ger träffar i beslut och underhållsplan'));
    await p.locator('[data-test=sok-falt]').fill('Lindgrens'); await vanta(p, 500);
    const g2 = await p.locator('[data-test=sok-grupp] h2').allInnerTexts();
    ok(g2.some((g) => g.startsWith('Leverantörer')) && g2.some((g) => g.startsWith('Fakturor') || g.startsWith('Avtal')), t('ett leverantörsnamn ger träffar i flera delar'));
    await p.locator('[data-test=sok-falt]').fill('cykelrummet lås'); await vanta(p, 500);
    ok(await p.locator('[data-test=sok-grupp]').count() >= 1, t('två ord söker efter båda'));
    await p.locator('[data-test=sok-falt]').fill('qqzz'); await vanta(p, 500);
    ok((await p.locator('[data-test=sok-status]').innerText()).includes('Inget i Styrsam innehåller ”qqzz”'), t('utan träff säger söket det'));
    ok(!(await bredare()), t('söket sticker inte ut åt sidan'));
    await p.locator('[data-test=sok-falt]').fill('nya rör'); await vanta(p, 500);
    await p.locator('[data-test=sok-grupp] button').first().click(); await vanta(p, 1300);
    ok((await main()).includes('Underhållsplan'), t('en träff leder till sin sida'));
    await p.goto(B + '#sok'); await vanta(p, 1300);
    ok((await p.locator('[data-test=sok-falt]').inputValue()) === 'nya rör', t('sökordet står kvar när man går tillbaka'));

    // Tryckytor: telefonnummer och länkar i löptext.
    await som('Birgitta Holm, ordförande');
    for (const [sida, sel] of [['ekonomi', 'main a[href^="tel:"]'], ['leverantorer', 'main a[href^="tel:"]'], ['arenden', 'main a[href^="tel:"], main a[href^="mailto:"]']]) {
      await p.goto(B + '#' + sida); await vanta(p, 1500);
      const h = await p.locator(sel).evaluateAll((l) => l.filter((x) => x.getClientRects().length).map((x) => Math.round(x.getBoundingClientRect().height)));
      ok(h.every((x) => x >= 44), t(`telefon och e-post på ${sida} är minst 44 höga (${h.join(', ') || 'inga'})`));
    }
    const ruta = await p.locator('section[aria-label=Visningsläge]').boundingBox();
    const lank = await p.locator('[data-test=visning-registrera] a').boundingBox();
    ok(lank.height >= 44 && ruta.height <= 360, t(`länken i rutan är ${Math.round(lank.height)} hög och rutan ${Math.round(ruta.height)}`));
    await p.goto(B + '#rutin'); await vanta(p, 1300);
    const s = await p.locator('[data-test=mejl-om-betalning] summary').boundingBox();
    ok(s.height >= 44, t(`raden om mejl på Rutin är ${Math.round(s.height)} hög`));

    ok(fel.length === 0, t('inga fel i konsolen ' + JSON.stringify(fel).slice(0, 300)));
    await ctx.close();
  }
  await b.close();
  console.log(`\n${n - fail} av ${n} går igenom`);
  process.exit(fail ? 1 : 0);
})();
