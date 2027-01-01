// Utan täckning: appen ska gå att öppna i källaren, och numren på Om något händer ska gå att läsa.
// En egen liten server står mellan webbläsaren och appen, så att nätet kan brytas eller hänga på riktigt.
const http = require('node:http');
const { chromium } = require('playwright');
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (exp) => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'u1', exp, role: 'authenticated', aud: 'authenticated' }) + '.x';
const user = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'karin@exempel.se', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const UPPGIFTER = [
  { id: 'h1', slag: 'ring', typ: 'hiss', rubrik: 'Hissfirman Provlyft', telefon: '08-465 004 20', text: null, for_boende: false },
  { id: 'h2', slag: 'plats', typ: 'vatten', rubrik: 'Huvudkranen för vattnet', telefon: null, text: 'I källaren under trapphus B.', for_boende: false },
  { id: 'h3', slag: 'plats', typ: 'nycklar', rubrik: 'Nycklarna', telefon: null, text: 'Hos Hemliga Harry.', for_boende: false },
];

(async () => {
  let nat = 'uppe', nyVersion = false, bytNamn = false;
  const server = http.createServer((q, s) => {
    if (nat === 'borta') return q.socket.destroy();
    if (nat === 'hanger') return;
    http.get({ host: '127.0.0.1', port: 4180, path: q.url.replace('/ny-', '/') }, (r) => {
      const d = []; r.on('data', (x) => d.push(x)).on('end', () => {
        let kropp = Buffer.concat(d);
        if (nyVersion && (r.headers['content-type'] || '').includes('text/html')) kropp = Buffer.from(kropp.toString().replace('<head>', '<head><meta name="ny-version" content="1">'));
        // En ny publicering: startsidan pekar på en fil med ett annat namn.
        if (bytNamn && (r.headers['content-type'] || '').includes('text/html')) kropp = Buffer.from(kropp.toString().replace(/(<script type="module"[^>]*src="[^"]*assets\/)/, '$1ny-'));
        s.writeHead(r.statusCode, { 'content-type': r.headers['content-type'] || 'text/plain', 'cache-control': 'no-store' }); s.end(kropp);
      });
    }).on('error', () => q.socket.destroy());
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const B = `http://127.0.0.1:${server.address().port}/`;
  const b = await chromium.launch(); const sidfel = [];
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'sv-SE' });
  await c.addInitScript(() => { window.styrsamSparaAppen = true; });
  const svara = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });
  const databas = (route) => {
    if (nat !== 'uppe') return nat === 'borta' ? route.abort('failed') : undefined;
    const q = route.request(), u = new URL(q.url()), m = q.method();
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    const objekt = (q.headers().accept || '').includes('vnd.pgrst.object');
    const exp = Math.floor(Date.now() / 1000) + 3600;
    if (u.pathname === '/auth/v1/otp') return svara(route, 200, {});
    if (u.pathname === '/auth/v1/verify') return svara(route, 200, { access_token: jwt(exp), token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r1', user });
    if (u.pathname === '/auth/v1/token') return svara(route, 200, { access_token: jwt(exp), token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r2', user });
    if (u.pathname === '/auth/v1/user') return svara(route, 200, user);
    if (u.pathname === '/auth/v1/logout') return svara(route, 204);
    if (u.pathname === '/rest/v1/rpc/abonnemang_lage') return svara(route, 200, 'aktiv');
    if (u.pathname === '/rest/v1/abonnemang') { const r = { prov_till: '2026-01-01', hushall: 30, betald_till: '2099-01-01', bestalld: '2026-01-01' }; return svara(route, 200, objekt ? r : [r]); }
    if (u.pathname === '/rest/v1/personer') { const r = { id: 'p1', namn: 'Karin Kassör' }; return svara(route, 200, objekt ? r : [r]); }
    if (u.pathname === '/rest/v1/roller') return svara(route, 200, [{ roll: 'kassor', mandat_fran: '2026-01-01', mandat_till: null, foreningar: { id: 'f1', namn: 'Brf Testlinden' } }]);
    if (u.pathname === '/rest/v1/handelseuppgifter') return svara(route, 200, UPPGIFTER);
    if (u.pathname === '/rest/v1/foreningar') { const r = { id: 'f1', namn: 'Brf Testlinden', jour_telefon: '08-465 004 10', forvaltare: null, betalar_sjalv: false }; return svara(route, 200, objekt ? r : [r]); }
    return m === 'GET' ? svara(route, 200, objekt ? null : []) : svara(route, 200, null);
  };
  await c.route('https://valv.test/**', databas);
  const ny = async () => { const p = await c.newPage(); p.on('pageerror', (e) => sidfel.push(e.message)); return p; };
  const text = (p) => p.locator('body').innerText();
  const rad = (p) => p.locator('[data-test=nod-rad]');
  const synlig = (l, ms) => l.waitFor({ state: 'visible', timeout: ms }).then(() => true, () => false);
  const kopia = (p) => p.evaluate(() => localStorage.getItem('valv-om-nagot-hander'));

  let p = await ny();
  await p.goto(B + '#logga-in');
  await p.getByLabel('E-postadress').fill('karin@exempel.se'); await p.getByRole('button', { name: 'Skicka koden' }).click();
  await p.getByLabel('Koden från mejlet').fill('123456'); await p.getByRole('button', { name: 'Logga in', exact: true }).click();
  const sparad = await p.waitForFunction(() => localStorage.getItem('valv-appen-sparad') && localStorage.getItem('valv-om-nagot-hander'), null, { timeout: 60000 }).then(() => true, () => false);
  ok(sparad, 'appen och numren sparas på enheten av sig själva efter inloggningen');
  const k = await kopia(p) || '';
  ok(/465 004 20/.test(k) && /Huvudkranen/.test(k) && /465 004 10/.test(k), 'numren, platserna och jouren finns i det sparade');
  ok(!/Harry|nycklar/i.test(k), 'var nycklarna finns sparas aldrig');
  const lador = await p.evaluate(async () => (await Promise.all((await caches.keys()).map(async (x) => (await (await caches.open(x)).keys()).map((r) => r.url)))).flat());
  ok(lador.length > 5 && lador.every((u) => u.startsWith(B)), `bara appens egna filer sparas, ${lador.length} stycken`);
  await p.goto(B + '#handelse'); await p.reload();
  ok(await synlig(p.locator('[data-test=handelse-utan-nat]'), 15000), 'sidan säger att den går att läsa utan täckning');
  ok(/Hemliga Harry/.test(await text(p)), 'med nätet uppe syns nycklarna som vanligt');
  ok(await rad(p).count() === 0, 'ingen nödrad när allt fungerar');
  await p.close();

  // Nätet är helt borta, och appen öppnas från början.
  nat = 'borta'; p = await ny();
  const oppnad = await p.goto(B).then(() => true, () => false);
  ok(oppnad, 'appen öppnas utan nät');
  ok(oppnad && await synlig(rad(p), 15000), 'raden Om något händer syns när nätet är borta');
  if (await rad(p).count()) {
    await rad(p).getByRole('button').click();
    ok(await synlig(p.locator('[data-test=handelse-sparad]'), 10000), 'sidan säger att det är det sparade man läser');
    const t = await text(p);
    ok(/Hissfirman Provlyft/.test(t) && /under trapphus B/.test(t), 'numren och platserna går att läsa');
    ok(await p.locator('[data-test=handelse-jour] a[href="tel:084650010"], [data-test=handelse-jour] a[href="tel:0846500410"]').count() === 1, 'jouren går att ringa');
    ok(!/Harry/.test(t) && !/Lägg till ett nummer/.test(t), 'inga nycklar och inget som ändrar syns');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'inget är bredare än telefonen');
    await p.screenshot({ path: `${process.env.KONTROLL_UT || '.'}/utannat.png`, fullPage: true });
    await p.getByRole('button', { name: /Tillbaka/ }).first().click();
    ok(await synlig(rad(p), 8000), 'man kommer tillbaka');
  }
  await p.close();

  // Svaret dröjer, som i en hiss. Inloggningen har dessutom gått ut.
  nat = 'hanger'; p = await ny();
  await c.addInitScript(() => { for (const n of Object.keys(localStorage)) if (/auth-token$/.test(n) && window.__utgangen !== 1) { window.__utgangen = 1; const s = JSON.parse(localStorage.getItem(n)); s.expires_at = 1; localStorage.setItem(n, JSON.stringify(s)); } });
  const start = Date.now();
  ok(await p.goto(B, { waitUntil: 'commit', timeout: 20000 }).then(() => true, () => false), 'appen öppnas när nätet hänger');
  const syns = await synlig(rad(p), 20000), sek = Math.round((Date.now() - start) / 1000);
  ok(syns && sek <= 14, `raden syns också när inloggningen har gått ut och svaret dröjer, efter ${sek} s`);
  await p.close(); await c.close();

  // Ny version och utloggning, med nätet uppe igen.
  nat = 'uppe'; nyVersion = true;
  const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'sv-SE' });
  p = await c2.newPage();
  nyVersion = false; await p.goto(B); await p.evaluate(() => navigator.serviceWorker.register('./sw.js', { scope: './' }).then(() => navigator.serviceWorker.ready));
  await p.evaluate(async (bas) => { const l = await caches.open('styrsam-app'); await l.put(bas + 'sparad-sida', new Response('<p>gammal</p>', { headers: { 'content-type': 'text/html' } })); }, B);
  nyVersion = true; await p.reload();
  ok(await p.locator('meta[name=ny-version]').count() === 1, 'med nätet uppe visas alltid den senaste versionen');
  nat = 'borta'; await p.goto(B).catch(() => {});
  ok(/gammal/.test(await text(p)), 'det sparade används först när nätet är borta');
  ok(!(await p.goto(B + '?visning').then(() => true, () => false)), 'visningsläget sparas inte');
  await c2.close(); nat = 'uppe'; nyVersion = false;

  // Appen har legat öppen länge, och under tiden har Styrsam publicerats på nytt.
  const c4 = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'sv-SE', serviceWorkers: 'block' });
  await c4.route('https://valv.test/**', databas); p = await c4.newPage(); p.on('pageerror', (e) => sidfel.push(e.message)); await p.goto(B + '#logga-in');
  await p.getByLabel('E-postadress').fill('karin@exempel.se'); await p.getByRole('button', { name: 'Skicka koden' }).click();
  await p.getByLabel('Koden från mejlet').fill('123456'); await p.getByRole('button', { name: 'Logga in', exact: true }).click();
  await p.locator('nav:visible').first().waitFor(); await p.evaluate(() => { location.hash = 'handelse'; window.gammal = true; }); await p.waitForTimeout(1200); bytNamn = true;
  const tillbakaEfter = async (minuter) => { await p.evaluate((ms) => {
    const nu = Date.now.bind(Date), satt = (v) => { Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };
    satt('hidden'); Date.now = () => nu() + ms; satt('visible'); }, minuter * 60000); await p.waitForTimeout(1800); return p.evaluate(() => window.gammal === true).catch(() => false); };
  ok(await tillbakaEfter(5), 'den som tittar i en annan app en stund får stanna där hen var');
  await p.getByRole('button', { name: 'Lägg till ett nummer' }).first().click(); await p.locator('main form input[type=tel]').first().fill('08-465 004 77'); await p.evaluate(() => document.activeElement.blur());
  ok(await tillbakaEfter(300) && await p.locator('main form').first().isVisible(), 'den som har börjat skriva blir aldrig avbruten av en ny version');
  await p.getByRole('button', { name: 'Avbryt' }).first().click();
  ok(!(await tillbakaEfter(300)), 'efter några timmar läses den nya versionen in när appen tas fram');
  ok(await synlig(p.getByRole('heading', { name: 'Om något händer', level: 1 }), 15000) && await p.locator('script[src*="assets/ny-"]').count() === 1, 'och man är kvar på samma sida, fortfarande inloggad');
  await p.evaluate(() => { window.gammal = true; }); ok(await tillbakaEfter(300), 'den senaste versionen läses inte om i onödan');
  await c4.close(); bytNamn = false;

  // Utloggning tömmer numren.
  const c3 = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'sv-SE', storageState: undefined });
  await c3.addInitScript(() => { if (!sessionStorage.getItem('satt')) { sessionStorage.setItem('satt', '1'); localStorage.setItem('valv-om-nagot-hander', JSON.stringify({ foreningId: 'f1', foreningNamn: 'Brf Testlinden', jour: '08-465 004 10', lista: [], nar: '2026-12-01T10:00:00Z' })); } });
  await c3.route('https://valv.test/**', databas);
  p = await c3.newPage(); await p.goto(B + '#logga-in'); nat = 'borta';
  await p.getByLabel('E-postadress').fill('karin@exempel.se'); await p.getByRole('button', { name: 'Skicka koden' }).click();
  ok(await synlig(rad(p), 8000), 'raden syns också på inloggningssidan när nätet är borta');
  nat = 'uppe'; await p.reload();
  await p.getByLabel('E-postadress').fill('karin@exempel.se'); await p.getByRole('button', { name: 'Skicka koden' }).click();
  await p.getByLabel('Koden från mejlet').fill('123456'); await p.getByRole('button', { name: 'Logga in', exact: true }).click();
  ok(await p.waitForFunction(() => /Provlyft/.test(localStorage.getItem('valv-om-nagot-hander') || ''), null, { timeout: 15000 }).then(() => true, () => false), 'det sparade skrivs om med det senaste');
  await p.goto(B + '#installningar'); await p.getByRole('button', { name: 'Logga ut', exact: true }).last().click();
  await p.getByRole('heading', { name: 'Logga in' }).waitFor({ timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(3500);   // längre än det dröjer innan uppgifterna hämtas, så att de inte kommer tillbaka
  ok(await kopia(p) === null, 'numren tas bort från enheten när man loggar ut');
  await c3.close();

  ok(sidfel.length === 0, `inga fel på sidorna ${[...new Set(sidfel)].join(' | ')}`);
  await b.close(); server.close(); server.closeAllConnections();
  console.log(`${n - fail} av ${n} ok`); process.exit(fail ? 1 : 0);
})();
