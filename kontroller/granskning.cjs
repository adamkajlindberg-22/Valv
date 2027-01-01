// Det nya i riktiga läget: Idag med numrerad lista, dokument och avtal, faktura för hand, svar till medlemmen, beslut, meny och läsläge.
const UT = require('./ut.cjs');
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const B = 'http://localhost:4180/';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const jwt = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'u1', exp, role: 'authenticated', aud: 'authenticated' }) + '.x';
const user = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'karin@exempel.se', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const iso = (n) => new Date(Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const S = UT;

(async () => {
  const b = await chromium.launch(); const fel = []; const anrop = [];
  const ok = (v, t) => console.log((v ? 'OK   ' : 'FEL  ') + t);
  const svara = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });
  let lage = 'aktiv';
  const fakturor = [
    { id: 'fa1', leverantor_id: 'l1', fakturanummer: 'T-1', belopp: 3200, bankgiro: '111-2222', forfaller: iso(9), status: 'att_attestera', sparr_skal: null, bankgiro_bekraftat_av: null, underlag: 'f1/fakturor/a.jpg', inlagd_av: 'p1', leverantorer: { namn: 'Testmåleri AB' }, attester: [] },
    { id: 'fa2', leverantor_id: 'l2', fakturanummer: 'T-2', belopp: 8100, bankgiro: '333-4444', forfaller: iso(12), status: 'att_attestera', sparr_skal: null, bankgiro_bekraftat_av: null, underlag: 'f1/fakturor/b.pdf', inlagd_av: 'p2', leverantorer: { namn: 'Testvärme AB' }, attester: [] },
  ];
  const arenden = [
    { id: 'a2', rubrik: 'Fråga från lägenhet 1204', kategori: 'fraga', meddelande: 'Får man sätta upp en markis?', avsandare_namn: 'Prov Andersson', avsandare_kontakt: 'prov@exempel.se', skapad: iso(-3) + 'T09:00:00Z', status: 'nytt', svar: null, svar_via: null, besvarad: null, besvarad_av: null },
    { id: 'a3', rubrik: 'Meddelande från lägenhet 1301', kategori: 'ovrigt', meddelande: 'Tack för cykelparkeringen.', avsandare_namn: 'Exempel Nilsson', avsandare_kontakt: null, skapad: iso(-1) + 'T09:00:00Z', status: 'nytt', svar: null, svar_via: null, besvarad: null, besvarad_av: null },
    { id: 'a4', rubrik: 'Felanmälan från lägenhet 1102', kategori: 'felanmalan', meddelande: 'Lampan i trapphuset är trasig.', avsandare_namn: 'Testa Persson', avsandare_kontakt: '070-000 00 01', skapad: iso(-5) + 'T09:00:00Z', status: 'pagar', svar: 'Fastighetsskötaren byter den på torsdag.', svar_via: 'telefon', besvarad: iso(-4) + 'T10:00:00Z', besvarad_av: 'p2' },
  ];
  const beslut = [
    { id: 'b1', beslutstext: 'Byta lås till cykelrummet', ansvarig_person_id: 'p1', uppfoljning: iso(5), status: 'beslutat' },
    { id: 'b2', beslutstext: 'Begära offert på takomläggning', ansvarig_person_id: 'p2', uppfoljning: iso(40), status: 'beslutat' },
  ];
  const avtal = [{ id: 'av1', motpart: 'Testsopor AB', slut: iso(110), sag_upp_senast: iso(20), uppsagningstid_manader: 3, dokument_id: 'd1' }];
  const dokument = [{ id: 'd1', titel: 'Avtal sophämtning', typ: 'avtal', datum: '2025-04-01', filvag: 'f1/dokument/s.pdf', uppladdad: '2026-11-01T10:00:00Z' }];

  const hanterare = async (route) => {
    const req = route.request(); const u = new URL(req.url()); const m = req.method(); const p = u.pathname;
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    anrop.push(m + ' ' + p + u.search);
    const objekt = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
    const kropp = () => { const d = req.postData(); anrop.push('BODY ' + p + ' ' + (d && d.length < 2000 ? d : '[fil]')); return d; };
    if (p === '/auth/v1/otp') return svara(route, 200, {});
    if (p === '/auth/v1/verify') return svara(route, 200, { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r1', user });
    if (p === '/auth/v1/user') return svara(route, 200, user);
    if (p === '/rest/v1/personer' && u.search.includes('auth_user_id')) { const r = { id: 'p1', namn: 'Karin Kassör' }; return svara(route, 200, objekt ? r : [r]); }
    if (p === '/rest/v1/personer') return svara(route, 200, [{ id: 'p1', namn: 'Karin Kassör' }, { id: 'p2', namn: 'Anna Testsson' }]);
    if (p === '/rest/v1/roller' && u.search.includes('forening_id')) return svara(route, 200, [
      { id: 'r1', person_id: 'p1', roll: 'kassor', firmatecknare: true, mandat_fran: '2026-01-01', mandat_till: null, personer: { namn: 'Karin Kassör' } },
      { id: 'r2', person_id: 'p2', roll: 'ledamot', firmatecknare: false, mandat_fran: '2026-01-01', mandat_till: null, personer: { namn: 'Anna Testsson' } },
    ]);
    if (p === '/rest/v1/roller') return svara(route, 200, [{ roll: global.ROLL || 'kassor', mandat_fran: '2026-01-01', mandat_till: null, foreningar: { id: 'f1', namn: 'Brf Testlinden' } }]);
    if (p === '/rest/v1/rpc/far_hantera_roller') return svara(route, 200, true);
    if (p === '/rest/v1/rpc/registrera_besok') return svara(route, 204);
    if (p === '/rest/v1/rpc/abonnemang_lage') return svara(route, 200, lage);
    if (p === '/rest/v1/abonnemang') { const r = { prov_till: iso(-3), hushall: 30, betald_till: lage === 'aktiv' ? iso(200) : null, bestalld: null }; return svara(route, 200, objekt ? r : [r]); }
    if (p === '/rest/v1/inbjudningar') return svara(route, 200, []);
    if (p === '/rest/v1/attestordning') { const r = { grans: 25000 }; return svara(route, 200, objekt ? r : [r]); }
    if (p === '/rest/v1/fakturor' && u.search.includes('select=status')) { const r = { status: 'sparrad' }; return svara(route, 200, objekt ? r : [r]); }
    if (p === '/rest/v1/fakturor') return svara(route, 200, fakturor);
    if (p === '/rest/v1/attester' && m === 'POST') { kropp(); return svara(route, 201); }
    if (p === '/rest/v1/rpc/lagg_in_faktura') { kropp(); return svara(route, 200, 'fa9'); }
    if (p === '/rest/v1/arenden' && m === 'GET') return svara(route, 200, arenden.filter((a) => a.status !== 'klart'));
    if (p === '/rest/v1/rpc/svara_arende') {
      const d = JSON.parse(kropp()); const a = arenden.find((x) => x.id === d.p_arende);
      Object.assign(a, { svar: d.p_svar, svar_via: d.p_via, besvarad: new Date().toISOString(), besvarad_av: 'p1', status: 'pagar' });
      return svara(route, 204);
    }
    if (p === '/rest/v1/foreningar') { const r = { typ: 'brf', formular_nyckel: 'abcdef0123456789abcdef0123456789' }; return svara(route, 200, objekt ? r : [r]); }
    if (p === '/rest/v1/beslut' && m === 'GET') return svara(route, 200, beslut.filter((x) => x.status !== 'genomfort'));
    if (p === '/rest/v1/beslut' && m === 'POST') { const d = JSON.parse(kropp()); beslut.push({ id: 'b9', ...d, status: 'beslutat' }); return svara(route, 201); }
    if (p === '/rest/v1/beslut' && m === 'PATCH') { kropp(); const id = u.searchParams.get('id').replace('eq.', ''); beslut.find((x) => x.id === id).status = 'genomfort'; return svara(route, 204); }
    if (p === '/rest/v1/avtal_uppsagning') return svara(route, 200, avtal);
    if (p === '/rest/v1/avtal' && m === 'POST') { kropp(); return svara(route, 201); }
    if (p === '/rest/v1/rpc/spara_dokument') { const d = JSON.parse(kropp()); dokument.unshift({ id: 'd9', titel: d.p_titel, typ: d.p_typ, datum: d.p_datum, filvag: d.p_filvag, uppladdad: new Date().toISOString() }); if (d.p_motpart) avtal.push({ id: 'av9', motpart: d.p_motpart, slut: d.p_slut, sag_upp_senast: d.p_slut, uppsagningstid_manader: d.p_uppsagningstid, dokument_id: 'd9' }); return svara(route, 200, 'd9'); }
    if (p === '/rest/v1/dokument' && m === 'GET') return svara(route, 200, u.searchParams.get('borttagen') === 'not.is.null' ? dokument.filter((x) => x.borttagen) : dokument);
    if (p === '/rest/v1/dokument' && m === 'POST') { const d = JSON.parse(kropp()); dokument.unshift({ id: 'd9', ...d, uppladdad: new Date().toISOString() }); return svara(route, 201, objekt ? { id: 'd9' } : [{ id: 'd9' }]); }
    if (p.startsWith('/storage/v1/object/sign/dokument/')) { kropp(); return svara(route, 200, { signedURL: '/object/sign/dokument/' + p.slice('/storage/v1/object/sign/dokument/'.length) + '?token=tillfallig' }); }
    if (p.startsWith('/storage/v1/object/sign/')) return route.fulfill({ status: 200, contentType: 'text/plain', body: 'filen' });
    if (p.startsWith('/storage/v1/object/dokument/') && m === 'POST') { kropp(); return svara(route, 200, { Key: 'dokument/' + p.split('/dokument/')[1], Id: 'x' }); }
    if (/^\/rest\/v1\/(behorigheter|besiktningar|besiktningsanmarkningar|ansokningar|platser|platsinnehav|platsko|platsregler|arshjul)$/.test(p) || (p === '/rest/v1/lan' && !global.UTAN_LAN)) return svara(route, 200, []);
    return svara(route, 404, { message: 'okänt' });
  };

  const ny = async (bredd = 390) => {
    const c = await b.newContext({ viewport: { width: bredd, height: 844 } });
    await c.route('https://valv.test/**', hanterare);
    const p = await c.newPage();
    p.on('pageerror', (e) => fel.push(e.message));
    p.on('console', (m) => m.type() === 'error' && !m.text().includes('Failed to load resource') && !m.text().includes('mailto') && fel.push(m.text()));
    await p.goto(B); await p.waitForTimeout(700);
    await (async () => { const sb = p.locator('[data-test=valkommen]'); await sb.or(p.getByLabel('E-postadress')).first().waitFor().catch(() => {}); if (await sb.isVisible().catch(() => false)) await p.getByRole('button', { name: 'Logga in', exact: true }).click(); })(); await p.getByLabel('E-postadress').fill('karin@exempel.se');
    await p.getByRole('button', { name: 'Skicka kod' }).click(); await p.waitForTimeout(400);
    await p.getByLabel('Koden från mejlet').fill('123456');
    await p.getByRole('button', { name: 'Logga in' }).click(); await p.waitForTimeout(1300);
    return p;
  };
  const meny = async (p, titel) => {
    await p.getByRole('button', { name: 'Meny', exact: true }).click(); await p.waitForTimeout(600);
    await p.getByRole('button', { name: new RegExp('^' + titel + '(?!s )') }).click(); await p.waitForTimeout(1000);
  };
  const ryms = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  arenden.push({ id: 'a5', rubrik: 'Fråga från lägenhet 1401', kategori: 'fraga', meddelande: 'Hej', avsandare_namn: 'Lura Lurén', avsandare_kontakt: 'x@exempel.se?cc=elak@exempel.se', skapad: iso(-2) + 'T09:00:00Z', status: 'nytt', svar: null, svar_via: null, besvarad: null, besvarad_av: null });
  arenden.push({ id: 'a6', rubrik: 'Fråga från lägenhet 1501', kategori: 'fraga', meddelande: 'Brev tack', avsandare_namn: 'Brev Bengtsson', avsandare_kontakt: null, skapad: iso(-6) + 'T09:00:00Z', status: 'pagar', svar: 'Hej Brev. Vi återkommer.', svar_via: 'brev', besvarad: iso(-5) + 'T10:00:00Z', besvarad_av: 'p1' });

  // 1. Ångra: rutan försvinner när tiden är slut även om musen är över den, och Ångra i tid fungerar.
  let p = await ny(390);
  await p.evaluate(() => { location.hash = 'ekonomi'; }); await p.waitForTimeout(900);
  ok(await p.getByText('Bankgiro 333-4444').isVisible() && await p.getByText('Bankgiro 111-2222').isVisible(), 'bankgirot står vid varje faktura');
  await p.locator('li', { hasText: 'Testvärme AB' }).getByRole('button', { name: 'Attestera' }).click(); await p.waitForTimeout(300);
  await p.getByRole('button', { name: 'Ångra' }).hover();
  await p.waitForTimeout(10600);
  ok(!(await p.getByRole('button', { name: 'Ångra' }).count()), 'ångra-rutan försvinner när tiden är slut, även med musen över den');
  ok(anrop.some((a) => a.startsWith('BODY /rest/v1/attester') && a.includes('fa2')), 'attesten sparades när tiden gick ut');
  await p.getByRole('button', { name: 'Lägg in en faktura' }).click(); await p.waitForTimeout(300);
  ok(await p.getByText('Välj foto eller fil').isVisible() && await p.getByText('Ingen fil vald ännu').isVisible(), 'filväljaren är på svenska');
  await p.locator('input[type=file]').setInputFiles({ name: 'faktura-mars.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') }); await p.getByText('faktura-mars.pdf').waitFor({ timeout: 5000 }).catch(() => {});
  ok(await p.getByText('faktura-mars.pdf').isVisible() && await p.getByText('Välj en annan fil').isVisible(), 'det valda filnamnet syns');
  await p.getByLabel('Leverantör', { exact: true }).fill('Test AB'); await p.getByLabel('Fakturanummer').fill('9');
  await p.getByLabel('Belopp att betala, i kronor').fill('1e3'); await p.getByLabel('Bankgiro').fill('1112222'); await p.getByLabel('Förfallodag').fill(iso(10));
  await p.getByRole('button', { name: 'Spara fakturan' }).click(); await p.waitForTimeout(400);
  ok(await p.getByText(/Skriv beloppet att betala/).isVisible() && !anrop.some((a) => a.includes('lagg_in_faktura')), 'ett belopp som 1e3 godtas inte');
  ok(await p.evaluate(() => { const f = document.activeElement, t = [...document.querySelectorAll('form [role=alert]')].find((e) => e.textContent.includes('Skriv beloppet')); if (!t) return false; const a = f.getBoundingClientRect(), b = t.getBoundingClientRect(); return f.dataset.falt === 'belopp' && b.top >= a.bottom - 1 && b.top - a.bottom < 40 && b.bottom <= innerHeight }), 'felet står under fältet det gäller, och syns på skärmen');
  await p.getByLabel('Belopp att betala, i kronor').fill('1200'); await p.getByRole('button', { name: 'Spara fakturan' }).click(); await p.waitForTimeout(400);
  ok(await p.evaluate(() => { const t = [...document.querySelectorAll('form [role=alert]')].find((e) => e.textContent.includes('Svara på vad fakturan gäller')); if (!t) return false; const b = t.getBoundingClientRect(); return document.activeElement.name === 'grund' && b.top >= 0 && b.bottom <= innerHeight }), 'frågan om vad fakturan gäller rullas fram när den saknar svar');
  await p.getByLabel('Någon i styrelsen beställde').check(); await p.getByLabel('Vem beställde?').selectOption({ index: 1 });
  await p.getByLabel('Belopp att betala, i kronor').fill('1 234,50'); await p.getByRole('button', { name: 'Spara fakturan' }).click(); await p.waitForTimeout(1200);
  ok(anrop.some((a) => a.startsWith('BODY /rest/v1/rpc/lagg_in_faktura') && a.includes('"p_belopp":1234.5')), 'ett vanligt belopp med komma godtas');

  // 2. Ärenden: e-post som inte är en riktig adress blir ingen länk, brev kan skrivas ut igen, popup som stoppas sägs.
  await p.evaluate(() => { location.hash = 'arenden'; }); await p.waitForTimeout(900);
  ok(!(await p.locator('a[href^="mailto:x@exempel.se?cc"]').count()) && await p.getByText('x@exempel.se?cc=elak@exempel.se').isVisible(), 'en kontakt med inbakade fält blir ingen e-postlänk');
  ok(/Kom in \d+ [a-z]+/.test(await p.locator('li', { hasText: 'Felanmälan från lägenhet 1102' }).innerText()) && !(await p.locator('li', { hasText: 'Felanmälan från lägenhet 1102' }).getByText(/Har väntat/).count()), 'ett besvarat ärende säger när det kom in, inte hur länge det väntat');
  await p.evaluate(() => { window.open = () => null; });
  await p.locator('li', { hasText: 'Fråga från lägenhet 1501' }).getByRole('button', { name: 'Skriv ut brevet igen' }).click(); await p.waitForTimeout(400);
  ok(await p.getByText(/Webbläsaren stoppade fönstret med brevet/).isVisible(), 'stoppar webbläsaren brevet sägs det, och hur man gör');
  const ruta = p.locator('li', { hasText: 'Fråga från lägenhet 1401' });
  await ruta.getByRole('button', { name: 'Svara medlemmen' }).click(); await p.waitForTimeout(300);
  ok(await ruta.getByText('Brev i brevlådan').isVisible() && !(await ruta.getByText(/E-post till/).count()), 'utan riktig e-post erbjuds brev');
  await ruta.getByRole('button', { name: 'Spara och skriv ut brevet' }).click(); await p.waitForTimeout(800);
  ok(await p.getByText(/Svaret är sparat\. Webbläsaren stoppade fönstret/).isVisible(), 'svaret sparas och det sägs att brevet stoppades');
  await p.context().close();

  // 3. Överlämningen: obesvarade och besvarade för sig, beslut och avtal med, och rätt väg till uppgifterna.
  p = await ny(390);
  global.UTAN_LAN = true;
  await p.evaluate(() => { location.hash = 'overlamning'; });
  await p.getByText('Överlämningen gick inte att hämta').waitFor({ timeout: 8000 }).catch(() => {});
  ok(await p.getByText('Överlämningen gick inte att hämta').isVisible() && !(await p.getByText('Det som väntar').count()), 'går något inte att hämta visas ingen överlämning där något saknas');
  global.UTAN_LAN = false;
  await p.getByRole('button', { name: 'Försök igen' }).click(); await p.getByText('Det som väntar').waitFor({ timeout: 8000 }).catch(() => {});
  const t = await p.locator('main').innerText();
  ok(/ärenden från medlemmarna väntar på svar/.test(t) && /besvarat men inte avslutat|besvarade men inte avslutade/.test(t), 'överlämningen skiljer obesvarade från besvarade ärenden');
  ok(t.includes('Byta lås till cykelrummet') && t.includes('Testsopor AB, säg upp senast'), 'överlämningen tar med beslut och avtal');
  ok(t.includes('under Meny, Föreningen, i Ta ut föreningens uppgifter'), 'överlämningen pekar på rätt plats för att ta ut uppgifterna');
  await p.context().close();

  // 4. Revisorn ser fakturorna men får inga knappar som inte fungerar.
  global.ROLL = 'revisor';
  p = await ny(390);
  ok(await p.getByText(/fakturor väntar på attest|En faktura väntar på attest/).count() > 0 && !(await p.getByText(/på din attest/).count()), 'revisorn får inte höra att fakturor väntar på hennes attest');
  await p.evaluate(() => { location.hash = 'ekonomi'; }); await p.waitForTimeout(900);
  ok(!(await p.getByRole('button', { name: 'Attestera' }).count()) && !(await p.getByRole('button', { name: 'Lägg in en faktura' }).count()), 'revisorn ser ingen Attestera och ingen Lägg in en faktura');
  await p.context().close();
  global.ROLL = 'suppleant';
  p = await ny(390);
  await p.evaluate(() => { location.hash = 'ekonomi'; }); await p.waitForTimeout(900);
  ok(!(await p.getByRole('button', { name: 'Attestera' }).count()) && await p.getByRole('button', { name: 'Lägg in en faktura' }).count() === 1, 'suppleanten kan lägga in men inte attestera');
  await p.context().close();

  console.log('fel: ' + JSON.stringify(fel));
  await b.close();
})();
