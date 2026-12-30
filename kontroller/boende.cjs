// Från styrelsen: styrelsen skriver nyheter och väljer dokument, och de boende läser utan konto.
// Del 1 går igenom flödet i visningsläget. Del 2 prövar sidan för de boende och länken i nyhetsmejlet
// i det riktiga läget, med Supabase simulerat.
const UT = require('./ut.cjs');
const { chromium } = require('playwright');
const B = 'http://localhost:4180/';
const NYCKEL = 'abcdef0123456789abcdef0123456789';
const MEJL = 'c'.repeat(64);

(async () => {
  const b = await chromium.launch(); const fel = [];
  const ok = (v, t) => { console.log((v ? 'OK   ' : 'FEL  ') + t); if (!v) process.exitCode = 1; };
  const ny = async (bredd) => {
    const c = await b.newContext({ viewport: { width: bredd, height: 900 }, locale: 'sv-SE', timezoneId: 'Europe/Stockholm' });
    await c.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: B });
    const p = await c.newPage();
    p.on('pageerror', (e) => fel.push(e.message));
    p.on('console', (m) => m.type() === 'error' && !m.text().includes('Failed to load resource') && fel.push(m.text()));
    return p;
  };
  const passar = (p, bredd) => p.evaluate((w) => document.documentElement.scrollWidth <= w, bredd);
  const sma = (p) => p.evaluate(() => [...document.querySelectorAll('main button, main a, main select, main summary, main input')]
    .filter((e) => e.offsetParent !== null && !(e.type === 'checkbox')).map((e) => ({ t: (e.innerText || e.tagName).trim().slice(0, 30), h: Math.round(e.getBoundingClientRect().height) })).filter((x) => x.h < 44));
  const vemSom = async (p, namn) => { await p.getByLabel('Du ser appen som').selectOption({ label: namn }); await p.waitForTimeout(1200); };

  for (const bredd of [390, 1280]) {
    const p = await ny(bredd);
    await p.goto(B + '?visning#nyheter');
    // Den första sidan kan ta tid när flera kontroller startar samtidigt. Vänta på innehållet, inte på klockan.
    await p.getByRole('heading', { name: 'Sidan för de boende' }).waitFor({ timeout: 20000 }).catch(() => {}); await p.waitForTimeout(1600);

    // Ordföranden på sidan Från styrelsen.
    ok(await p.getByRole('heading', { name: 'Från styrelsen', level: 1 }).isVisible(), `${bredd}: sidan Från styrelsen öppnas`);
    ok(await p.getByRole('heading', { name: 'Sidan för de boende' }).isVisible(), `${bredd}: rutan med länken till de boendes sida finns`);
    ok(await p.getByText('3 boende har bett om mejl när styrelsen skriver. Styrelsen ser inte adresserna.').isVisible(), `${bredd}: antalet som vill ha mejl, utan adresser`);
    ok(await p.getByRole('heading', { name: 'Vattnet stängs av på tisdag' }).isVisible(), `${bredd}: nyheterna syns`);
    ok(await p.getByText('Mejlad till 3').isVisible(), `${bredd}: det står hur många som fick nyheten med mejl`);
    ok(await p.getByText('Stadgar, registrerade 2019').isVisible() && await p.getByText(/^Årsredovisning 20\d\d$/).isVisible(), `${bredd}: dokumenten som syns för de boende står listade`);
    ok(await passar(p, bredd), `${bredd}: sidan får plats`);
    ok((await sma(p)).length === 0, `${bredd}: tryckytorna är minst 44: ${JSON.stringify(await sma(p))}`);

    // Skriv en nyhet, med mejl.
    ok(await p.locator('[data-test=skriv-nyhet]').count() === 0, `${bredd}: formuläret är stängt tills någon vill skriva`);
    await p.getByRole('button', { name: 'Skriv en nyhet' }).click(); await p.waitForTimeout(300);
    const form = p.locator('[data-test=skriv-nyhet]');
    await form.getByRole('button', { name: 'Publicera' }).click(); await p.waitForTimeout(200);
    ok(await form.getByText('Skriv en rubrik.').isVisible(), `${bredd}: tom rubrik stoppas med en tydlig text`);
    await form.getByLabel('Rubrik', { exact: true }).fill('Ny portkod från 1 juni');
    await form.getByRole('textbox', { name: /^Text/ }).fill('Portkoden byts den 1 juni. Den nya koden delas ut i brevlådorna.\n<img src=x onerror="window.hackad=1">');
    await form.getByLabel(/Mejla nyheten till de 3 boende/).check();
    await form.getByRole('button', { name: 'Publicera och mejla' }).click();
    ok(await p.getByText(/mejlas till 3 boende om tio sekunder/).isVisible(), `${bredd}: innan mejlen går iväg finns tid att ångra`);
    await p.getByText(/Inget mejl gick iväg, eftersom/).waitFor({ timeout: 14000 }).catch(() => {});
    ok(await p.getByText(/Inget mejl gick iväg, eftersom e-posten från Styrsam inte är inställd än/).isVisible(), `${bredd}: säger ärligt att inget mejl gick iväg`);
    const nyhet = p.locator('[data-test=nyhet]', { hasText: 'Ny portkod från 1 juni' });
    ok(await nyhet.isVisible(), `${bredd}: nyheten står i listan`);
    ok(await nyhet.getByText('Inget mejl gick iväg').isVisible(), `${bredd}: nyheten är märkt med att inget mejl gick iväg`);
    ok(await p.evaluate(() => !window.hackad), `${bredd}: text som ser ut som kod visas som text`);

    // Ändra nyheten.
    await nyhet.getByRole('button', { name: 'Ändra' }).click(); await p.waitForTimeout(300);
    const andra = p.locator('[data-test=nyhet] form');
    await andra.getByRole('textbox', { name: /^Text/ }).fill('Portkoden byts den 1 juni. Den nya koden delas ut i brevlådorna.');
    await andra.getByRole('button', { name: 'Spara ändringen' }).click(); await p.waitForTimeout(800);
    ok(await p.locator('[data-test=nyhet]', { hasText: 'Ny portkod från 1 juni' }).getByText(/ändrad/).isVisible(), `${bredd}: en ändrad nyhet säger att den är ändrad`);

    // Visa försäkringen för de boende under Dokument.
    await p.goto(B + '?visning#dokument'); await p.waitForTimeout(1500);
    const rad = p.locator('main ul.ark > li', { hasText: /Fastighetsförsäkring 20/ });
    await rad.locator('summary', { hasText: 'Mer' }).click(); await p.waitForTimeout(200);
    await rad.getByRole('button', { name: 'Visa för de boende' }).click(); await p.waitForTimeout(800);
    ok(await rad.getByText('Syns för de boende').isVisible(), `${bredd}: dokumentet märks Syns för de boende`);
    ok(await p.locator('main ul.ark > li', { hasText: 'Stadgar, registrerade 2019' }).getByText('Syns för de boende').isVisible(), `${bredd}: stadgarna var redan valda`);
    const prot = p.locator('main ul.ark > li').filter({ hasText: /^Styrelsemöte/ }).first();
    await prot.locator('summary', { hasText: 'Mer' }).click(); await p.waitForTimeout(200);
    await prot.getByRole('button', { name: 'Visa för de boende' }).click(); await p.waitForTimeout(800);
    ok(await p.getByText(/Visa bara protokoll från stämman/).isVisible(), `${bredd}: protokoll får en påminnelse om att bara visa stämmans`);
    await prot.locator('summary', { hasText: 'Mer' }).click().catch(() => {}); await p.waitForTimeout(200);
    if (!(await prot.getByRole('button', { name: 'Sluta visa för de boende' }).isVisible())) { await prot.locator('summary', { hasText: 'Mer' }).click(); await p.waitForTimeout(200); }
    await prot.getByRole('button', { name: 'Sluta visa för de boende' }).click(); await p.waitForTimeout(800);
    ok(!(await prot.getByText('Syns för de boende').isVisible()), `${bredd}: det går att sluta visa ett dokument`);

    // Den boende läser.
    await vemSom(p, 'Boende, läser nyheterna');
    ok(await p.getByRole('heading', { name: 'Från styrelsen', level: 1 }).isVisible(), `${bredd}: de boendes sida öppnas`);
    ok(await p.getByRole('heading', { name: 'Ny portkod från 1 juni' }).isVisible(), `${bredd}: den nya nyheten syns för de boende`);
    ok(await p.getByRole('button', { name: /^Öppna Fastighetsförsäkring 20\d\d$/ }).isVisible(), `${bredd}: dokumentet som just valdes syns`);
    ok(!(await p.getByText(/^Styrelsemöte/).isVisible().catch(() => false)), `${bredd}: styrelsens protokoll syns inte`);
    ok(!/Birgitta|Erik Sandberg|Holm/.test(await p.locator('main').innerText()), `${bredd}: inga namn från styrelsen syns`);
    ok(await p.getByRole('link', { name: '08-465 004 10' }).isVisible(), `${bredd}: jouren går att ringa direkt`);
    await p.getByRole('button', { name: 'Skicka länken' }).click(); await p.waitForTimeout(300);
    ok(await p.getByText(/Skriv en hel e-postadress/).isVisible(), `${bredd}: fel adress stoppas`);
    await p.getByLabel('E-post').fill('ny.boende@exempel.se');
    await p.getByRole('button', { name: 'Skicka länken' }).click(); await p.waitForTimeout(800);
    ok(await p.getByText(/Om ny\.boende@exempel\.se inte redan är anmäld skickar vi ett mejl med en länk/).isVisible(), `${bredd}: svaret avslöjar inte om adressen redan fanns`);
    ok(await passar(p, bredd), `${bredd}: de boendes sida får plats`);
    ok((await sma(p)).length === 0, `${bredd}: tryckytorna på de boendes sida är minst 44: ${JSON.stringify(await sma(p))}`);
    if (process.env.BILD) await p.screenshot({ path: `${UT}boende-${bredd}.png`, fullPage: true });
    await p.getByRole('button', { name: 'Skriv till styrelsen' }).click(); await p.waitForTimeout(1200);
    ok(await p.getByRole('button', { name: 'Skicka till styrelsen' }).isVisible(), `${bredd}: Skriv till styrelsen leder till formuläret`);

    // Revisorn läser men skriver inte.
    await vemSom(p, 'Gunnar Berglund, revisor');
    await p.goto(B + '?visning#nyheter'); await p.waitForTimeout(1500);
    await vemSom(p, 'Gunnar Berglund, revisor');
    ok(await p.getByRole('heading', { name: 'Nyheterna' }).isVisible() && await p.getByRole('button', { name: 'Skriv en nyhet' }).count() === 0, `${bredd}: revisorn läser nyheterna men kan inte skriva`);
    await p.close();
  }

  // ---- Del 2: det riktiga läget, med Supabase simulerat.
  const anrop = [];
  let bekraftad = false;
  const svara = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });
  const hanterare = async (route) => {
    const req = route.request(); const u = new URL(req.url());
    anrop.push(`${req.method()} ${u.pathname} ${req.postData() ?? ''}`);
    if (u.pathname === '/rest/v1/rpc/boendesidan') {
      const k = JSON.parse(req.postData()).p_nyckel;
      if (k !== NYCKEL) return svara(route, 400, { code: '22023', message: 'Sidan hittades inte. Länken kan vara felskriven eller gammal.', details: null, hint: null });
      return svara(route, 200, { forening: 'Brf Storgården', samfallighet: false, jour: null,
        nyheter: [{ id: 'n1', rubrik: 'Stambyte i höst', text: 'Mer information kommer på stämman.', publicerad: '2026-05-02T08:00:00Z', andrad: null }], dokument: [] });
    }
    if (u.pathname === '/rest/v1/rpc/prenumerera_nyheter') return svara(route, 204);
    if (u.pathname === '/rest/v1/rpc/nyhetsmejl_status') {
      if (JSON.parse(req.postData()).p_nyckel !== MEJL) return svara(route, 400, { code: '22023', message: 'Länken fungerar inte. Du kanske redan har slutat få mejl, eller så bekräftades adressen aldrig.', details: null, hint: null });
      return svara(route, 200, { forening: 'Brf Storgården', epost: 'boende@exempel.se', bekraftad, sida: NYCKEL });
    }
    if (u.pathname === '/rest/v1/rpc/bekrafta_nyhetsmejl') { bekraftad = true; return svara(route, 204); }
    if (u.pathname === '/rest/v1/rpc/sluta_nyhetsmejl') return svara(route, 204);
    return svara(route, 404, { message: 'okänt' });
  };
  const s = await ny(390);
  await s.route('https://valv.test/**', hanterare);

  await s.goto(B + '?boende=' + '0'.repeat(32)); await s.waitForTimeout(1200);
  ok(await s.getByRole('heading', { name: 'Sidan hittades inte' }).isVisible(), 'riktigt läge: en fel länk ger en tydlig sida');
  await s.goto(B + '?boende=' + NYCKEL); await s.waitForTimeout(1200);
  ok(await s.getByRole('heading', { name: 'Stambyte i höst' }).isVisible(), 'riktigt läge: nyheten syns');
  ok(await s.getByRole('heading', { name: 'Dokument' }).count() === 0, 'riktigt läge: utan dokument visas ingen tom rubrik');
  ok(await s.getByText('Numret sitter på anslagstavlan').isVisible(), 'riktigt läge: utan jour hänvisas till anslagstavlan');
  ok(await s.getByRole('link', { name: 'Skriv till styrelsen' }).getAttribute('href') === '?formular=' + NYCKEL, 'riktigt läge: Skriv till styrelsen leder till formuläret');
  ok(await s.evaluate(() => document.title) === 'Från styrelsen · Brf Storgården', 'riktigt läge: fliken heter Från styrelsen och föreningen');
  await s.getByLabel('E-post').fill('  Boende@Exempel.se ');
  await s.getByRole('button', { name: 'Skicka länken' }).click(); await s.waitForTimeout(800);
  ok(anrop.some((a) => a.includes('/rpc/prenumerera_nyheter') && a.includes(`"p_nyckel":"${NYCKEL}"`) && a.includes('"p_epost":"Boende@Exempel.se"')), 'riktigt läge: adressen skickas utan mellanslag');

  await s.goto(B + '?nyheter=' + MEJL); await s.waitForTimeout(1200);
  ok(await s.getByText('Vill du få ett mejl till boende@exempel.se när styrelsen i Brf Storgården skriver en nyhet?').isVisible(), 'riktigt läge: länken i mejlet frågar först');
  await s.getByRole('button', { name: 'Ja, mejla mig' }).click(); await s.waitForTimeout(800);
  ok(await s.getByText(/Klart\. Du får ett mejl till boende@exempel\.se/).isVisible(), 'riktigt läge: bekräftelsen säger vad som händer nu');
  await s.getByRole('button', { name: 'Sluta mejla mig' }).click(); await s.waitForTimeout(800);
  ok(await s.getByRole('heading', { name: 'Du får inga fler mejl' }).isVisible(), 'riktigt läge: det går att sluta direkt');
  ok(await s.getByRole('link', { name: 'Till sidan Från styrelsen' }).getAttribute('href') === '?boende=' + NYCKEL, 'riktigt läge: länken leder tillbaka till sidan');
  await s.goto(B + '?nyheter=' + 'd'.repeat(64)); await s.waitForTimeout(1200);
  ok(await s.getByRole('heading', { name: 'Länken fungerar inte' }).isVisible(), 'riktigt läge: en gammal länk ger en tydlig sida');
  ok(await passar(s, 390), 'riktigt läge: sidorna får plats på telefonen');

  ok(fel.length === 0, 'inga fel i webbläsaren: ' + fel.slice(0, 3).join(' | '));
  await b.close();
})();
