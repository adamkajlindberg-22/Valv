// Medlemmen följer sitt ärende med en egen länk, och styrelsen skriver med medlemmen.
// Del 1 går igenom hela flödet i visningsläget. Del 2 prövar en stor förening med 60 öppna ärenden
// och en trasig länk i det riktiga läget, med Supabase simulerat.
const UT = require('./ut.cjs');
const { chromium } = require('playwright');
const B = 'http://localhost:4180/';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const jwt = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'u1', exp, role: 'authenticated', aud: 'authenticated' }) + '.x';
const user = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'karin@exempel.se', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };

(async () => {
  const b = await chromium.launch(); const fel = [];
  const ok = (v, t) => { console.log((v ? 'OK   ' : 'FEL  ') + t); if (!v) process.exitCode = 1; };
  const ny = async (bredd) => {
    const c = await b.newContext({ viewport: { width: bredd, height: 900 } });
    await c.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: B });
    const p = await c.newPage();
    p.on('pageerror', (e) => fel.push(e.message));
    p.on('console', (m) => m.type() === 'error' && !m.text().includes('Failed to load resource') && fel.push(m.text()));
    return p;
  };
  const passar = (p, bredd) => p.evaluate((w) => document.documentElement.scrollWidth <= w, bredd);
  const vemSom = async (p, namn) => { await p.getByLabel('Du ser appen som').selectOption({ label: namn }); await p.waitForTimeout(1200); };

  for (const bredd of [390, 1280]) {
    const p = await ny(bredd);
    await p.goto(B + '?visning'); await p.waitForTimeout(1500);

    // Medlemmen skickar en störning och ber om mejl.
    await vemSom(p, 'Medlem, skickar ärende');
    await p.getByLabel(/Något stör mig/).check();
    ok(await p.getByText(/kan styrelsen behöva berätta för grannen vem som har hört av sig/).isVisible(), `${bredd}: störning säger att grannen kan få veta vem som klagat`);
    ok(await p.getByText(/ring 112\. Polisen når du på 114 14/).isVisible(), `${bredd}: störning hänvisar till 112 och 114 14`);
    await p.getByLabel('Lägenhet').fill('1306');
    await p.getByLabel('Ditt namn').fill('Sofia Prov');
    await p.getByLabel('Meddelande').fill('Det borras sent på kvällarna.');
    ok(await p.getByText('Mejla mig när styrelsen skriver om ärendet').count() === 0, `${bredd}: valet om mejl syns inte utan e-post`);
    await p.getByLabel(/Telefon eller e-post/).fill('sofia.prov@exempel.se');
    ok(await p.getByLabel('Mejla mig när styrelsen skriver om ärendet').isChecked(), `${bredd}: med e-post är mejl förvalt`);
    await p.getByRole('button', { name: 'Skicka till styrelsen' }).click(); await p.waitForTimeout(1200);
    ok(await p.getByRole('heading', { name: 'Tack, Sofia' }).isVisible(), `${bredd}: kvittot tackar med förnamn`);
    ok(await p.getByRole('heading', { name: 'Din länk till ärendet' }).isVisible(), `${bredd}: kvittot visar medlemmens egen länk`);
    const lank = await p.getByRole('link', { name: 'Öppna ditt ärende' }).getAttribute('href');
    ok(/\?arende=[0-9a-f]{64}$/.test(lank), `${bredd}: länken har en lång slumpad nyckel`);
    ok(await p.getByText(/Spara länken nu\. Den visas bara här/).isVisible(), `${bredd}: visningsläget säger inte att ett mejl skickades`);
    await p.getByRole('button', { name: 'Kopiera länken' }).click(); await p.waitForTimeout(300);
    ok(await p.evaluate(() => navigator.clipboard.readText()) === lank, `${bredd}: länken kopieras`);
    ok(await passar(p, bredd), `${bredd}: kvittot får plats`);
    if (process.env.BILD) await p.screenshot({ path: `${UT}folj-kvitto-${bredd}.png`, fullPage: true });

    // Medlemmens sida.
    await p.getByRole('link', { name: 'Öppna ditt ärende' }).click(); await p.waitForTimeout(1200);
    ok(await p.getByRole('heading', { name: 'Hej Sofia' }).isVisible(), `${bredd}: medlemmens sida öppnas`);
    ok(await p.getByText(/Styrelsen har fått ditt ärende men inte svarat än/).isVisible(), `${bredd}: sidan säger att inget svar har kommit`);
    ok(await p.locator('[aria-current=step]').innerText().then((t) => t.startsWith('Skickat')), `${bredd}: steget Skickat är det aktuella`);
    ok(await p.getByText('Det borras sent på kvällarna.').isVisible(), `${bredd}: medlemmens meddelande syns`);
    ok(await p.getByText(/Du får ett mejl till sofia\.prov@exempel\.se/).isVisible(), `${bredd}: det står vart mejlen går`);
    await p.getByLabel('Skriv till styrelsen').fill('Nu borrar de igen.');
    await p.getByRole('button', { name: 'Skicka', exact: true }).click(); await p.waitForTimeout(1000);
    ok(await p.getByText('Nu borrar de igen.').isVisible() && await p.getByText('Skickat till styrelsen.').isVisible(), `${bredd}: medlemmen skriver till styrelsen`);
    await p.getByRole('button', { name: 'Sluta mejla mig' }).click(); await p.waitForTimeout(600);
    ok(await p.getByText('Du får inga fler mejl om ärendet.').isVisible(), `${bredd}: medlemmen stänger av mejlen`);
    ok(await passar(p, bredd), `${bredd}: medlemmens sida får plats`);
    if (process.env.BILD) await p.screenshot({ path: `${UT}folj-medlem-${bredd}.png`, fullPage: true });

    // Styrelsen ser ärendet, skriver till medlemmen och ser vem i styrelsen som skrev.
    // Utan omladdning, så att det som skickats finns kvar i visningsläget.
    await vemSom(p, 'Birgitta Holm, ordförande');
    await p.evaluate(() => { location.hash = 'arenden' }); await p.waitForTimeout(1500);
    const arende = p.locator('main li', { hasText: 'Störning från lägenhet 1306' }).filter({ hasText: 'Sofia Prov' });
    ok(await arende.getByText('Nu borrar de igen.').isVisible(), `${bredd}: styrelsen ser det medlemmen skrev`);
    await arende.getByRole('button', { name: 'Skriv till medlemmen' }).click(); await p.waitForTimeout(400);
    ok(await arende.getByText(/Medlemmen läser det med sin länk och ser att det kommer från styrelsen, inte vem som skrev/).isVisible(), `${bredd}: det står vad medlemmen ser`);
    const falt = arende.getByLabel('Till medlemmen');
    ok((await falt.inputValue()).includes('Styrelsen i Brf Linden') && !(await falt.inputValue()).includes('Birgitta'), `${bredd}: mallen undertecknas av styrelsen, inte av personen`);
    await falt.fill('Hej Sofia\n\nVi pratar med grannen i veckan.\n\nHälsningar\nStyrelsen i Brf Linden');
    await arende.getByRole('button', { name: 'Skicka till medlemmen' }).click(); await p.waitForTimeout(1200);
    ok(await p.getByText('Skickat till medlemmens sida.').first().isVisible(), `${bredd}: det står vad som hände`);
    const efter = p.locator('main li', { hasText: 'Störning från lägenhet 1306' }).filter({ hasText: 'Sofia Prov' });
    ok(await efter.getByText(/Birgitta Holm, för styrelsen/).isVisible(), `${bredd}: styrelsen ser vem av dem som skrev`);
    await efter.getByRole('button', { name: 'Skriv till medlemmen' }).click(); await p.waitForTimeout(300);
    await efter.getByRole('button', { name: 'Ge en ny länk' }).click(); await p.waitForTimeout(300);
    ok(await efter.getByText(/Den gamla slutar fungera direkt/).isVisible(), `${bredd}: styrelsen kan ge en ny länk och får veta vad det betyder`);
    await efter.getByRole('button', { name: 'Avbryt' }).click(); await p.waitForTimeout(300);
    // Margaretas ärende väntar på styrelsen igen, eftersom hon skrev senast.
    ok(await p.locator('main li', { hasText: 'Fråga från lägenhet 1402' }).getByText(/Medlemmen har skrivit igen .* och väntar på svar/).isVisible(), `${bredd}: ett ärende där medlemmen skrev senast väntar på svar`);
    ok(await passar(p, bredd), `${bredd}: ärendena får plats`);
    if (process.env.BILD) await p.screenshot({ path: `${UT}folj-styrelsen-${bredd}.png`, fullPage: true });

    // Medlemmen ser svaret, men inte vem som skrev.
    await vemSom(p, 'Medlem, följer ärendet');
    ok(await p.getByText('Vi pratar med grannen i veckan.', { exact: false }).isVisible(), `${bredd}: medlemmen ser styrelsens svar`);
    ok(!(await p.locator('main').innerText()).includes('Birgitta'), `${bredd}: medlemmen ser inte vem i styrelsen som skrev`);
    ok(await p.locator('[aria-current=step]').innerText().then((t) => t.startsWith('Styrelsen arbetar')), `${bredd}: steget visar att styrelsen arbetar med det`);
    await p.close();
  }

  // Margaretas ärende, som det ser ut från början i visningsläget.
  const m = await ny(390);
  await m.goto(B + '?visning'); await m.waitForTimeout(1500);
  await vemSom(m, 'Medlem, följer ärendet');
  ok(await m.getByRole('heading', { name: 'Hej Margareta' }).isVisible(), 'Margareta ser sitt ärende');
  ok(await m.getByText(/Kommer det att stå byggställningar/).isVisible() && await m.getByText(/Taket läggs om \d{4}/).isVisible(), 'tråden med styrelsen syns i ordning');

  // Del 2: en stor förening och en trasig länk, i det riktiga läget.
  const dagar = (n) => new Date(Date.now() - n * 864e5).toISOString();
  const KAT = ['felanmalan', 'fraga', 'storning', 'ovrigt'];
  const NAMN = { felanmalan: 'Felanmälan', fraga: 'Fråga', storning: 'Störning', ovrigt: 'Meddelande' };
  const arenden = Array.from({ length: 60 }, (_, i) => {
    const k = KAT[i % 4]; const besvarad = i % 3 === 0 ? dagar(1) : null;
    return { id: `a${String(i).padStart(3, '0')}`, rubrik: `${NAMN[k]} från lägenhet ${1000 + i}`, kategori: k, meddelande: `Meddelande ${i}`, avsandare_namn: `Medlem ${i}`, avsandare_kontakt: null,
      skapad: dagar(60 - i), status: 'nytt', svar: besvarad ? 'Svar' : null, svar_via: besvarad ? 'telefon' : null, besvarad, besvarad_av: besvarad ? 'p1' : null,
      vantar_pa_svar: !besvarad, har_lank: true, avisera_epost: null };
  });
  const anrop = [];
  const svara = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });
  const hanterare = async (route) => {
    const req = route.request(); const u = new URL(req.url()); const me = req.method();
    anrop.push(me + ' ' + u.pathname);
    const objekt = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
    if (u.pathname === '/auth/v1/otp') return svara(route, 200, {});
    if (u.pathname === '/auth/v1/verify') return svara(route, 200, { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r1', user });
    if (u.pathname === '/auth/v1/user') return svara(route, 200, user);
    if (u.pathname === '/rest/v1/personer' && u.search.includes('auth_user_id')) { const r = { id: 'p1', namn: 'Karin Kassör' }; return svara(route, 200, objekt ? r : [r]); }
    if (u.pathname === '/rest/v1/personer') return svara(route, 200, [{ id: 'p1', namn: 'Karin Kassör' }]);
    if (u.pathname === '/rest/v1/rpc/abonnemang_lage') return svara(route, 200, 'aktiv');
    if (u.pathname === '/rest/v1/abonnemang') { const r = { prov_till: '2026-01-01', hushall: 900, betald_till: '2099-01-01', bestalld: '2026-01-01' }; return svara(route, 200, objekt ? r : [r]); }
    if (u.pathname === '/rest/v1/roller') return svara(route, 200, [{ roll: 'ordforande', mandat_fran: '2026-01-01', mandat_till: null, foreningar: { id: 'f1', namn: 'Brf Storgården' } }]);
    if (u.pathname === '/rest/v1/attestordning') { const r = { grans: 25000 }; return svara(route, 200, objekt ? r : [r]); }
    if (u.pathname === '/rest/v1/fakturor') return svara(route, 200, []);
    if (u.pathname === '/rest/v1/arenden' && me === 'GET') return svara(route, 200, u.search.includes('status=eq.klart') ? [] : arenden);
    if (u.pathname === '/rest/v1/foreningar') { const r = { formular_nyckel: 'abcdef0123456789abcdef0123456789' }; return svara(route, 200, objekt ? r : [r]); }
    if (u.pathname === '/rest/v1/rpc/arendemeddelanden') { anrop.push('BODY ' + req.postData()); return svara(route, 200, []); }
    if (u.pathname === '/rest/v1/rpc/mitt_arende') return svara(route, 400, { code: '22023', message: 'Länken till ärendet fungerar inte. Den kan vara felskriven, eller så är ärendet borttaget.', details: null, hint: null });
    return svara(route, 404, { message: 'okänt' });
  };

  const s = await ny(390);
  await s.route('https://valv.test/**', hanterare);
  await s.goto(B + '?arende=' + 'b'.repeat(64)); await s.waitForTimeout(1200);
  ok(await s.getByRole('heading', { name: 'Länken fungerar inte' }).isVisible(), 'en trasig länk ger en förklaring');
  ok(await s.getByText(/Den kan vara felskriven, eller så är ärendet borttaget\./).isVisible(), 'databasens förklaring visas som den är');
  ok(!anrop.some((a) => a.includes('/auth/v1/')), 'medlemmens sida kräver ingen inloggning');
  ok(await s.evaluate(() => document.querySelector('meta[name=referrer]')?.getAttribute('content')) === 'no-referrer', 'sidan skickar inte sin adress vidare');

  await s.goto(B); await s.waitForTimeout(800);
  await (async () => { const sb = s.locator('[data-test=valkommen]'); await sb.or(s.getByLabel('E-postadress')).first().waitFor().catch(() => {}); if (await sb.isVisible().catch(() => false)) await s.getByRole('button', { name: 'Logga in', exact: true }).click(); })();
  await s.getByLabel('E-postadress').fill('karin@exempel.se');
  await s.getByRole('button', { name: 'Skicka kod' }).click(); await s.waitForTimeout(400);
  await s.getByLabel('Koden från mejlet').fill('123456');
  await s.getByRole('button', { name: 'Logga in' }).click(); await s.waitForTimeout(1500);
  ok(await s.getByText('40 medlemmar väntar på svar').isVisible(), 'Idag räknar bara de som väntar på svar');
  await s.evaluate(() => { location.hash = 'arenden' }); await s.waitForTimeout(1500);
  ok(await s.getByRole('heading', { name: 'Ärenden från medlemmarna' }).isVisible(), 'sidan Ärenden öppnas');
  const rader = () => s.locator('main ul.ark > li').count();
  ok(await rader() === 25, 'en stor förening ser 25 ärenden i taget');
  ok(await s.getByText('Visar 25 av 60.').isVisible(), 'det står hur många som finns');
  await s.getByRole('button', { name: 'Visa 25 till' }).click(); await s.waitForTimeout(400);
  ok(await rader() === 50, 'Visa fler lägger till 25');
  await s.getByLabel(/Väntar på svar, 40/).check(); await s.waitForTimeout(300);
  ok(await rader() === 25 && await s.getByText('Visar 25 av 40.').isVisible(), 'filtret Väntar på svar visar bara de 40 som väntar');
  await s.getByLabel('Sort').selectOption({ label: 'Störning' }); await s.waitForTimeout(300);
  const storningar = arenden.filter((a) => a.kategori === 'storning' && a.vantar_pa_svar).length;
  ok(await rader() === storningar, `filtret på sort visar bara störningar som väntar (${storningar})`);
  ok(anrop.filter((a) => a === 'POST /rest/v1/rpc/arendemeddelanden').length === 1, 'tråden för alla 60 ärenden hämtas i ett anrop');
  ok(await passar(s, 390), 'filtren får plats på mobilen');
  if (process.env.BILD) await s.screenshot({ path: UT + 'folj-stor.png', fullPage: true });

  console.log('sidfel:', fel);
  ok(fel.length === 0, 'inga fel i webbläsaren');
  await b.close();
})();
