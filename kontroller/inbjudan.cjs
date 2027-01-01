// Inbjudan av ledamöter i det riktiga läget, med Supabase simulerat.
const UT = require('./ut.cjs');
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const B = 'http://localhost:4180/';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const jwt = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'u1', exp, role: 'authenticated', aud: 'authenticated' }) + '.c2lnbmF0dXJl';
const user = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'karin@exempel.se', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const INB = 'c'.repeat(64);
const NY = 'd'.repeat(64);

(async () => {
  const b = await chromium.launch(); const fel = []; const anrop = [];
  const ok = (v, t) => { console.log((v ? 'OK   ' : 'FEL  ') + t); if (!v) process.exitCode = 1; };
  const svara = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body), headers: { 'access-control-allow-origin': '*' } });
  let far = true; let harPerson = true; let funktion = 'ok'; let tackaSvar = null;
  const inbjudningar = [
    { id: 'i1', roll: 'ledamot', epost: null, giltig_till: new Date(Date.now() + 9 * 864e5).toISOString(), skapad: new Date(Date.now() - 864e5).toISOString() },
    { id: 'i2', roll: 'suppleant', epost: 'ny@exempel.se', giltig_till: new Date(Date.now() + 9 * 864e5).toISOString(), skapad: new Date(Date.now() - 5 * 864e5).toISOString() },
  ];

  const hanterare = async (route) => {
    const req = route.request(); const u = new URL(req.url()); const m = req.method();
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    anrop.push(m + ' ' + u.pathname + u.search);
    if (req.postData()) anrop.push('BODY ' + req.postData());
    const objekt = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
    if (u.pathname === '/auth/v1/otp') return svara(route, 200, {});
    if (u.pathname === '/auth/v1/verify') return svara(route, 200, { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r1', user });
    if (u.pathname === '/auth/v1/user') return svara(route, 200, user);
    if (u.pathname === '/auth/v1/logout') return svara(route, 204);
    if (u.pathname === '/rest/v1/personer' && u.search.includes('auth_user_id')) { const r = harPerson ? { id: 'p1', namn: 'Karin Kassör' } : null; return svara(route, 200, objekt ? r : (r ? [r] : [])); }
    if (u.pathname === '/rest/v1/roller' && u.search.includes('forening_id')) return svara(route, 200, [
      { id: 'r2', person_id: 'p3', roll: 'ledamot', firmatecknare: false, mandat_fran: '2026-01-01', mandat_till: null, personer: { namn: 'Bertil Testberg' } },
      { id: 'r1', person_id: 'p1', roll: 'kassor', firmatecknare: true, mandat_fran: '2026-01-01', mandat_till: null, personer: { namn: 'Karin Kassör' } },
      { id: 'r3', person_id: 'p4', roll: 'ordforande', firmatecknare: false, mandat_fran: '2025-06-01', mandat_till: `${Number(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }).slice(0, 4)) + 1}-06-30`, personer: { namn: 'Olle Provsson' } },
      { id: 'r4', person_id: 'p5', roll: 'ledamot', firmatecknare: false, mandat_fran: '2024-01-01', mandat_till: '2025-06-30', personer: { namn: 'Gammal Avgången' } },
      { id: 'r5', person_id: 'p6', roll: 'boende', firmatecknare: false, mandat_fran: '2024-01-01', mandat_till: null, personer: { namn: 'Boende Exempel' } },
    ]);
    if (u.pathname === '/rest/v1/roller') return svara(route, 200, [{ roll: 'kassor', mandat_fran: '2026-01-01', mandat_till: null, foreningar: { id: 'f1', namn: 'Brf Testlinden' } }]);
    if (u.pathname === '/rest/v1/rpc/far_hantera_roller') return svara(route, 200, far);
    if (u.pathname === '/rest/v1/inbjudningar' && m === 'GET') return svara(route, 200, inbjudningar);
    if (u.pathname === '/rest/v1/inbjudningar' && m === 'DELETE') return svara(route, 204);
    if (u.pathname === '/rest/v1/rpc/bjud_in') return svara(route, 200, NY);
    if (u.pathname === '/rest/v1/rpc/forny_inbjudan') return svara(route, 200, 'f'.repeat(64));
    if (u.pathname === '/rest/v1/rpc/inbjudan_info') {
      const k = JSON.parse(req.postData()).p_nyckel;
      return svara(route, 200, k === INB ? [{ forening: 'Brf Testlinden', roll: 'ledamot', giltig_till: new Date(Date.now() + 9 * 864e5).toISOString(), inbjuden_av: 'Olle Provsson' }] : []);
    }
    if (u.pathname === '/functions/v1/ta-emot-inbjudan') {
      if (funktion === 'last') return svara(route, 410, { fel: 'Inbjudan gäller inte längre, eller är redan använd med en annan e-postadress. Be den som bjöd in dig om en ny.' });
      return svara(route, 200, { ok: true });
    }
    if (u.pathname === '/rest/v1/rpc/tacka_ja') {
      if (tackaSvar) return svara(route, 403, { code: '42501', message: tackaSvar, details: null, hint: null });
      return svara(route, 200, 'f1');
    }
    if (['/rest/v1/fakturor', '/rest/v1/arenden'].includes(u.pathname)) return svara(route, 200, []);
    if (u.pathname === '/rest/v1/attestordning') return svara(route, 200, objekt ? { grans: 25000 } : [{ grans: 25000 }]);
    return svara(route, 404, { message: 'okänt' });
  };

  const ny = async (bredd = 390) => {
    const c = await b.newContext({ viewport: { width: bredd, height: 844 } });
    await c.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: B });
    const p = await c.newPage();
    p.on('pageerror', (e) => fel.push(e.message));
    p.on('console', (msg) => msg.type() === 'error' && !msg.text().includes('Failed to load resource') && fel.push(msg.text()));
    await p.route('https://valv.test/**', hanterare);
    return p;
  };

  // 1. Kassören som firmatecknare bjuder in
  const p = await ny();
  await p.goto(B); await p.waitForTimeout(800);
  await (async () => { const sb = p.locator('[data-test=valkommen]'); await sb.or(p.getByLabel('E-postadress')).first().waitFor().catch(() => {}); if (await sb.isVisible().catch(() => false)) await p.getByRole('button', { name: 'Logga in', exact: true }).click(); })(); await p.getByLabel('E-postadress').fill('karin@exempel.se');
  await p.getByRole('button', { name: 'Skicka kod' }).click(); await p.waitForTimeout(400);
  await p.getByLabel('Koden från mejlet').fill('123456');
  await p.getByRole('button', { name: 'Logga in' }).click(); await p.waitForTimeout(1200);
  ok(await p.getByRole('button', { name: 'Meny', exact: true }).isVisible(), 'menyn längst ner har Meny');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), 'menyn med fyra sidor får plats på mobilen');
  await p.getByRole('button', { name: 'Meny', exact: true }).click(); await p.waitForTimeout(700);
  await p.getByRole('button', { name: /^Styrelsen\b/ }).click(); await p.waitForTimeout(1000);
  ok(await p.getByRole('heading', { name: 'Styrelsen', level: 1 }).isVisible(), 'sidan Styrelsen öppnas');
  const namn = await p.locator('main ul').first().locator('li > span:first-child').allInnerTexts();
  ok(JSON.stringify(namn) === JSON.stringify(['Olle Provsson', 'Karin Kassör (du)', 'Bertil Testberg']), 'ordföranden först, sedan kassören, avgångna och boende syns inte: ' + namn.join(', '));
  ok(await p.getByText('Kassör, firmatecknare').isVisible(), 'firmatecknare står ut');
  ok(await p.getByText('Uppdraget gäller till 30 juni').isVisible(), 'mandattiden visas');
  ok(await p.getByText('Ingen har tackat ja än.', { exact: false }).isVisible(), 'väntande inbjudan utan adress');
  ok(await p.getByText(/Till ny@exempel.se, som inte har tackat ja än/).isVisible(), 'väntande inbjudan visar adressen den gäller');
  ok(await p.locator('button.bg-ink, button[class*="primar"]').count() <= 1, 'högst en primär knapp');

  const form = p.locator('[data-test=bjud-in-styrelsen]');
  ok(await form.locator('li').count() === 1, 'en styrelse som redan är igång börjar med en rad');
  await p.getByRole('button', { name: 'Skapa inbjudan' }).click(); await p.waitForTimeout(500);
  ok(!anrop.some((a) => a.startsWith('POST /rest/v1/rpc/bjud_in')), 'utan e-postadress skapas ingen inbjudan');
  ok(await p.getByText('Skriv minst en e-postadress').isVisible(), 'det står vad som saknas');
  await form.locator('select').first().selectOption('suppleant');
  await form.getByLabel('E-post').first().fill('Supp.Leant@Exempel.se');
  await p.getByRole('button', { name: 'Skapa inbjudan' }).click(); await p.waitForTimeout(800);
  ok(anrop.some((a) => a.startsWith('BODY ') && a.includes('"p_roll":"suppleant"') && a.includes('"p_epost":"Supp.Leant@Exempel.se"') && a.includes('"p_forening":"f1"')), 'inbjudan skapas i databasen med roll och e-postadress');
  ok(await p.getByText('Inbjudan som suppleant är skapad').isVisible(), 'det står vad som hände');
  ok(await p.getByText(B + '?inbjudan=' + NY).isVisible(), 'länken visas');
  ok(await p.getByText(/Länken visas bara nu|Länkarna visas bara nu/).isVisible(), 'det står vad som händer sedan');
  const href = await p.getByRole('link', { name: 'Skicka med mejl' }).getAttribute('href');
  ok(href.startsWith('mailto:' + encodeURIComponent('supp.leant@exempel.se') + '?subject=') && decodeURIComponent(href).includes('?inbjudan=' + NY) && decodeURIComponent(href).includes('Karin Kassör'), 'mejlet går till adressen och har länken och avsändarens namn');
  await p.getByRole('button', { name: 'Kopiera länken' }).click(); await p.waitForTimeout(300);
  ok(await p.evaluate(() => navigator.clipboard.readText()) === B + '?inbjudan=' + NY, 'länken kopieras');
  if (process.env.BILD) await p.screenshot({ path: UT + 'styrelsen.png', fullPage: true });
  await p.getByRole('button', { name: 'Bjud in fler' }).click(); await p.waitForTimeout(200);
  ok(await p.getByRole('button', { name: 'Skapa inbjudan' }).isVisible(), 'man kan bjuda in fler');
  ok(await p.getByText('Inget svar på mer än tre dagar').count() === 1, 'en inbjudan utan svar på fem dagar är markerad');
  await p.locator('li', { hasText: 'ny@exempel.se' }).getByRole('button', { name: 'Ny länk' }).click(); await p.waitForTimeout(800);
  ok(anrop.includes('BODY ' + JSON.stringify({ p_inbjudan: 'i2' })), 'skicka igen ber databasen om en ny länk');
  ok(await p.getByText('En ny länk är skapad').isVisible() && await p.getByText(/Den gamla länken fungerar inte längre/).isVisible(), 'det står att den gamla länken slutar fungera');
  ok(await p.getByText(B + '?inbjudan=' + 'f'.repeat(64)).isVisible(), 'den nya länken visas');
  await p.getByRole('button', { name: 'Bjud in fler' }).click(); await p.waitForTimeout(300);

  const rad = p.locator('li', { hasText: 'Ingen har tackat ja än' });
  await rad.getByRole('button', { name: 'Dra tillbaka' }).click(); await p.waitForTimeout(300);
  ok(await p.getByText(/dras tillbaka om tio sekunder/).isVisible(), 'det står att inbjudan dras tillbaka om tio sekunder');
  await p.getByRole('button', { name: 'Ångra' }).click(); await p.waitForTimeout(10800);
  ok(!anrop.some((a) => a.startsWith('DELETE')), 'ångrad inbjudan tas aldrig bort');
  await p.locator('li', { hasText: 'Ingen har tackat ja än' }).getByRole('button', { name: 'Dra tillbaka' }).click(); await p.waitForTimeout(500);
  ok(!anrop.some((a) => a.startsWith('DELETE')), 'inget tas bort under ångra-tiden');
  await p.waitForTimeout(10800);
  ok(anrop.some((a) => a.startsWith('DELETE /rest/v1/inbjudningar?id=eq.i1')), 'efter tio sekunder tas inbjudan bort');

  // 2. En ledamot utan rätt att bjuda in
  far = false;
  const foreReload = anrop.length;
  await p.reload(); await p.waitForTimeout(1200);
  ok(await p.getByText('Ordföranden och firmatecknarna bjuder in nya ledamöter.').isVisible(), 'vanlig ledamot får en förklaring');
  ok(await p.getByRole('button', { name: 'Skapa inbjudan' }).count() === 0, 'vanlig ledamot ser inget formulär');
  ok(!anrop.slice(foreReload).some((a) => a.startsWith('GET /rest/v1/inbjudningar')), 'vanlig ledamot hämtar inga inbjudningar');
  far = true;

  // 3. Den inbjudna tackar ja, utan konto
  const q = await ny();
  await q.goto(B + '?inbjudan=' + INB); await q.waitForTimeout(1000);
  ok(await q.getByRole('heading', { name: 'Välkommen till styrelsen i Brf Testlinden' }).isVisible(), 'inbjudan visar föreningen');
  ok(await q.getByText(/Olle Provsson har bjudit in dig som ledamot\. Inbjudan gäller till \d{1,2} [a-zåäö]+/).isVisible(), 'inbjudan visar vem som bjöd in, roll och sista dag');
  await q.getByRole('button', { name: 'Skicka kod' }).click(); await q.waitForTimeout(300);
  ok(!anrop.some((a) => a.includes('ta-emot-inbjudan')), 'tomt formulär skickas inte');
  await q.getByLabel('Ditt namn').fill('Nyfiken Testare');
  await (async () => { const sb = q.locator('[data-test=valkommen]'); await sb.or(q.getByLabel('E-postadress')).first().waitFor().catch(() => {}); if (await sb.isVisible().catch(() => false)) await q.getByRole('button', { name: 'Logga in', exact: true }).click(); })(); await q.getByLabel('E-postadress').fill('Nyfiken@Exempel.se');
  funktion = 'last';
  await q.getByRole('button', { name: 'Skicka kod' }).click(); await q.waitForTimeout(800);
  ok(await q.getByText(/redan använd med en annan e-postadress/).isVisible(), 'serverns svenska förklaring visas');
  const otpForst = anrop.filter((a) => a.startsWith('POST /auth/v1/otp')).length;
  funktion = 'ok';
  await q.getByRole('button', { name: 'Skicka kod' }).click(); await q.waitForTimeout(800);
  ok(anrop.includes('BODY ' + JSON.stringify({ nyckel: INB, epost: 'Nyfiken@Exempel.se' })), 'servern får nyckeln och adressen');
  const otp = anrop.filter((a) => a.startsWith('POST /auth/v1/otp')).length;
  ok(otp === otpForst + 1, 'koden begärs först när servern har sagt ja');
  ok(anrop.some((a) => a.startsWith('BODY') && a.includes('"create_user":false')), 'koden skapar aldrig konton själv');
  ok(await q.getByText(/Mejlet är skickat till Nyfiken@Exempel.se/).isVisible(), 'det står vart koden gick');
  await q.getByRole('button', { name: 'Skicka ett nytt mejl' }).click(); await q.waitForTimeout(500);
  ok(await q.getByText(/Ett nytt mejl är skickat/).isVisible(), 'en ny kod kan skickas');
  await q.getByLabel('Koden från mejlet').fill('654 321');
  await q.getByRole('button', { name: 'Tacka ja' }).click(); await q.waitForTimeout(1500);
  ok(anrop.includes('BODY ' + JSON.stringify({ p_nyckel: INB, p_namn: 'Nyfiken Testare' })), 'tacka ja skickar nyckel och namn');
  ok(q.url() === B + '#idag', 'efter ja hamnar man på Idag utan nyckeln i adressen: ' + q.url());
  ok(await q.getByRole('heading', { name: 'Hej Karin' }).isVisible(), 'inloggad direkt');

  // 4. Redan inloggad, men inbjudan gäller en annan adress
  tackaSvar = 'Inbjudan är skickad till en annan e-postadress';
  await q.goto(B + '?inbjudan=' + INB); await q.waitForTimeout(1200);
  ok(await q.getByText(/Du är inloggad som karin@exempel.se/).isVisible(), 'inloggad ser vem den är inloggad som');
  ok(await q.getByLabel('Ditt namn').count() === 0, 'den som redan finns behöver inte skriva namn');
  await q.getByRole('button', { name: 'Tacka ja' }).click(); await q.waitForTimeout(800);
  ok(await q.getByText('Inbjudan är skickad till en annan e-postadress').isVisible(), 'databasens förklaring visas');
  ok(anrop.includes('BODY ' + JSON.stringify({ p_nyckel: INB, p_namn: null })), 'inloggad skickar inget namn');
  tackaSvar = null;

  // 5. Fel eller gammal länk
  const r = await ny();
  const fore = anrop.length;
  await r.goto(B + '?inbjudan=hej'); await r.waitForTimeout(800);
  ok(await r.getByRole('heading', { name: 'Inbjudan gäller inte längre' }).isVisible(), 'felskriven länk förklaras');
  ok(!anrop.slice(fore).some((a) => a.includes('inbjudan_info')), 'felskriven länk frågar inte databasen');
  await r.goto(B + '?inbjudan=' + 'e'.repeat(64)); await r.waitForTimeout(1000);
  ok(await r.getByRole('heading', { name: 'Inbjudan gäller inte längre' }).isVisible(), 'använd eller gammal länk förklaras');
  ok(await r.evaluate(() => document.documentElement.scrollWidth <= 390), 'sidorna får plats på mobilen');

  // 6. Länken i Supabases vanliga mejl i stället för koden
  const l = await ny();
  const lank = '#access_token=' + jwt + '&expires_at=' + exp + '&expires_in=3600&refresh_token=r1&token_type=bearer&type=magiclink';
  await l.goto(B + lank); await l.waitForTimeout(1500);
  ok(await l.getByRole('heading', { name: 'Hej Karin' }).isVisible(), 'länken i mejlet loggar in');
  ok(!l.url().includes('access_token'), 'inloggningen tas bort ur adressen: ' + l.url());
  const g = await ny();
  await g.goto(B + '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'); await g.waitForTimeout(1200);
  ok(await g.getByText('Länken i mejlet är för gammal eller redan använd. Be om ett nytt mejl.').isVisible(), 'gammal länk förklaras på svenska');
  ok(await g.getByRole('heading', { name: 'Logga in' }).isVisible() && !g.url().includes('error'), 'man kan be om ett nytt mejl direkt');
  // Den inbjudna klickar på länken i stället för att skriva koden
  const n = await ny();
  await n.goto(B + '?inbjudan=' + INB); await n.waitForTimeout(1000);
  await n.getByLabel('Ditt namn').fill('Länk Klickare');
  await (async () => { const sb = n.locator('[data-test=valkommen]'); await sb.or(n.getByLabel('E-postadress')).first().waitFor().catch(() => {}); if (await sb.isVisible().catch(() => false)) await n.getByRole('button', { name: 'Logga in', exact: true }).click(); })(); await n.getByLabel('E-postadress').fill('lank@exempel.se');
  await n.getByRole('button', { name: 'Skicka kod' }).click(); await n.waitForTimeout(800);
  ok(anrop.some((a) => a.startsWith('POST /auth/v1/otp') && a.includes('redirect_to=' + encodeURIComponent(B + '?inbjudan=' + INB))), 'länken i mejlet leder tillbaka till inbjudan');
  harPerson = false;
  await n.goto('about:blank'); // länken i mejlet öppnar en ny sida
  await n.goto(B + '?inbjudan=' + INB + lank); await n.waitForTimeout(1500);
  ok(await n.getByText(/Du är inloggad som/).isVisible(), 'efter länken är den inbjudna inloggad på inbjudan');
  ok(await n.getByLabel('Ditt namn').inputValue() === 'Länk Klickare', 'namnet som skrevs står kvar');
  ok(!n.url().includes('access_token') && n.url().includes('?inbjudan='), 'inloggningen tas bort ur adressen men inbjudan står kvar');
  await n.getByRole('button', { name: 'Tacka ja' }).click(); await n.waitForTimeout(1200);
  ok(anrop.includes('BODY ' + JSON.stringify({ p_nyckel: INB, p_namn: 'Länk Klickare' })), 'tacka ja med namnet');
  harPerson = true;

  console.log('sidfel:', fel);
  await b.close();
})();
