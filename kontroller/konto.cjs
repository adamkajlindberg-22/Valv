// Kontot, det man skriver och delningen, som kunden möter dem: appen startar om medan koden hämtas, nätet är borta,
// inloggningen går ut mitt i en text, utloggning här eller överallt, och telefonens egen delning.
require('./hela-menyn.cjs');
const { chromium } = require('playwright');
const B = 'http://localhost:4180/';
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const jwt = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'u1', exp, role: 'authenticated', aud: 'authenticated' }) + '.x';
const user = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'karin@exempel.se', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const FORMULAR = 'abcdef0123456789abcdef0123456789', INB = 'a'.repeat(64);
const telefon = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'sv-SE' };

(async () => {
  const b = await chromium.launch(); const fel = [];
  const anrop = []; let verifiera = 'ok', utloggning = 'ok';
  const svara = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });
  const hanterare = async (route) => {
    const req = route.request(), u = new URL(req.url()), m = req.method();
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    anrop.push(m + ' ' + u.pathname + u.search);
    const objekt = (req.headers().accept || '').includes('vnd.pgrst.object');
    if (u.pathname === '/auth/v1/otp') return svara(route, 200, {});
    if (u.pathname === '/auth/v1/verify') return verifiera === 'nat' ? route.abort('failed') : verifiera === 'fel' ? svara(route, 403, { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' })
      : svara(route, 200, { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r1', user });
    if (u.pathname === '/auth/v1/token') return svara(route, 400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' });
    if (u.pathname === '/auth/v1/user') return svara(route, 200, user);
    if (u.pathname === '/auth/v1/logout') return utloggning === 'nat' ? route.abort('failed') : svara(route, 204);
    if (u.pathname === '/functions/v1/ta-emot-inbjudan') return svara(route, 200, { ok: true });
    if (u.pathname === '/rest/v1/rpc/inbjudan_info') return svara(route, 200, [{ forening: 'Brf Testlinden', roll: 'ledamot', giltig_till: '2099-12-20T10:00:00Z', inbjuden_av: 'Olle Provsson' }]);
    if (u.pathname === '/rest/v1/rpc/formular_info') return svara(route, 200, [{ namn: 'Brf Testlinden', typ: 'brf', jour_telefon: null, svarar: true }]);
    if (u.pathname === '/rest/v1/rpc/abonnemang_lage') return svara(route, 200, 'aktiv');
    if (u.pathname === '/rest/v1/abonnemang') { const r = { prov_till: '2026-01-01', hushall: 30, betald_till: '2099-01-01', bestalld: '2026-01-01' }; return svara(route, 200, objekt ? r : [r]); }
    if (u.pathname === '/rest/v1/personer') { const r = { id: 'p1', namn: 'Karin Kassör' }; return svara(route, 200, objekt ? r : [r]); }
    if (u.pathname === '/rest/v1/roller') return svara(route, 200, [{ roll: 'kassor', mandat_fran: '2026-01-01', mandat_till: null, foreningar: { id: 'f1', namn: 'Brf Testlinden' } }]);
    return m === 'GET' ? svara(route, 200, objekt ? null : []) : svara(route, 200, null);
  };
  const ny = async (val, delning = 'ok') => {
    const c = await b.newContext(val); const p = await c.newPage();
    await p.addInitScript((d) => {
      window.__delat = [];
      if (d) navigator.share = async (x) => { window.__delat.push(x); if (d === 'avbryt') throw new DOMException('avbrutet', 'AbortError'); if (d === 'fel') throw new DOMException('nej', 'NotAllowedError') };
    }, delning);
    p.on('pageerror', (e) => fel.push(e.message));
    await p.route('https://valv.test/**', hanterare);
    return p;
  };
  const vanta = (p, ms = 700) => p.waitForTimeout(ms);
  const kodruta = (p) => p.getByLabel('Koden från mejlet');
  const loggaIn = async (p) => {
    await p.getByLabel('E-postadress').fill('karin@exempel.se'); await p.getByRole('button', { name: 'Skicka koden' }).click(); await vanta(p, 500);
    await kodruta(p).fill('123456'); await p.getByRole('button', { name: 'Logga in', exact: true }).click(); await vanta(p, 1200);
  };
  const utkast = (p) => p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('valv-utkast:')));

  const konto = async () => {
    const p = await ny(telefon);
    await p.goto(B + '#logga-in'); await vanta(p, 900);
    // Flödena körs samtidigt, så felen läggs på den här sidan och inte på alla.
    const svarsfel = async (vag, status, kod) => { const f = (r) => r.request().method() === 'OPTIONS' ? r.fallback() : svara(r, status, { code: status, error_code: kod, msg: kod }); await p.route(vag, f); return () => p.unroute(vag, f); };
    let hel = await svarsfel('**/auth/v1/otp**', 500, 'unexpected_failure'); await p.getByLabel('E-postadress').fill('karin@exempel.se'); await p.getByRole('button', { name: 'Skicka koden' }).click(); await vanta(p, 900);
    ok(/kunde inte skicka koden/.test(await p.locator('body').innerText()) && !(await kodruta(p).count()), 'går mejlet inte iväg säger appen det, och påstår inte att en kod är på väg');
    await hel();
    await p.getByLabel('E-postadress').fill('karin@exempel.se'); await p.getByRole('button', { name: 'Skicka koden' }).click(); await vanta(p, 500);
    ok(await kodruta(p).evaluate((e) => e === document.activeElement), 'markören står i kodrutan när koden är på väg');
    await p.reload(); await vanta(p, 900);
    ok(await kodruta(p).isVisible() && (await p.locator('body').innerText()).includes('karin@exempel.se'), 'startar appen om medan koden hämtas fortsätter man vid kodrutan, med rätt adress');
    ok(/Skicka ny kod om \d+ sekunder/.test(await p.locator('body').innerText()), 'väntetiden för en ny kod börjar inte om');
    verifiera = 'nat'; await kodruta(p).fill('123456'); await p.getByRole('button', { name: 'Logga in', exact: true }).click(); await vanta(p, 900);
    let t = await p.locator('body').innerText();
    ok(/inte att nå Styrsam/.test(t) && !/Koden stämmer inte/.test(t), 'utan nät säger appen det, och skyller inte på koden');
    hel = await svarsfel('**/auth/v1/verify**', 429, 'over_request_rate_limit'); await p.getByRole('button', { name: 'Logga in', exact: true }).click(); await vanta(p, 900);
    ok(/för många försök/.test(await p.locator('body').innerText()), 'för många försök säger att man ska vänta, inte att koden är fel');
    await hel(); hel = await svarsfel('**/auth/v1/verify**', 500, 'unexpected_failure'); await p.getByRole('button', { name: 'Logga in', exact: true }).click(); await vanta(p, 900);
    ok(/kan inte logga in någon just nu/.test(await p.locator('body').innerText()), 'fel hos Styrsam skylls inte på koden');
    await hel(); verifiera = 'fel'; await p.getByRole('button', { name: 'Logga in', exact: true }).click(); await vanta(p, 900);
    ok(/Koden stämmer inte/.test(await p.locator('body').innerText()), 'fel kod säger att koden är fel');
    await p.getByRole('button', { name: 'Skriv en annan adress' }).click(); await vanta(p, 300); await p.reload(); await vanta(p, 900);
    ok(await p.getByLabel('E-postadress').isVisible() && !(await kodruta(p).count()), 'den som byter adress börjar om från adressen');
    verifiera = 'ok'; await loggaIn(p);
    ok(await p.evaluate(() => localStorage.getItem('valv-vantar-kod')) === null, 'adressen glöms när man är inne');

    // Text som avbryts.
    const falt = () => p.getByLabel('Din synpunkt');
    await p.goto(B + '#tycktill'); await vanta(p, 900);
    await falt().fill('Det vore bra om listan gick att sortera.'); await vanta(p, 700);
    await p.reload(); await vanta(p, 1400);
    ok(await falt().inputValue() === 'Det vore bra om listan gick att sortera.' && await p.locator('[data-test=utkast-rad]').isVisible(), 'texten finns kvar när sidan laddas om, och en rad säger varför');
    await p.locator('[data-test=utkast-rad]').getByRole('button', { name: 'Börja om' }).click(); await vanta(p, 300);
    ok(await falt().inputValue() === '' && (await utkast(p)).length === 0 && !(await p.locator('[data-test=utkast-rad]').count()), 'Börja om tömmer rutan och utkastet');

    // Inloggningen går ut mitt i en text.
    await falt().fill('Halvvägs in i en lång text');
    await p.evaluate(() => {
      const k = Object.keys(localStorage).find((x) => /auth-token/.test(x)), s = JSON.parse(localStorage.getItem(k)); s.expires_at = 1000;
      localStorage.setItem(k, JSON.stringify(s)); document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    });
    await p.locator('[data-test=utloggad]').waitFor({ timeout: 9000 }).catch(() => {});
    ok(await p.locator('[data-test=utloggad]').isVisible(), 'går inloggningen ut säger appen det, och går rakt till adressen');
    await loggaIn(p);
    ok(await falt().inputValue().catch(() => '') === 'Halvvägs in i en lång text', 'efter ny inloggning är man på samma sida med texten kvar');

    // Utloggning.
    await p.goto(B + '#installningar'); await vanta(p, 900);
    utloggning = 'nat'; await p.getByRole('button', { name: 'Logga ut överallt' }).click(); await vanta(p, 900);
    ok(/ingen enhet är utloggad/.test(await p.locator('body').innerText()) && await p.getByRole('heading', { name: 'Inställningar' }).isVisible(), 'utan nät säger Logga ut överallt att det inte gick');
    utloggning = 'ok'; anrop.length = 0;
    await p.getByRole('button', { name: 'Logga ut', exact: true }).click(); await vanta(p, 900);
    ok(anrop.some((a) => a.includes('/auth/v1/logout?scope=local')), 'Logga ut gäller bara den här enheten');
    ok(await p.getByRole('heading', { name: 'Logga in' }).isVisible() && !(await p.locator('[data-test=utloggad]').count()), 'den som själv loggar ut får ingen förklaring om det');
    ok((await utkast(p)).length === 0, 'inga utkast ligger kvar efter utloggning');
    await loggaIn(p);
    ok(await p.evaluate(() => location.hash) !== '#installningar', 'nästa inloggning börjar på Idag');
    await p.goto(B + '#installningar'); await vanta(p, 900); anrop.length = 0;
    await p.getByRole('button', { name: 'Logga ut överallt' }).click(); await vanta(p, 900);
    ok(anrop.some((a) => a.includes('/auth/v1/logout?scope=global')) && await p.getByRole('heading', { name: 'Logga in' }).isVisible(), 'Logga ut överallt gäller alla enheter');
    await p.context().close();
  };

  // En attest går att ångra i tio sekunder. Loggar man ut under tiden ska den ändå bli sparad.
  const attest = async () => {
    const p = await ny(telefon);
    await p.goto(B + '?visning#ekonomi'); await vanta(p, 1600);
    await p.getByLabel('Du ser appen som').selectOption({ label: 'Johan Nilsson, ledamot' }); await vanta(p, 1200);
    const antal = () => p.locator('main').getByRole('button', { name: /^Attestera/ }).count();
    const fore = await antal();
    await p.locator('main').getByRole('button', { name: /^Attestera/ }).first().click(); await vanta(p, 600);
    ok(await p.getByRole('button', { name: 'Ångra' }).isVisible(), 'attesten går att ångra en stund');
    await p.evaluate(() => { location.hash = 'installningar' }); await vanta(p, 900);
    await p.getByRole('button', { name: 'Logga ut', exact: true }).click(); await vanta(p, 1200);
    ok(await p.getByRole('heading', { name: 'Logga in' }).isVisible() && !(await p.getByRole('button', { name: 'Ångra' }).count()), 'efter utloggningen ligger inget gammalt besked kvar');
    await p.getByLabel('Du ser appen som').selectOption({ label: 'Birgitta Holm, ordförande' }); await vanta(p, 1200);
    await p.getByLabel('Du ser appen som').selectOption({ label: 'Johan Nilsson, ledamot' }); await vanta(p, 1200);
    await p.evaluate(() => { location.hash = 'ekonomi' }); await vanta(p, 1200);
    ok(fore > 0 && await antal() < fore, `attesten blev sparad fast man loggade ut (${fore} blev ${await antal()} att attestera)`);
    await p.context().close();
  };

  const inbjudan = async () => {
    const p = await ny(telefon);
    await p.goto(B + '?inbjudan=' + INB); await vanta(p, 1000);
    await p.getByLabel('Ditt namn').fill('Bertil Testberg'); await p.getByLabel('E-postadress').fill('bertil@exempel.se');
    await p.getByRole('button', { name: 'Skicka koden' }).click(); await vanta(p, 600);
    await p.reload(); await vanta(p, 1100);
    ok(await kodruta(p).isVisible() && (await p.locator('main, body').first().innerText()).includes('bertil@exempel.se'), 'inbjudan: startar appen om fortsätter man vid koden');
    await p.getByRole('button', { name: 'Ändra namnet eller adressen' }).click(); await vanta(p, 300);
    ok(await p.getByLabel('Ditt namn').inputValue() === 'Bertil Testberg' && await p.getByLabel('E-postadress').inputValue() === 'bertil@exempel.se', 'inbjudan: namnet och adressen går att rätta');
    await p.goto(B + '#logga-in'); await vanta(p, 900);
    ok(!(await kodruta(p).count()), 'en kod till en inbjudan dyker inte upp i den vanliga inloggningen');
    await p.context().close();
  };

  const boende = async () => {
    const p = await ny(telefon);
    await p.goto(B + '?formular=' + FORMULAR); await vanta(p, 1000);
    await p.getByLabel('Lägenhet').fill('1203'); await p.locator('#text').fill('Porten går inte igen.'); await vanta(p, 600);
    await p.reload(); await vanta(p, 1100);
    ok(await p.locator('#text').inputValue() === 'Porten går inte igen.' && await p.getByLabel('Lägenhet').inputValue() === '1203', 'boende: det man skrivit står kvar när sidan laddas om');
    ok(await p.evaluate(() => Object.keys(localStorage).every((k) => !k.startsWith('valv-utkast'))), 'boende: texten ligger bara i fliken och försvinner när den stängs');
    await p.context().close();
  };

  const dela = async () => {
    const p = await ny(telefon);
    await p.goto(B + '?visning#nyheter'); await vanta(p, 1600);
    await p.locator('main').getByRole('button', { name: 'Dela länken' }).click(); await vanta(p, 300);
    let d = await p.evaluate(() => window.__delat);
    ok(d.length === 1 && /[?]boende=[0-9a-f]+$/.test(d[0].url), 'telefonens egen delning öppnas med länken till de boendes sida');
    ok(!/skickad|delad\b/i.test(await p.locator('body').innerText().then((x) => x.split('Sidan för de boende').pop().slice(0, 700))), 'appen påstår inte att något är skickat');
    await p.goto(B + '?visning#moten'); await vanta(p, 1400);
    const k = p.locator('main').getByRole('button', { name: /kallelse/i }).first();
    if (await k.count()) { await k.click(); await vanta(p, 500) }
    const dk = p.locator('main').getByRole('button', { name: 'Dela kallelsen' }).first();
    await dk.click(); await vanta(p, 300); d = await p.evaluate(() => window.__delat);
    ok(d.length && /dagordning/i.test(d.at(-1).text), 'kallelsen delas med hela dagordningen');
    const q = await ny(telefon, 'fel');
    await q.goto(B + '?visning#nyheter'); await vanta(q, 1600);
    await q.locator('main').getByRole('button', { name: 'Dela länken' }).click(); await vanta(q, 400);
    ok(/kunde inte dela/.test(await q.locator('body').innerText()), 'går delningen inte att öppna säger appen det');
    const r = await ny(telefon, 'avbryt');
    await r.goto(B + '?visning#nyheter'); await vanta(r, 1600);
    await r.locator('main').getByRole('button', { name: 'Dela länken' }).click(); await vanta(r, 400);
    ok(!/kunde inte dela/.test(await r.locator('body').innerText()), 'den som ångrar sig i delningen får inget fel');
    const s = await ny({ viewport: { width: 1280, height: 900 }, locale: 'sv-SE' });
    await s.goto(B + '?visning#nyheter'); await vanta(s, 1600);
    ok(!(await s.getByRole('button', { name: 'Dela länken' }).count()) && await s.getByRole('button', { name: 'Kopiera länken' }).isVisible(), 'på dator finns bara Kopiera');

    // Protokollet: bytet av person är ett avbrott utan fråga, som när appen startar om.
    const som = async (namn) => { await s.getByLabel('Du ser appen som').selectOption({ label: namn }); await vanta(s, 1100) };
    const oppna = async () => { await s.evaluate(() => { location.hash = 'protokoll' }); await vanta(s, 900); await s.getByRole('button', { name: /Fortsätt skriva/ }).click(); await vanta(s, 900) };
    const punkt = () => s.locator('[data-test=protokoll-punkt] textarea').nth(1);
    await som('Erik Sandberg, sekreterare'); await oppna();
    const fran = await punkt().inputValue();
    await punkt().fill('Text som aldrig hann sparas.'); await vanta(s, 600);
    await som('Birgitta Holm, ordförande'); await oppna();
    ok(await punkt().inputValue() === fran && !(await s.locator('[data-test=utkast-rad]').count()), 'protokollet: ingen annan ser det osparade');
    await som('Erik Sandberg, sekreterare'); await oppna();
    ok(await punkt().inputValue() === 'Text som aldrig hann sparas.' && await s.locator('[data-test=utkast-rad]').isVisible(), 'protokollet: det osparade finns kvar hos den som skrev');
    await s.getByRole('button', { name: 'Spara utkastet' }).click(); await vanta(s, 900); await oppna();
    ok(await punkt().inputValue() === 'Text som aldrig hann sparas.' && !(await s.locator('[data-test=utkast-rad]').count()), 'protokollet: när det är sparat är utkastet borta');
    for (const x of [p, q, r, s]) await x.context().close();
  };

  // Hemsidan: den som hittar hit skickar den vidare till resten av styrelsen.
  const hemsida = async () => {
    const H = 'http://localhost:4190/?hem&resa=stilla', p = await ny(telefon), s = await ny({ viewport: { width: 1280, height: 900 } });
    await Promise.all([p.goto(H), s.goto(H)]); await vanta(p, 900);
    const kanon = await p.evaluate(() => document.querySelector('link[rel=canonical]').href);
    await p.locator('[data-dela]').click(); await vanta(p, 300);
    const d = await p.evaluate(() => window.__delat);
    ok(d.length === 1 && d[0].url === kanon && /prova utan konto/.test(d[0].text), 'hemsidan: telefonens delning öppnas med sidans adress');
    const m = decodeURIComponent(await s.locator('[data-dela]').getAttribute('href'));
    ok(m.startsWith('mailto:?subject=') && m.trim().endsWith(kanon), 'hemsidan: på dator öppnas ett färdigt mejl med adressen');
    for (const x of [p, s]) await x.context().close();
  };

  const alla = { konto, attest, hemsida, inbjudan, boende, dela };
  await Promise.all(Object.entries(alla).filter(([k]) => !process.argv[2] || process.argv[2] === k).map(([k, f]) => f().catch((e) => ok(false, `${k} stannade: ${e.message.split('\n')[0]}`))));
  ok(fel.length === 0, 'inga fel i konsolen' + (fel.length ? ': ' + fel.join(' | ').slice(0, 300) : ''));
  await b.close();
  console.log(`${n} kontroller, ${fail} fel`);
  if (fail) process.exit(1);
})();
