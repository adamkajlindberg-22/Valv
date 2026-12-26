// Den som använder tangentbord eller skärmläsare är alltid kvar där något hände: sidbyten, knappar som försvinner,
// flikens namn i webbläsaren. Körs med tangentbordet i visningsläget.
const { chromium } = require('playwright');
const B = (process.env.APP_ADRESS || 'http://localhost:4180/') + '?visning';
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
(async () => {
  const b = await chromium.launch();
  for (const bredd of [390, 1280]) {
    const p = await (await b.newContext({ viewport: { width: bredd, height: 900 }, locale: 'sv-SE', timezoneId: 'Europe/Stockholm' })).newPage();
    const fel = []; p.on('console', (m) => m.type() === 'error' && fel.push(m.text())); p.on('pageerror', (e) => fel.push(e.message));
    const nu = () => p.evaluate(() => { const a = document.activeElement; return a === document.body ? 'BORTA' : a.tagName + ': ' + (a.innerText || '').replace(/\s+/g, ' ').slice(0, 60) });
    const sida = async (s) => { await p.goto('about:blank'); await p.goto(B + '#' + s); await p.waitForSelector('main h1'); await p.waitForTimeout(900) };
    const tryck = async (namn, ms = 1300) => { const k = p.locator('main').getByRole('button', { name: namn }).first(); await k.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(ms) };

    await sida('idag');
    ok(await nu() === 'BORTA', `när appen öppnas flyttas inget fokus (${bredd})`);
    ok(await p.title() === 'Idag · Styrsam', `fliken heter Idag (${bredd})`);
    await tryck(/^Se dagordningen/);
    ok(await nu() === 'H1: Styrelsemöten', `sidbyte: fokus på rubriken, ${await nu()} (${bredd})`);
    ok(await p.title() === 'Styrelsemöten · Styrsam', `fliken heter som sidan, ${await p.title()} (${bredd})`);
    ok(await p.evaluate(() => scrollY) === 0, `sidan börjar uppifrån (${bredd})`);
    await p.goBack(); await p.waitForTimeout(1200);
    ok(/^H1: Hej /.test(await nu()) && await p.title() === 'Idag · Styrsam', `bakåtknappen: fokus på rubriken, ${await nu()} (${bredd})`);

    await sida('moten');
    const y = await p.locator('main').getByRole('button', { name: 'Jag kommer', exact: true }).first().evaluate((e) => { e.scrollIntoView({ block: 'center' }); return scrollY });
    await tryck('Jag kommer');
    ok(/Du har svarat att du kommer/.test(await p.evaluate(() => document.activeElement.innerText || '')) && await nu() !== 'BORTA', `svaret på kallelsen: fokus stannar i rutan (${bredd})`);
    ok(Math.abs(await p.evaluate(() => scrollY) - y) < 200, `sidan hoppar inte när man svarat (${bredd})`);
    await p.keyboard.press('Tab');
    ok(await p.evaluate(() => !!document.activeElement.closest('main')), `nästa tabb går vidare därifrån (${bredd})`);

    await sida('protokoll');
    await tryck(/^Fortsätt skriva/);
    ok(await nu() !== 'BORTA', `utkastet öppnas: ${await nu()} (${bredd})`);

    await sida('behorigheter');
    await tryck(/^Det är borttaget/);
    ok(await nu() !== 'BORTA', `behörigheten tas bort: ${await nu()} (${bredd})`);
    await sida('foreningen');
    await tryck(/^Ladda ner attestlistan/, 2800);
    ok(/Ladda ner attestlistan/.test(await nu()), `knappen får tillbaka fokus när nedladdningen är klar: ${await nu()} (${bredd})`);
    ok(fel.length === 0, `inga fel ${fel.slice(0, 2)} (${bredd})`);
    await p.context().close();
  }
  await b.close();
  console.log(`${n - fail} av ${n}`);
  process.exit(fail ? 1 : 0);
})();
