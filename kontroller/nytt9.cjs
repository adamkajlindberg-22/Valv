// Svar på kallelsen, handlingar till punkterna, egna anteckningar och händelseloggen på ärenden i visningsläget.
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
    const idagAllt = async () => { await p.goto(B + '#idag'); await vanta(p, 1300); const fler = p.getByRole('button', { name: /kan vänta/ }); if (await fler.count()) { await fler.first().click(); await vanta(p, 400); } return main(); };
    const mote = () => p.locator('[data-test=mote]').first();
    const svar = async () => (await mote().locator('[data-test=mote-svarslista]').innerText()).replace(/\s+/g, ' ');
    await ctx.addInitScript(() => { window.print = () => {}; });

    // ---------------------------------------------------------------- styrelsemötet som ordföranden
    await p.goto(B + '#moten'); await vanta(p, 1500);
    let s = await svar();
    ok(s.includes('Kommer: Anna Ek och Per Åström, suppleant.'), t('listan säger vilka som kommer, och vem som är suppleant: ' + s.slice(0, 80)));
    ok(s.includes('Kan inte: Leila Haddad (Bortrest den veckan).'), t('listan säger vem som inte kan, med hälsningen'));
    ok(s.includes('Har inte svarat: Birgitta Holm, Erik Sandberg och Johan Nilsson.'), t('listan säger vilka ordinarie som inte har svarat'));
    let bf = await mote().locator('[data-test=mote-beslutsfort]').innerText();
    ok(bf.startsWith('Än så länge har två sagt att de kommer.') && bf.includes('minst tre, om inte stadgarna kräver fler'), t('texten säger hur många som har svarat ja och vad som krävs'));
    ok(await mote().locator('[data-test=handling]').count() === 2, t('två handlingar ligger vid sina punkter'));
    ok((await mote().locator('[data-test=anteckning]').innerText()).includes('Fråga Anna om elkostnaden i november.'), t('ordföranden ser sin egen anteckning'));
    const ol = await mote().locator('[data-test=dagordning] > li').allInnerTexts();
    ok(ol.length === 13 && ol[8].includes('Städning och fastighetsskötsel, Lindgrens') && ol[9].includes('höja årsavgiften med 3 procent'), t('handlingarna står under rätt punkt'));
    await matt('Styrelsemöten');

    await mote().getByRole('button', { name: 'Jag kommer', exact: true }).click(); await vanta(p, 900);
    s = await svar();
    ok((await mote().innerText()).includes('Du har svarat att du kommer') && /Kommer: [^.]*Birgitta Holm/.test(s), t('svaret Jag kommer syns direkt'));
    bf = await mote().locator('[data-test=mote-beslutsfort]').innerText();
    ok(bf.startsWith('Tre har sagt att de kommer, räknat med suppleant som går in. Det räcker för att mötet ska vara beslutsfört.'), t('med tre ja, varav en suppleant som går in, räcker det'));
    await mote().getByRole('button', { name: 'Ändra svaret' }).click(); await vanta(p, 300);
    await mote().getByRole('button', { name: 'Jag kan inte komma' }).click(); await vanta(p, 300);
    await mote().getByLabel(/^Hälsning till styrelsen/).fill('Sjuk.');
    await mote().getByRole('button', { name: 'Svara att jag inte kan komma' }).click(); await vanta(p, 900);
    s = await svar();
    ok((await mote().innerText()).includes('Du har svarat att du inte kan komma') && /Kan inte: [^.]*Birgitta Holm \(Sjuk\)/.test(s), t('svaret går att ändra, och hälsningen syns'));
    ok((await mote().locator('[data-test=mote-beslutsfort]').innerText()).startsWith('Än så länge har två sagt att de kommer.'), t('räkningen följer det ändrade svaret'));

    // En handling vid en punkt
    await mote().getByRole('button', { name: 'Lägg till en handling' }).click(); await vanta(p, 300);
    let form = mote().locator('[data-test=handling-form]');
    await form.getByRole('button', { name: 'Lägg till handlingen' }).click(); await vanta(p, 400);
    ok((await p.locator('body').innerText()).includes('Välj ett dokument eller skriv en kort text.'), t('en tom handling stoppas med en förklaring'));
    await form.getByLabel('Punkt på dagordningen').selectOption({ label: '5. Ekonomi' });
    await form.getByLabel(/^Dokument/).selectOption({ index: 1 });
    await form.getByLabel(/^Kort text/).fill('Läs sidan två före mötet.');
    await matt('Handlingens formulär');
    await form.getByRole('button', { name: 'Lägg till handlingen' }).click(); await vanta(p, 900);
    ok(await mote().locator('[data-test=handling]').count() === 3, t('handlingen lades till'));
    ok((await mote().locator('[data-test=dagordning] > li').nth(4).innerText()).includes('Läs sidan två före mötet.'), t('handlingen står under Ekonomi'));
    await mote().locator('[data-test=dagordning] > li').nth(4).getByRole('button', { name: /^Ta bort/ }).click(); await vanta(p, 900);
    ok(await mote().locator('[data-test=handling]').count() === 2, t('handlingen går att ta bort'));

    // Egen anteckning
    await mote().getByRole('button', { name: 'Skriv en egen anteckning' }).click(); await vanta(p, 300);
    form = mote().locator('[data-test=anteckning-form]');
    ok((await form.innerText()).includes('Bara du ser anteckningen.'), t('formuläret säger att bara du ser anteckningen'));
    await form.getByLabel('Punkt på dagordningen').selectOption({ label: '1. Mötets öppnande' });
    await form.getByLabel(/^Anteckning/).fill('Hälsa Per välkommen.');
    await form.getByRole('button', { name: 'Spara anteckningen' }).click(); await vanta(p, 900);
    ok(await mote().locator('[data-test=anteckning]').count() === 2, t('anteckningen sparades vid sin punkt'));
    await mote().locator('[data-test=dagordning] > li').nth(4).getByRole('button', { name: /^Ändra/ }).click(); await vanta(p, 300);
    form = mote().locator('[data-test=anteckning-form]');
    ok(await form.getByLabel(/^Anteckning/).inputValue() === 'Fråga Anna om elkostnaden i november.', t('Ändra öppnar anteckningen som den står'));
    await form.getByLabel(/^Anteckning/).fill('');
    await form.getByRole('button', { name: 'Spara anteckningen' }).click(); await vanta(p, 900);
    ok(await mote().locator('[data-test=anteckning]').count() === 1, t('en tömd anteckning tas bort'));

    // Kallelsen nämner handlingarna men inte anteckningen
    await mote().getByRole('button', { name: 'Skicka kallelsen' }).click(); await vanta(p, 400);
    const k = await mote().locator('[data-test=kallelse]').innerText();
    ok(k.includes('Handlingar') && k.includes('Punkt 9: Städning och fastighetsskötsel, Lindgrens (dokument i Styrsam)') && k.includes('Punkt 10: Förslaget är att höja årsavgiften'), t('kallelsen räknar upp handlingarna'));
    ok(k.includes('Svara i Styrsam under Styrelsemöten om du kommer eller inte.') && !k.includes('Hälsa Per välkommen'), t('kallelsen ber om svar och innehåller inte den egna anteckningen'));
    await mote().getByRole('button', { name: 'Kallelsen är skickad' }).click(); await vanta(p, 900);

    // ---------------------------------------------------------------- en ledamot som inte har svarat
    await som('Johan Nilsson, ledamot');
    let m = await idagAllt();
    ok(m.includes('Svara om du kommer på styrelsemötet'), t('Idag påminner den som inte har svarat på kallelsen'));
    await p.goto(B + '#moten'); await vanta(p, 1400);
    ok(await mote().locator('[data-test=anteckning]').count() === 0 && !(await main()).includes('Hälsa Per välkommen'), t('en annan ledamot ser inte ordförandens anteckning'));
    ok(/Kan inte: [^.]*Birgitta Holm \(Sjuk\)/.test(await svar()), t('ledamoten ser ordförandens svar'));
    await mote().getByRole('button', { name: 'Jag kommer', exact: true }).click(); await vanta(p, 900);
    m = await idagAllt();
    ok(!m.includes('Svara om du kommer på styrelsemötet'), t('påminnelsen försvinner när ledamoten har svarat'));

    // ---------------------------------------------------------------- suppleanten och revisorn
    await som('Per Åström, suppleant');
    await p.goto(B + '#moten'); await vanta(p, 1400);
    ok((await mote().innerText()).includes('Du har svarat att du kommer'), t('suppleanten ser sitt eget svar'));
    await som('Gunnar Berglund, revisor');
    await p.goto(B + '#moten'); await vanta(p, 1400);
    m = await mote().innerText();
    ok(m.includes('Vilka kommer') && await mote().locator('[data-test=handling]').count() === 2, t('revisorn ser svaren och handlingarna'));
    ok(await mote().getByRole('button', { name: /Jag kommer|Jag kan inte komma|Lägg till en handling|Skriv en egen anteckning|^Ta bort/ }).count() === 0 && await mote().locator('[data-test=anteckning]').count() === 0,
      t('revisorn kan inte svara, lägga till eller ta bort, och ser inga anteckningar'));

    // ---------------------------------------------------------------- mötet flyttas: svaren nollställs
    await som('Birgitta Holm, ordförande');
    await p.goto(B + '#moten'); await vanta(p, 1400);
    await mote().getByRole('button', { name: 'Ändra mötet' }).click(); await vanta(p, 400);
    await p.getByLabel('Dag', { exact: true }).fill(dagOm(1));
    await p.getByRole('button', { name: 'Spara ändringarna' }).click(); await vanta(p, 1200);
    s = await svar();
    ok(!s.includes('Kommer:') && s.includes('Har inte svarat: Birgitta Holm, Erik Sandberg, Anna Ek, Johan Nilsson och Leila Haddad.'), t('när mötet flyttas nollställs svaren: ' + s.slice(0, 90)));
    ok(await mote().locator('[data-test=handling]').count() === 2 && await mote().locator('[data-test=anteckning]').count() === 1, t('handlingar och anteckningar står kvar när mötet flyttas'));
    await mote().getByRole('button', { name: 'Skicka kallelsen' }).click(); await vanta(p, 400);
    await mote().getByRole('button', { name: 'Kallelsen är skickad' }).click(); await vanta(p, 900);
    m = await idagAllt();
    ok(m.includes('För få har svarat att de kommer på mötet') && m.includes('Har inte svarat: Birgitta Holm, Erik Sandberg, Anna Ek, Johan Nilsson och Leila Haddad.'), t('Idag varnar ordföranden när för få har svarat och mötet är nära'));
    ok(m.includes('Svara om du kommer på styrelsemötet'), t('ordföranden påminns också om sitt eget svar'));

    // ---------------------------------------------------------------- protokollet visar handlingar och anteckning
    await p.goto(B + '#moten'); await vanta(p, 1400);
    await p.getByRole('button', { name: 'Bestäm ett möte till' }).click(); await vanta(p, 500);
    await p.getByLabel('Dag', { exact: true }).fill(dagOm(0));
    await p.getByLabel('Klockan').fill('23:59');
    await p.getByRole('button', { name: 'Spara mötet' }).click(); await vanta(p, 1200);
    await mote().getByRole('button', { name: 'Skriv en egen anteckning' }).click(); await vanta(p, 300);
    form = mote().locator('[data-test=anteckning-form]');
    await form.getByLabel(/^Anteckning/).fill('Tacka Leila för arbetet med gården.');
    await form.getByRole('button', { name: 'Spara anteckningen' }).click(); await vanta(p, 900);
    await mote().getByRole('button', { name: 'Jag kan inte komma' }).click(); await vanta(p, 300);
    await mote().getByRole('button', { name: 'Svara att jag inte kan komma' }).click(); await vanta(p, 900);
    await mote().getByRole('button', { name: 'Skriv protokollet' }).click(); await vanta(p, 1600);
    const stod = p.locator('[data-test=protokoll-stod]');
    ok(await stod.count() === 1 && (await stod.first().innerText()).includes('Tacka Leila för arbetet med gården.'), t('protokollet visar den egna anteckningen vid punkten'));
    const med = await p.evaluate(() => [...document.querySelectorAll('main input[type=checkbox]')].filter((e) => e.checked).map((e) => e.closest('label')?.innerText.trim() ?? ''));
    ok(med.length === 4 && !med.some((x) => x.includes('Birgitta Holm')), t('protokollet föreslår närvaro efter svaren: ' + med.join(', ').slice(0, 90)));

    // ---------------------------------------------------------------- händelseloggen på ärenden
    await p.goto(B + '#arenden'); await vanta(p, 1500);
    ok(await p.locator('[data-test=handelse]').count() === 2 && (await main()).includes('Skrivet av Johan Nilsson.'), t('felanmälan har två rader i händelseloggen, med vem som skrev'));
    ok((await p.locator('main').innerText()).includes('Besök'), t('raden säger vad som hände'));
    await matt('Ärenden');
    const forsta = p.locator('main ul.ark > li').first();
    await forsta.locator('details.mer > summary').click(); await vanta(p, 200);
    await forsta.getByRole('button', { name: /^Skriv i händelseloggen/ }).click(); await vanta(p, 300);
    form = forsta.locator('[data-test=handelse-form]');
    ok((await form.innerText()).includes('En rad går inte att ändra eller ta bort i efterhand.'), t('formuläret säger att raden inte går att ändra'));
    await form.getByRole('button', { name: 'Spara händelsen' }).click(); await vanta(p, 300);
    ok((await form.innerText()).includes('Skriv vad som hände.'), t('en tom händelse stoppas'));
    await form.getByLabel('Dag då det hände').fill(dagOm(1));
    await form.getByLabel(/^Vad som sades eller gjordes/).fill('Ringde Karin Andersson och bad om hyresavtalet.');
    await form.getByRole('button', { name: 'Spara händelsen' }).click(); await vanta(p, 300);
    ok((await form.innerText()).includes('Den kan inte ligga i framtiden.'), t('en händelse i morgon stoppas'));
    await form.getByLabel('Dag då det hände').fill(dagOm(-1));
    await form.locator('select').first().selectOption({ label: 'Samtal' });
    await matt('Händelsens formulär');
    await form.getByRole('button', { name: 'Spara händelsen' }).click(); await vanta(p, 1100);
    ok(await p.locator('[data-test=handelse]').count() === 3 && (await forsta.innerText()).includes('Samtal. Skrivet av Birgitta Holm.'), t('händelsen står i loggen med dag, slag och vem som skrev'));
    ok(await forsta.locator('[data-test=handelse] button').count() === 0, t('en rad i loggen har ingen knapp för att ändra eller ta bort'));
    const [flik] = await Promise.all([ctx.waitForEvent('page'), forsta.getByRole('button', { name: /^Skriv ut händelseloggen/ }).click()]);
    await flik.waitForTimeout(500);
    const ut = await flik.locator('body').innerText();
    ok(ut.includes('Händelselogg') && ut.includes('Ringde Karin Andersson och bad om hyresavtalet.') && ut.includes('går inte att ändra eller ta bort i efterhand'), t('utskriften har ärendet, raderna och en mening om att de inte går att ändra'));
    await flik.close();

    // Ett ärende som styrelsen lägger upp själv
    await p.getByRole('button', { name: 'Lägg upp ett ärende själv' }).click(); await vanta(p, 300);
    form = p.locator('[data-test=nytt-arende]');
    await form.getByRole('button', { name: 'Lägg upp ärendet' }).click(); await vanta(p, 300);
    ok((await form.innerText()).includes('Skriv kort vad ärendet gäller.'), t('ett ärende utan rubrik stoppas'));
    await form.getByLabel(/^Vad ärendet gäller/).fill('Hög musik på nätterna i trapphus B');
    await form.getByLabel(/^Vad som sades/).fill('Grannen ringde och sa att det har pågått i tre veckor.');
    await form.getByLabel(/^Vem det kom från/).fill('Lo Lind');
    await matt('Formuläret för ett eget ärende');
    await form.getByRole('button', { name: 'Lägg upp ärendet' }).click(); await vanta(p, 1200);
    m = await main();
    ok(m.includes('Hög musik på nätterna i trapphus B') && m.includes('Störning.') && m.includes('Lo Lind'), t('ärendet står i listan med slag och vem det kom från'));
    await p.goto(B + '#sok'); await vanta(p, 1200);

    await som('Gunnar Berglund, revisor');
    await p.goto(B + '#arenden'); await vanta(p, 1400);
    ok(await p.locator('[data-test=handelse]').count() === 3, t('revisorn läser händelseloggen'));
    ok(await p.getByRole('button', { name: /Skriv i händelseloggen|Lägg upp ett ärende själv/ }).count() === 0, t('revisorn kan inte skriva i loggen eller lägga upp ärenden'));

    ok(fel.length === 0, t(`inga fel i konsolen ${JSON.stringify(fel.slice(0, 3))}`));
    await ctx.close();
  }
  await b.close();
  console.log(`\n${n - fail} av ${n} kontroller gick igenom.`);
  process.exit(fail ? 1 : 0);
})();
