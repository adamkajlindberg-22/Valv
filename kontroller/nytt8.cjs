// Avstämning mot banken, beslut mellan möten, reservation, besiktningar och underlag till förvaltningsberättelsen i visningsläget.
const UT = require('./ut.cjs');
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const B = 'http://localhost:4180/?visning';
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const vanta = (p, ms = 900) => p.waitForTimeout(ms);
// Dagen i Sverige, som appen räknar den, även strax efter midnatt.
const iso = (d) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
const dagOm = (k) => iso(new Date(Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) + 'T12:00:00Z') + k * 864e5));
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
    const bredare = () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    const sma = () => p.evaluate(() => [...document.querySelectorAll('main button, main a, main select, main input:not([type=radio]):not([type=checkbox]):not(.sr-only), main summary, main label:has(input[type=radio])')]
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

    // Menyn och direktlänkarna.
    await p.goto(B + '#meny'); await vanta(p, 1500);
    let m = await main();
    ok(['Beslut mellan möten', 'Besiktningar', 'Stäm av mot banken', 'Underlag till förvaltningsberättelsen'].every((r) => m.includes(r)), t('menyn har de fyra nya sidorna'));
    for (const [id, rubrik] of [['avstamning', 'Stäm av mot banken'], ['forslag', 'Beslut mellan möten'], ['besiktningar', 'Besiktningar'], ['forvaltning', 'Underlag till förvaltnings']]) {
      await p.goto(B + '#' + id); await p.reload(); await vanta(p, 1500);
      ok((await p.locator('main h1').innerText()).replace(/\u00ad/g, '').startsWith(rubrik), t(`direktlänken till ${id} öppnar rätt sida`));
    }

    // Idag: ordföranden ser utbetalningen som avviker, ledamoten ser frågan.
    await p.goto(B + '#idag'); await vanta(p, 1500);
    m = await main();
    ok(m.includes('En utbetalning stämmer inte med de attesterade fakturorna') && m.includes('18 750 kr'), t('Idag varnar för utbetalningen som avviker'));
    await som('Johan Nilsson, ledamot');
    await p.goto(B + '#idag'); await vanta(p, 1500);
    if (await p.getByRole('button', { name: /saker? till kan vänta/ }).count()) { await p.getByRole('button', { name: /saker? till kan vänta/ }).click(); await vanta(p, 400); }
    m = await main();
    ok(m.includes('Svara på frågan: Låta Lumen Elinstallation AB laga porttelefonen'), t('Idag ber ledamoten svara på frågan'));
    ok(/Hissen i trapphus A ska besiktas senast/.test(m), t('Idag säger när hissen ska besiktas'));
    ok(m.includes('Hissen i trapphus A: en anmärkning från besiktningen är inte åtgärdad'), t('Idag påminner om anmärkningen som står kvar'));

    // ---------------- Stäm av mot banken
    await som('Anna Ek, kassör');
    await p.goto(B + '#avstamning'); await vanta(p, 1500);
    m = await main();
    ok(await p.locator('[data-test=avst-avvikelse]').count() === 1 && m.includes('Betald, men fakturan från Lindgrens Fastighetsservice (nummer 24-1187) är inte attesterad.'), t('utbetalningen till en faktura som inte är attesterad står överst'));
    ok(await p.locator('[data-test=avst-grupp]').count() === 1 && /AUTOGIRO BREDBAND FASTIGHETSNÄT, 2 utbetalningar/.test(m) && m.includes('2 374 kr'), t('två likadana utbetalningar utan faktura står som en grupp'));
    ok(/Avstämt till och med \d+ \w+ \d{4}\./.test(m), t('sidan säger hur långt avstämningen går'));
    await matt('avstämningen');
    // Förklaringen kräver text när utbetalningen avviker.
    await p.getByRole('button', { name: 'Skriv en förklaring' }).click(); await vanta(p, 400);
    await p.locator('[data-test=avst-forklara] label', { hasText: 'Annat' }).click();
    await p.getByRole('button', { name: 'Spara förklaringen' }).click(); await vanta(p, 400);
    ok(await p.locator('[data-test=avst-forklara] [role=alert]').count() === 1, t('en avvikelse går inte att förklara utan text'));
    await matt('förklaringen');
    await p.getByLabel(/^Förklaring/).fill('Betald i förväg av misstag. Fakturan är kontrollerad mot avtalet och attesteras på mötet.');
    await p.getByRole('button', { name: 'Spara förklaringen' }).click(); await vanta(p, 1300);
    ok(await p.locator('[data-test=avst-avvikelse]').count() === 0, t('den förklarade avvikelsen försvinner från listan'));
    await p.getByRole('button', { name: 'Säg vad det är' }).click(); await vanta(p, 400);
    ok(await p.locator('[data-test=avst-forklara] input[type=radio]:checked').count() === 1, t('Styrsam föreslår autogiro för en utbetalning med AUTOGIRO i texten'));
    await p.getByRole('button', { name: 'Spara förklaringen' }).click(); await vanta(p, 1300);
    m = await main();
    ok(await p.locator('[data-test=avst-grupp]').count() === 0 && await p.locator('[data-test=avst-klart]').count() === 1, t('när allt är förklarat säger sidan det'));
    await p.locator('[data-test=avst-forklarade] summary').click(); await vanta(p, 300);
    ok((await main()).includes('Betald i förväg av misstag') && (await main()).includes('Förklarat av Anna Ek'), t('förklaringen och vem som skrev den står kvar'));
    // Ett nytt kontoutdrag med semikolon, svenska belopp och en insättning.
    const csv = ['Bokföringsdag;Text;Belopp;Saldo',
      `${dagOm(-2)};BG 820-4471 NORRSTRÖM ENERGI 99303880071;-12 480,00;100 000,00`,
      `${dagOm(-2)};Insättning avgifter;45 000,00;112 480,00`,
      `${dagOm(-1)};BG 5891-2210 NORDISKA FASTIGHETSREG;-4 900,00;95 100,00`,
      `${dagOm(-1)};BANKAVGIFT;-150,00;94 950,00`].join('\r\n');
    await p.getByRole('button', { name: 'Läs in ett kontoutdrag' }).click(); await vanta(p, 400);
    await p.locator('[data-test=avst-inlasning] input[type=file]').setInputFiles({ name: 'kontoutdrag.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'latin1') });
    await vanta(p, 700);
    const forhand = (await p.locator('[data-test=avst-forhand]').innerText()).replace(/\u00a0|\u202f/g, ' ');
    ok(/Filen har 3 utbetalningar/.test(forhand) && forhand.includes('17 530 kr'), t('förhandsvisningen räknar bara utbetalningarna, inte insättningen'));
    await matt('inläsningen');
    await p.getByRole('button', { name: /Läs in och jämför/ }).click(); await vanta(p, 1500);
    m = await main();
    ok(m.includes('Bankgirot finns på Styrsams lista över bankgiron som andra föreningar har varnat för') && m.includes('fakturan från Exempelregistret AB'), t('en betalning till ett varnat bankgiro och en spärrad faktura flaggas'));
    ok(await p.locator('[data-test=avst-avvikelse]').count() === 1 && /BANKAVGIFT/.test(m), t('bankavgiften står under utan faktura och fakturan från elbolaget stämmer'));
    ok(/Stämmer med en attesterad faktura: 2 utbetalningar/.test(m), t('två utbetalningar stämmer nu med attesterade fakturor'));
    // Samma fil en gång till.
    await p.getByRole('button', { name: 'Läs in ett kontoutdrag' }).click(); await vanta(p, 400);
    await p.locator('[data-test=avst-inlasning] input[type=file]').setInputFiles({ name: 'kontoutdrag.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'latin1') });
    await vanta(p, 600);
    await p.getByRole('button', { name: /Läs in och jämför/ }).click(); await vanta(p, 1300);
    ok((await p.locator('body').innerText()).includes('redan inlästa'), t('samma kontoutdrag läses inte in två gånger'));
    await p.getByRole('button', { name: 'Avbryt' }).click(); await vanta(p, 500);
    // En fil som inte är ett kontoutdrag.
    await p.getByRole('button', { name: 'Läs in ett kontoutdrag' }).click(); await vanta(p, 400);
    await p.locator('[data-test=avst-inlasning] input[type=file]').setInputFiles({ name: 'brev.txt', mimeType: 'text/plain', buffer: Buffer.from('Hej styrelsen') });
    await vanta(p, 600);
    ok(await p.locator('[data-test=avst-inlasning] [role=alert]').count() === 1, t('en fil som inte är ett kontoutdrag ger ett tydligt fel'));
    // Länken från Fakturor.
    await p.goto(B + '#ekonomi'); await vanta(p, 1500);
    await p.getByRole('tab', { name: /betala/i }).click().catch(() => {}); await vanta(p, 500);
    ok(await p.locator('[data-test=betala-stam-av]').count() === 1, t('fliken Att betala länkar till avstämningen'));

    // Kontrollrapporten har avstämningen.
    await p.goto(B + '#kontroll'); await vanta(p, 2000); { const alla = p.getByRole('button', { name: 'Visa alla avsnitt' }); if (await alla.count()) { await alla.first().click(); await p.waitForTimeout(300); } }
    const kb = (await p.locator('[data-test=k-bank]').innerText()).replace(/\u00a0|\u202f/g, ' ');
    ok(/8 utbetalningar på sammanlagt/.test(kb) && kb.includes('2 utbetalningar avvek') && kb.includes('Styrelsens förklaring, av Anna Ek') && kb.includes('Ingen i styrelsen har förklarat den.'), t('kontrollrapporten visar avstämningen med avvikelser och förklaringar'));
    ok((await p.locator('[data-test=k-beslut]').innerText()).includes('Förlänga avtalet om snöröjning') && (await p.locator('[data-test=k-beslut]').innerText()).includes('Inte anmält i något protokoll än.'), t('kontrollrapporten visar beslutet mellan möten'));
    ok((await p.locator('[data-test=k-sammanfattning]').innerText()).includes('utbetalningar från föreningens konto'), t('sammanfattningen till medlemmarna nämner avstämningen'));

    // Revisorn läser men ändrar inte.
    await som('Gunnar Berglund, revisor');
    await p.goto(B + '#avstamning'); await vanta(p, 1500);
    ok((await main()).includes('Inlästa kontoutdrag') && await p.getByRole('button', { name: /Läs in ett kontoutdrag|Skriv en förklaring|Säg vad det är/ }).count() === 0, t('revisorn ser avstämningen men kan inte ändra'));

    // ---------------- Beslut mellan möten
    await som('Per Åström, suppleant');
    await p.goto(B + '#forslag'); await vanta(p, 1500);
    ok((await main()).includes('porttelefonen') && await p.locator('[data-test=forslag-svara]').count() === 0 && await p.getByRole('button', { name: 'Ställ en fråga till styrelsen' }).count() === 0, t('suppleanten ser frågan men svarar inte'));
    await som('Erik Sandberg, sekreterare');
    await p.goto(B + '#forslag'); await vanta(p, 1500);
    ok(await p.locator('[data-test=forslag-svara]').count() === 1, t('den som inte har svarat får svarsrutan direkt'));
    await matt('frågan');
    await p.locator('[data-test=forslag-svara] label', { hasText: 'Jäv, deltar inte' }).click(); await vanta(p, 200);
    await p.getByLabel('Kommentar, om du vill').fill('Min bror äger firman.');
    await p.getByRole('button', { name: 'Skicka svaret' }).click(); await vanta(p, 1300);
    m = await main();
    ok(/Erik Sandberg \(du\):\s*Jäv, deltar inte/.test(m) && await p.locator('[data-test=forslag-oppna] [data-test=forslag-kort]').count() === 1, t('ett svar med jäv sparas och frågan är fortfarande öppen'));
    await som('Johan Nilsson, ledamot');
    await p.goto(B + '#forslag'); await vanta(p, 1500);
    await p.locator('[data-test=forslag-svara] label', { hasText: /^Ja$/ }).click(); await vanta(p, 200);
    await p.getByRole('button', { name: 'Skicka svaret' }).click(); await vanta(p, 1300);
    m = await main();
    ok(await p.locator('[data-test=forslag-oppna]').count() === 0 && (await p.locator('[data-test=forslag-beslutade]').innerText()).includes('porttelefonen'), t('när alla har svarat och ingen har sagt nej blir det ett beslut'));
    await p.goto(B + '#beslut'); await vanta(p, 1500);
    m = await main();
    ok(m.includes('Låta Lumen Elinstallation AB laga porttelefonen') && m.includes('Beslutat mellan möten. Alla ordinarie ledamöter svarade, och ingen sa nej.'), t('beslutet står under Beslut att följa upp med Johan som ansvarig'));
    // En ny fråga, och ett nej flyttar den till mötet.
    await som('Birgitta Holm, ordförande');
    await p.goto(B + '#forslag'); await vanta(p, 1500);
    await p.getByRole('button', { name: 'Ställ en fråga till styrelsen' }).click(); await vanta(p, 500);
    await p.getByRole('button', { name: 'Ställ frågan' }).click(); await vanta(p, 300);
    ok(await p.locator('[data-test=forslag-form] [role=alert]').count() === 1, t('en tom fråga sparas inte'));
    await matt('formuläret för en fråga');
    await p.getByLabel(/^Vad styrelsen ska besluta/).fill('Köpa en ny gräsklippare för högst 6 000 kr');
    await p.getByRole('button', { name: 'Ställ frågan' }).click(); await vanta(p, 1300);
    m = await main();
    ok(m.includes('Köpa en ny gräsklippare') && /Birgitta Holm \(du\):\s*Ja/.test(m), t('den som frågar räknas som ja'));
    await p.locator('[data-test=forslag-kort] details.mer > summary').first().click(); await vanta(p, 200);
    ok(await p.getByRole('link', { name: 'Mejla frågan till styrelsen' }).count() >= 1 || await p.getByRole('button', { name: 'Mejla frågan till styrelsen' }).count() >= 1, t('frågan går att mejla från egen e-post'));
    await som('Anna Ek, kassör');
    await p.goto(B + '#forslag'); await vanta(p, 1500);
    await p.locator('[data-test=forslag-svara] label', { hasText: /^Nej$/ }).click(); await vanta(p, 200);
    ok((await p.locator('[data-test=forslag-svara]').innerText()).includes('Ett nej flyttar frågan till nästa möte'), t('den som väljer nej får veta vad som händer'));
    await p.getByRole('button', { name: 'Skicka svaret' }).click(); await vanta(p, 1300);
    ok((await p.locator('[data-test=forslag-till-mote]').innerText()).includes('gräsklippare') && (await p.locator('[data-test=forslag-till-mote]').innerText()).includes('Anna Ek svarade nej'), t('ett nej flyttar frågan till nästa möte'));
    // Dagordningen för ett nytt möte föreslår punkterna.
    await p.goto(B + '#moten'); await vanta(p, 1500);
    await p.getByRole('button', { name: 'Bestäm ett möte' }).click(); await vanta(p, 700);
    const punkter = await p.locator('[data-test=mote-punkt] textarea').evaluateAll((l) => l.map((x) => x.value));
    ok(punkter.includes('Anmälan av beslut mellan möten') && punkter.some((x) => x.startsWith('Fråga från tiden mellan mötena: Köpa en ny gräsklippare')), t('dagordningen föreslår anmälan av besluten och frågan som fick ett nej'));
    ok(punkter.indexOf('Anmälan av beslut mellan möten') === 4 && punkter.indexOf('Ekonomi') > 4, t('anmälan står efter föregående protokoll'));

    // ---------------- Protokollet: anmälan och reservation
    await som('Erik Sandberg, sekreterare');
    await p.goto(B + '#protokoll'); await vanta(p, 1500);
    await p.getByRole('button', { name: /Fortsätt skriva/ }).click(); await vanta(p, 900);
    ok((await p.locator('[data-test=protokoll-anmal]').innerText()).startsWith('2 beslut har fattats mellan mötena'), t('utkastet säger att två beslut ska anmälas'));
    await p.getByRole('button', { name: 'Lägg till punkten i protokollet' }).click(); await vanta(p, 500);
    const rubriker = await p.locator('[data-test=protokoll-punkt] input').evaluateAll((l) => l.map((x) => x.value));
    const texter = await p.locator('[data-test=protokoll-punkt] textarea').evaluateAll((l) => l.map((x) => x.value));
    ok(rubriker.includes('Anmälan av beslut mellan möten') && texter.some((x) => x.includes('Förlänga avtalet om snöröjning') && x.includes('porttelefonen') && x.includes('Deltog inte på grund av jäv: Erik Sandberg') && x.includes('ingen har sagt nej')) && await p.locator('[data-test=protokoll-anmal]').count() === 0, t('punkten läggs till med båda besluten'));
    await p.getByRole('button', { name: /Någon reserverar sig/ }).first().click(); await vanta(p, 300);
    ok(await p.locator('[data-test=protokoll-reservation]').count() === 1, t('en reservation går att lägga till på ett beslut'));
    await p.getByLabel('Vem som reserverar sig').selectOption({ label: 'Anna Ek' });
    await p.getByLabel('Skäl, om ledamoten vill ange det').fill('Låset bör bytas av låssmed, inte av oss själva.');
    await matt('protokollet med reservation');
    await p.getByRole('button', { name: 'Protokollet är klart' }).click(); await vanta(p, 400);
    await p.getByRole('button', { name: 'Ja, protokollet är klart' }).click(); await vanta(p, 1500);
    await p.goto(B + '#beslut'); await vanta(p, 1500);
    ok((await p.locator('[data-test=beslut-reservation]').first().innerText()).includes('Anna Ek reserverade sig mot beslutet. Skäl: Låset bör bytas av låssmed'), t('reservationen står vid beslutet'));
    await p.goto(B + '#forslag'); await vanta(p, 1500);
    m = await main();
    ok((m.match(/Anmält i protokollet\./g) || []).length === 2 && !m.includes('Ska anmälas'), t('båda besluten är anmälda i protokollet'));
    await p.goto(B + '#kontroll'); await vanta(p, 2000); { const alla = p.getByRole('button', { name: 'Visa alla avsnitt' }); if (await alla.count()) { await alla.first().click(); await p.waitForTimeout(300); } }
    const kbes = await p.locator('[data-test=k-beslut]').innerText();
    ok(kbes.includes('Anna Ek reserverade sig mot beslutet') && kbes.includes('Anmält i ett protokoll.'), t('kontrollrapporten visar reservationen och anmälan'));

    // ---------------- Besiktningar
    await som('Johan Nilsson, ledamot');
    await p.goto(B + '#besiktningar'); await vanta(p, 1500);
    m = await main();
    ok(m.includes('Ska åtgärdas: en anmärkning') && m.includes('Nödbelysningen i hisskorgen fungerar inte'), t('den öppna anmärkningen står överst'));
    ok(await p.locator('[data-test=besiktning-rad]').count() === 4 && (await p.locator('[data-test=besiktning-rad]').evaluateAll((r) => r.map((x) => x.querySelector('.font-bold').textContent)).then((n) => n.indexOf('Hissen i trapphus A') === 0 && n.indexOf('Energideklarationen') === 3)), t('de senaste besiktningarna står i den ordning de ska göras'));
    ok(await p.getByRole('button', { name: /Öppna intyget/ }).count() === 1, t('energideklarationen har sitt intyg'));
    await matt('besiktningarna');
    await p.getByRole('button', { name: /Det är åtgärdat/ }).click(); await vanta(p, 300);
    await p.getByLabel(/^Vad som gjordes/).fill('Lampan bytt av hissfirman');
    await p.getByRole('button', { name: 'Märk som åtgärdad' }).click(); await vanta(p, 1300);
    m = await main();
    ok(!m.includes('Ska åtgärdas') && m.includes('Lampan bytt av hissfirman'), t('en åtgärdad anmärkning flyttas till besiktningen'));
    await p.getByRole('button', { name: /Ny besiktning är gjord\s*: Hissen/ }).click(); await vanta(p, 500);
    ok(await p.getByLabel('Vad som besiktades').inputValue() === 'Hissen i trapphus A' && await p.getByLabel('Vilken besiktning').inputValue() === 'hiss', t('en ny besiktning börjar från den förra'));
    await p.getByLabel('Besiktningen gjordes').fill(dagOm(0)); await vanta(p, 150);
    // Hissen besiktas varje år: samma dag nästa år. Från skottdagen blir det den 28 februari.
    const om1 = `${Number(dagOm(0).slice(0, 4)) + 1}${dagOm(0).slice(4).replace('-02-29', '-02-28')}`;
    ok(await p.getByLabel(/^Nästa besiktning senast/).inputValue() === om1, t('nästa dag följer dagen för besiktningen, med det vanliga intervallet'));
    await p.getByLabel(/^Anmärkningar/).count().then((c) => ok(c === 0, t('anmärkningar visas inte när besiktningen är utan anmärkning')));
    await p.locator('[data-test=besiktning-form] label', { hasText: 'Med anmärkningar' }).click(); await vanta(p, 200);
    await p.getByLabel(/^Anmärkningar/).fill('Dörren stänger för hårt\nSkylten i maskinrummet är oläslig');
    await matt('formuläret för en besiktning');
    await p.getByRole('button', { name: 'Spara besiktningen' }).click(); await vanta(p, 1400);
    m = await main(); 
    ok(m.includes('Ska åtgärdas: 2 anmärkningar') && m.includes('Äldre besiktningar: 1') && await p.locator('[data-test=besiktning-rad]').count() - await p.locator('[data-test=besiktning-aldre] [data-test=besiktning-rad]').count() === 4, t('den nya besiktningen ersätter den gamla och anmärkningarna står överst'));
    // Fel: dag i framtiden.
    await p.getByRole('button', { name: 'Lägg till en besiktning' }).click(); await vanta(p, 500);
    await p.getByLabel('Besiktningen gjordes').fill(dagOm(5));
    await p.getByRole('button', { name: 'Spara besiktningen' }).click(); await vanta(p, 400);
    ok(await p.locator('[data-test=besiktning-form] [role=alert]').count() === 1, t('en besiktning i framtiden sparas inte'));
    await p.getByRole('button', { name: 'Avbryt' }).click(); await vanta(p, 500);
    await som('Gunnar Berglund, revisor');
    await p.goto(B + '#besiktningar'); await vanta(p, 1500);
    ok((await main()).includes('Senaste besiktningarna') && await p.getByRole('button', { name: /Lägg till en besiktning|Det är åtgärdat|Ändra|Ny besiktning är gjord/ }).count() === 0, t('revisorn ser besiktningarna men kan inte ändra'));

    // ---------------- Underlag till förvaltningsberättelsen
    await p.goto(B + '#forvaltning'); await vanta(p, 2200); { const alla = p.getByRole('button', { name: 'Visa alla avsnitt' }); if (await alla.count()) { await alla.first().click(); await p.waitForTimeout(300); } }
    await p.locator('main').getByLabel(/^Period/).selectOption({ index: 1 }); await vanta(p, 500);
    m = await main();
    ok(['Styrelse och revisor', 'Sammanträden och stämma', 'Styrelsens beslut', 'Underhåll', 'Besiktningar', 'Lån och avgifter', 'Kontroll av fakturor och betalningar', 'Det här får ni lägga till själva'].every((r) => m.includes(r)), t('underlaget har alla avsnitt'));
    // Exemplets händelser ligger några veckor bakåt. I januari hör de därför till förra årets underlag.
    await p.locator('main').getByLabel(/^Period/).selectOption({ index: 0 }); await vanta(p, 500); m += await main();
    ok(m.includes('Birgitta Holm, ordförande') && m.includes('Gunnar Berglund, revisor') && /Karin Wiklund, kassör, till \d+ \w+ \d{4}/.test(m), t('styrelsen står med dem som har lämnat under året'));
    ok(/mellan möten: Förlänga avtalet om snöröjning/.test(m) && m.includes('Reservation av Anna Ek.'), t('besluten mellan möten och reservationen kommer med'));
    ok(/utbetalningar från föreningens konto har jämförts/.test(m) && /Hiss, Hissen i trapphus A: /.test(m), t('avstämningen och besiktningen kommer med'));
    ok(/Lånen är sammanlagt 16 500 000 kr enligt/.test(m.replace(/\u00a0/g, ' ')) && /Stamlånet, Exempelbanken: 8 400 000 kr, ränta 3,12 procent, bunden till/.test(m.replace(/\u00a0/g, ' ')), t('lånen kommer med i underlaget'));
    await p.locator('main').getByLabel(/^Period/).selectOption({ index: 1 }); await vanta(p, 500);
    ok(m.includes('Siffrorna i årsredovisningen kommer ur bokföringen'), t('sidan säger att siffrorna kommer ur bokföringen'));
    await matt('underlaget');
    await p.locator('main').getByLabel(/^Period/).selectOption('egen'); await vanta(p, 400);
    ok(await p.getByLabel('Första dagen').count() === 1 && await p.getByLabel('Sista dagen').count() === 1, t('ett annat räkenskapsår går att välja'));
    await p.getByLabel('Första dagen').fill(dagOm(-10)); await p.getByLabel('Sista dagen').fill(dagOm(-20)); await vanta(p, 400);
    ok(await p.locator('main [role=alert]').count() === 1, t('en period som slutar före den börjar ger ett fel'));
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await p.locator('main').getByLabel(/^Period/).selectOption({ index: 1 }); await vanta(p, 500);
    await p.getByRole('button', { name: 'Kopiera underlaget' }).click(); await vanta(p, 600);
    const klipp = await p.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    ok(klipp.startsWith('Underlag till förvaltningsberättelsen, Brf Linden') && klipp.includes('\nStyrelsens beslut\n– '), t('underlaget kopieras som ren text'));

    // ---------------- Sök
    await p.goto(B + '#sok'); await vanta(p, 1500);
    await p.locator('[data-test=sok-falt]').fill('porttelefonen'); await vanta(p, 600);
    let g = await p.locator('[data-test=sok-grupp] h2').allInnerTexts();
    ok(g.some((x) => x.startsWith('Beslut mellan möten')), t('sök hittar frågan mellan möten'));
    await p.locator('[data-test=sok-falt]').fill('hisskorgen'); await vanta(p, 600);
    g = await p.locator('[data-test=sok-grupp] h2').allInnerTexts();
    ok(g.some((x) => x.startsWith('Besiktningar')), t('sök hittar en anmärkning från besiktningen'));
    await p.locator('[data-test=sok-falt]').fill('bankavgift'); await vanta(p, 600);
    g = await p.locator('[data-test=sok-grupp] h2').allInnerTexts();
    ok(g.some((x) => x.startsWith('Utbetalningar från banken')), t('sök hittar en utbetalning'));

    ok(fel.length === 0, t(`inga fel i konsolen ${JSON.stringify(fel.slice(0, 3))}`));
    await ctx.close();
  }
  await b.close();
  console.log(`\n${n - fail} av ${n} kontroller gick igenom.`);
  process.exit(fail ? 1 : 0);
})();
