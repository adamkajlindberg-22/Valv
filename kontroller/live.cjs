// Det riktiga läget i webbläsaren, med Supabase simulerat: inloggning med kod, Idag, attest och nytt bankgiro.
const UT = require('./ut.cjs');
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const B = 'http://localhost:4180/';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const jwt = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'u1', exp, role: 'authenticated', aud: 'authenticated' }) + '.x';
const user = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'karin@exempel.se', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };

(async () => {
  const b = await chromium.launch(); const fel = []; const anrop = [];
  const ok = (v, t) => console.log((v ? 'OK   ' : 'FEL  ') + t);
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  p.on('pageerror', (e) => fel.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !m.text().includes('Failed to load resource') && fel.push(m.text()));

  const fakturor = [
    { id: 'fa1', leverantor_id: 'l1', fakturanummer: 'T-1001', belopp: 18750, bankgiro: '111-2222', forfaller: '2026-12-12', status: 'att_attestera', sparr_skal: null, bankgiro_bekraftat_av: null, leverantorer: { namn: 'Testgrens Fastighetsservice' }, attester: [] },
    { id: 'fa3', leverantor_id: 'l3', fakturanummer: 'T-1003', belopp: 9400, bankgiro: '5512-0937', forfaller: '2026-12-20', status: 'sparrad', sparr_skal: 'Bankgirot 5512-0937 skiljer sig från det kända 274-8810. Ring numret i avtalet, inte numret på fakturan.', bankgiro_bekraftat_av: null, leverantorer: { namn: 'Testkraft Hiss AB' }, attester: [] },
    { id: 'fa4', leverantor_id: 'l4', fakturanummer: 'T-1004', belopp: 46250, bankgiro: '555-6666', forfaller: '2026-12-22', status: 'att_attestera', sparr_skal: null, bankgiro_bekraftat_av: null, leverantorer: { namn: 'Testlumen El AB' }, attester: [{ person_id: 'p2' }] },
  ];
  const dagar = (n) => new Date(Date.now() - n * 864e5).toISOString();
  const arenden = [
    { id: 'a1', rubrik: 'Felanmälan från lägenhet 1102', kategori: 'felanmalan', meddelande: 'Lampan i trapphuset på plan 2 är trasig.', avsandare_namn: 'Testa Persson', avsandare_kontakt: '070-000 00 01', skapad: dagar(2), status: 'nytt' },
    { id: 'a3', rubrik: 'Meddelande från lägenhet 1301', kategori: 'ovrigt', meddelande: 'Tack för cykelparkeringen.', avsandare_namn: 'Exempel Nilsson', avsandare_kontakt: null, skapad: dagar(1), status: 'nytt' },
    { id: 'a2', rubrik: 'Fråga från lägenhet 1204', kategori: 'fraga', meddelande: 'Får man sätta upp en markis?', avsandare_namn: 'Prov Andersson', avsandare_kontakt: 'prov@exempel.se', skapad: dagar(0.2), status: 'nytt' },
  ];
  const NYCKEL = 'abcdef0123456789abcdef0123456789';
  let formularSvar = null;
  const svara = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });

  const hanterare = async (route) => {
    const req = route.request(); const u = new URL(req.url()); const m = req.method();
    anrop.push(m + ' ' + u.pathname + u.search);
    const objekt = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
    if (u.pathname === '/auth/v1/otp') return svara(route, 200, {});
    if (u.pathname === '/auth/v1/verify') return svara(route, 200, { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r1', user });
    if (u.pathname === '/auth/v1/user') return svara(route, 200, user);
    if (u.pathname === '/auth/v1/logout') return svara(route, 204);
    if (u.pathname === '/rest/v1/personer' && u.search.includes('auth_user_id')) { const r = { id: 'p1', namn: 'Karin Kassör' }; return svara(route, 200, objekt ? r : [r]); }
    if (u.pathname === '/rest/v1/personer') return svara(route, 200, [{ id: 'p2', namn: 'Anna Testsson' }]);
    if (u.pathname === '/rest/v1/rpc/abonnemang_lage') return svara(route, 200, 'aktiv');
    if (u.pathname === '/rest/v1/abonnemang') { const r = { prov_till: '2026-01-01', hushall: 30, betald_till: '2099-01-01', bestalld: '2026-01-01' }; return svara(route, 200, (req.headers()['accept'] || '').includes('vnd.pgrst.object') ? r : [r]); }
    if (u.pathname === '/rest/v1/roller') return svara(route, 200, [{ roll: 'kassor', mandat_fran: '2026-01-01', mandat_till: null, foreningar: { id: 'f1', namn: 'Brf Testlinden' } }]);
    if (u.pathname === '/rest/v1/attestordning') { const r = { grans: 25000 }; return svara(route, 200, objekt ? r : [r]); }
    if (u.pathname === '/rest/v1/fakturor') return svara(route, 200, fakturor);
    if (u.pathname === '/rest/v1/attester' && m === 'POST') {
      const body = JSON.parse(req.postData()); anrop.push('BODY ' + JSON.stringify(body));
      const f = fakturor.find((x) => x.id === body.faktura_id); f.attester.push({ person_id: 'p1' });
      const kravs = f.belopp > 25000 || f.bankgiro_bekraftat_av ? 2 : 1;
      if (f.attester.length >= kravs) f.status = 'attesterad';
      return svara(route, 201);
    }
    if (u.pathname === '/rest/v1/leverantorskontroller' && m === 'POST') { anrop.push('BODY ' + req.postData()); return svara(route, 201); }
    if (u.pathname === '/rest/v1/rpc/bekrafta_bankgiro') {
      const body = JSON.parse(req.postData()); const f = fakturor.find((x) => x.id === body.p_faktura);
      f.status = 'att_attestera'; f.sparr_skal = null; f.bankgiro_bekraftat_av = 'p1'; return svara(route, 204);
    }
    if (u.pathname === '/rest/v1/arenden' && m === 'GET') return svara(route, 200, arenden.filter((a) => a.status !== 'klart'));
    if (u.pathname === '/rest/v1/arenden' && m === 'PATCH') {
      anrop.push('BODY ' + req.postData());
      const id = u.searchParams.get('id').replace('eq.', ''); arenden.find((a) => a.id === id).status = 'klart';
      return svara(route, 204);
    }
    if (u.pathname === '/rest/v1/foreningar') { const r = { formular_nyckel: NYCKEL }; return svara(route, 200, objekt ? r : [r]); }
    if (u.pathname === '/rest/v1/rpc/formular_info') { const b = JSON.parse(req.postData()); return svara(route, 200, b.p_nyckel === NYCKEL ? [{ namn: 'Brf Testlinden', typ: 'brf', jour_telefon: null }] : []); }
    if (u.pathname === '/rest/v1/rpc/skicka_arende') {
      anrop.push('BODY ' + req.postData());
      if (formularSvar === 'natfel') return route.abort('failed');
      if (formularSvar === 'mycket') return svara(route, 400, { code: '54000', message: 'Formuläret tar emot många meddelanden just nu. Försök igen om en stund', details: null, hint: null });
      return svara(route, 200, [{ kod: 'A1B2C3', lank: 'e'.repeat(64), mejlad: false }]);
    }
    return svara(route, 404, { message: 'okänt' });
  };
  await p.route('https://valv.test/**', hanterare);

  await p.goto(B);
  // Den första sidan kan ta tid när flera kontroller startar samtidigt. Vänta på innehållet, inte på klockan.
  await p.getByRole('heading', { name: 'Välkommen till Styrsam' }).waitFor({ timeout: 20000 }).catch(() => {}); await p.waitForTimeout(800);
  ok(await p.getByRole('heading', { name: 'Välkommen till Styrsam' }).isVisible() && await p.getByRole('button', { name: 'Logga in', exact: true }).isVisible(), 'det riktiga läget börjar med välkomsten och knappen Logga in, inte prototypen');
  await (async () => { const sb = p.locator('[data-test=valkommen]'); await sb.or(p.getByLabel('E-postadress')).first().waitFor().catch(() => {}); if (await sb.isVisible().catch(() => false)) await p.getByRole('button', { name: 'Logga in', exact: true }).click(); })(); await p.getByLabel('E-postadress').fill('karin@exempel.se');
  await p.getByRole('button', { name: 'Skicka kod' }).click(); await p.waitForTimeout(500);
  ok(await p.getByText(/Om karin@exempel.se är inbjuden till en styrelse/).isVisible(), 'koden skickas');
  ok(anrop.some((a) => a.startsWith('POST /auth/v1/otp') && a.includes('redirect_to=' + encodeURIComponent(B))), 'appen ber Supabase om en kod, och länken i mejlet leder tillbaka till appen');
  await p.getByLabel('Koden från mejlet').fill('123 456');
  await p.getByRole('button', { name: 'Logga in' }).click(); await p.waitForTimeout(1200);
  ok(await p.getByRole('heading', { name: 'Hej Karin' }).isVisible(), 'inloggad: Idag hälsar med förnamn');
  ok(await p.getByText('Fakturan från Testkraft Hiss AB är spärrad').isVisible(), 'Idag visar den spärrade fakturan');
  ok(await p.getByText('En faktura väntar på din attest').isVisible() === false && await p.getByText('2 fakturor väntar på din attest').isVisible(), 'Idag räknar fakturorna som väntar');
  await p.getByRole('button', { name: 'Se varför den är spärrad' }).click(); await p.waitForTimeout(1000);
  ok(await p.getByText('Anna har attesterat. Din attest är den andra.').isVisible(), 'den andra attesten förklaras med namn');

  const lumen = p.locator('li', { hasText: 'Testlumen El AB' });
  await lumen.getByRole('button', { name: 'Attestera' }).click(); await p.waitForTimeout(400);
  ok(await p.getByText(/Attesterad av Anna och dig/).isVisible(), 'meddelandet säger vem som attesterat');
  ok(!anrop.some((a) => a.startsWith('POST /rest/v1/attester')), 'inget sparas under ångra-tiden');
  await p.waitForTimeout(10800);
  ok(anrop.some((a) => a.startsWith('BODY {"forening_id":"f1","faktura_id":"fa4"}')), 'efter tio sekunder sparas attesten, utan person_id från webbläsaren');
  ok(await p.locator('li', { hasText: 'Testlumen El AB' }).getByRole('button', { name: 'Attestera' }).count() === 0
    , 'den attesterade fakturan lämnar attestlistan efter omläsning');
  await p.getByRole('tab', { name: /Att betala/ }).click(); await p.waitForTimeout(300);
  ok(await p.locator('#flikpanel li', { hasText: 'Testlumen El AB' }).count() === 1, 'den attesterade fakturan står under fliken Att betala');
  await p.getByRole('tab', { name: /Att attestera/ }).click(); await p.waitForTimeout(300);

  const stad = p.locator('li', { hasText: 'Testgrens Fastighetsservice' });
  await stad.getByRole('button', { name: 'Attestera' }).click(); await p.waitForTimeout(400);
  await p.getByRole('button', { name: 'Ångra' }).click(); await p.waitForTimeout(10800);
  ok(!anrop.some((a) => a.includes('"faktura_id":"fa1"')), 'ångrad attest sparas aldrig');
  ok(await stad.getByRole('button', { name: 'Attestera' }).isVisible(), 'knappen kommer tillbaka efter ångra');

  const hiss = p.locator('li', { hasText: 'Testkraft Hiss AB' });
  ok(await hiss.getByText(/skiljer sig från det kända 274-8810/).isVisible(), 'skälet till spärren visas');
  await hiss.getByRole('button', { name: 'Jag har ringt och det stämmer' }).click(); await p.waitForTimeout(300);
  await hiss.getByRole('button', { name: 'Bankgirot stämmer' }).click(); await p.waitForTimeout(300);
  ok(await hiss.getByRole('alert').isVisible(), 'utan nummer och namn sparas inget samtal');
  await hiss.getByLabel('Numret du ringde').fill('010-000 00 00');
  await hiss.getByLabel('Vem du talade med').fill('Kundtjänst');
  await hiss.getByRole('button', { name: 'Bankgirot stämmer' }).click(); await p.waitForTimeout(11000);
  ok(anrop.some((a) => a.startsWith('BODY ') && a.includes('ringd_pa_avtalets_nummer') && a.includes('010-000 00 00') && a.includes('Kundtjänst')), 'samtalet sparas med nummer och namn');
  const ki = anrop.findIndex((a) => a.startsWith('POST /rest/v1/leverantorskontroller'));
  const ri = anrop.findIndex((a) => a.startsWith('POST /rest/v1/rpc/bekrafta_bankgiro'));
  ok(ki > -1 && ri > ki, 'samtalet sparas före bekräftelsen');
  await hiss.getByRole('button', { name: 'Attestera' }).click(); await p.waitForTimeout(400);
  ok(await p.getByText(/Sedan behövs en ledamot till/).isVisible(), 'nytt bankgiro kräver två attester');
  await p.waitForTimeout(10800);
  ok(await p.locator('li', { hasText: 'Testkraft Hiss AB' }).getByText('Väntar på en attest till').isVisible(), 'fakturan väntar på den andra attesten');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), 'får plats på mobilen');

  // Ärenden från medlemmarna
  await p.getByRole('button', { name: 'Idag' }).click(); await p.waitForTimeout(1000);
  ok(await p.getByText('3 medlemmar väntar på svar').isVisible(), 'Idag räknar medlemmarna som väntar på svar');
  ok(await p.getByText(/Har väntat i 2 dagar: felanmälan från lägenhet 1102/).isVisible(), 'Idag visar det äldsta ärendet');
  await p.getByRole('button', { name: 'Gå till ärenden' }).click(); await p.waitForTimeout(1000);
  ok(await p.getByRole('heading', { name: 'Ärenden från medlemmarna' }).isVisible(), 'sidan Ärenden öppnas');
  if (process.env.BILD) await p.screenshot({ path: UT + 'live-arenden.png', fullPage: true });
  ok(await p.locator('li').first().getByText('Felanmälan från lägenhet 1102').isVisible(), 'det äldsta ärendet står först');
  ok(await p.getByRole('link', { name: '070-000 00 01' }).getAttribute('href') === 'tel:0700000001', 'telefonnumret går att ringa direkt');
  ok(await p.getByRole('link', { name: 'prov@exempel.se' }).getAttribute('href') === 'mailto:prov@exempel.se', 'e-postadressen går att skriva till direkt');
  ok(await p.getByText(/Svara med brev i brevlådan/).isVisible(), 'utan kontaktuppgift föreslås brev');
  await p.getByText('Visa länken').click(); await p.waitForTimeout(200);
  ok(await p.getByText('?boende=' + NYCKEL).isVisible(), 'länken till sidan för de boende visas');
  ok(await p.getByText('?formular=' + NYCKEL).isVisible(), 'formulärlänken på äldre anslag visas också');
  const lampa = p.locator('li', { hasText: 'lägenhet 1102' });
  await lampa.getByRole('button', { name: 'Markera som klart' }).click(); await p.waitForTimeout(400);
  ok(await p.getByText(/är klart och sparas om tio sekunder/).isVisible(), 'meddelandet säger vad som händer och när');
  ok(!anrop.some((a) => a.startsWith('PATCH /rest/v1/arenden')), 'inget sparas under ångra-tiden');
  const tack = p.locator('li', { hasText: 'lägenhet 1301' });
  await tack.getByRole('button', { name: 'Markera som klart' }).click(); await p.waitForTimeout(400);
  await p.getByRole('button', { name: 'Ångra' }).click();
  await p.waitForTimeout(10800);
  ok(anrop.some((a) => a.startsWith('PATCH /rest/v1/arenden?id=eq.a1')) && anrop.includes('BODY {"status":"klart"}'), 'efter tio sekunder sparas bara status, dagen sätts av databasen');
  ok(!anrop.some((a) => a.startsWith('PATCH /rest/v1/arenden?id=eq.a3')), 'ångrat ärende sparas aldrig');
  ok(await p.locator('li', { hasText: 'lägenhet 1102' }).count() === 0, 'det klara ärendet försvinner ur listan');
  ok(await tack.getByRole('button', { name: 'Markera som klart' }).isVisible(), 'knappen kommer tillbaka efter ångra');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), 'ärendena får plats på mobilen');

  await p.getByRole('navigation', { name: 'Huvudmeny' }).last().getByRole('button', { name: 'Meny', exact: true }).click(); await p.waitForTimeout(600);
  await p.getByRole('button', { name: /^Inställningar/ }).click(); await p.waitForTimeout(600);
  await p.getByRole('button', { name: 'Logga ut', exact: true }).click(); await p.waitForTimeout(800);
  ok(await p.getByRole('heading', { name: 'Logga in' }).isVisible(), 'utloggning leder till inloggningen');

  // Medlemmarnas formulär, utan inloggning
  const m2 = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  m2.on('pageerror', (e) => fel.push(e.message));
  await m2.route('https://valv.test/**', hanterare);
  await m2.goto(B + '?formular=' + NYCKEL); await m2.waitForTimeout(1000);
  ok(await m2.getByRole('heading', { name: 'Skriv till styrelsen' }).isVisible(), 'formuläret öppnas utan inloggning');
  ok(await m2.getByText('Brf Testlinden').isVisible(), 'formuläret visar föreningens namn från databasen');
  ok(await m2.getByText(/Numret sitter på anslagstavlan/).isVisible(), 'utan inlagt journummer hänvisas till anslagstavlan, inget påhittat nummer');
  await m2.getByLabel('Jag har en fråga').check();
  await m2.getByLabel('Lägenhet').fill('1402');
  await m2.getByLabel('Ditt namn').fill('Prova Lind');
  await m2.getByLabel('Meddelande').fill('När sotas ventilationen?');
  formularSvar = 'natfel';
  await m2.getByRole('button', { name: 'Skicka till styrelsen' }).click(); await m2.waitForTimeout(800);
  ok(await m2.getByText(/Styrsam fick inget svar.*Det du skrev finns kvar/).isVisible(), 'utan uppkoppling: svensk förklaring, och texten finns kvar');
  ok(await m2.getByLabel('Meddelande').inputValue() === 'När sotas ventilationen?', 'meddelandet är inte borta');
  formularSvar = 'mycket';
  await m2.getByRole('button', { name: 'Skicka till styrelsen' }).click(); await m2.waitForTimeout(800);
  ok(await m2.getByText(/Formuläret tar emot många meddelanden just nu\. Försök igen om en stund\. Det du skrev finns kvar/).isVisible(), 'databasens eget meddelande visas som det är');
  formularSvar = null;
  await m2.getByRole('button', { name: 'Skicka till styrelsen' }).click(); await m2.waitForTimeout(1000);
  ok(await m2.getByRole('heading', { name: 'Tack, Prova' }).isVisible(), 'kvittot tackar med förnamn');
  if (process.env.BILD) await m2.screenshot({ path: UT + 'live-tack.png', fullPage: true });
  ok(await m2.getByText('A1B2C3').isVisible(), 'ärendenumret kommer från databasen');
  ok(!(await m2.getByText('Bara i prototypen').count()), 'ingen länk till prototypen i det riktiga formuläret');
  ok(anrop.includes('BODY ' + JSON.stringify({ p_nyckel: NYCKEL, p_lagenhet: '1402', p_namn: 'Prova Lind', p_kategori: 'fraga', p_meddelande: 'När sotas ventilationen?', p_kontakt: null, p_avisera: false })), 'formuläret skickar rätt fält till databasen');
  ok(await m2.getByText(B + '?arende=' + 'e'.repeat(64)).isVisible() && await m2.getByRole('link', { name: 'Öppna ditt ärende' }).getAttribute('href') === B + '?arende=' + 'e'.repeat(64), 'kvittot visar medlemmens egen länk till ärendet');
  ok(!anrop.some((a) => a.includes('/auth/v1/') && a.includes('formular')), 'formuläret kräver ingen inloggning');
  await m2.goto(B + '?formular=' + '0'.repeat(32)); await m2.waitForTimeout(1000);
  ok(await m2.getByRole('heading', { name: 'Formuläret hittades inte' }).isVisible(), 'fel länk ger en förklaring');
  console.log('sidfel:', fel);
  await b.close();
})();
