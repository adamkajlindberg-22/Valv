// Det nya i riktiga läget: Idag med numrerad lista, dokument och avtal, faktura för hand, svar till medlemmen, beslut, meny och läsläge.
const UT = require('./ut.cjs');
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const fs = require('fs');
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
  let lage = 'aktiv'; let respit = null;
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
    if (p === '/rest/v1/roller') return svara(route, 200, [{ roll: 'kassor', mandat_fran: '2026-01-01', mandat_till: null, foreningar: { id: 'f1', namn: 'Brf Testlinden' } }]);
    if (p === '/rest/v1/rpc/far_hantera_roller') return svara(route, 200, true);
    if (p === '/rest/v1/rpc/registrera_besok') return svara(route, 204);
    if (p === '/rest/v1/rpc/abonnemang_lage') return svara(route, 200, lage);
    if (p === '/rest/v1/rpc/respit_till') return svara(route, 200, respit);
    if (p === '/rest/v1/abonnemang') { const r = { prov_till: iso(-3), hushall: 30, betald_till: lage === 'aktiv' ? iso(200) : null, bestalld: null }; return svara(route, 200, objekt ? r : [r]); }
    if (p === '/rest/v1/inbjudningar') return svara(route, 200, []);
    if (p === '/rest/v1/attestordning') { const r = { grans: 25000 }; return svara(route, 200, objekt ? r : [r]); }
    if (p === '/rest/v1/fakturor' && u.search.includes('select=status')) { const r = { status: 'sparrad' }; return svara(route, 200, objekt ? r : [r]); }
    if (p === '/rest/v1/fakturor') return svara(route, 200, fakturor);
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

  // 1. Idag
  const p = await ny();
  ok(await p.locator('main ol > li').count() === 3, 'Idag visar de tre första uppgifterna');
  await p.getByRole('button', { name: 'En sak till kan vänta. Visa den' }).click(); await p.waitForTimeout(300);
  const rader = await p.locator('main ol > li').allInnerTexts();
  ok(rader.length === 4, 'Idag har fyra saker i ordning efter Visa den');
  ok(rader[0].includes('En faktura väntar på din attest'), 'fakturan som jag inte lade in själv räknas, den jag lade in gör det inte');
  ok(rader[1].includes('2 medlemmar väntar på svar'), 'bara obesvarade ärenden räknas som att vänta på svar');
  ok(rader[2].includes('Följ upp: Byta lås till cykelrummet'), 'beslutet jag är ansvarig för visas, inte Annas');
  ok(rader[3].includes('Avtalet med Testsopor AB') && rader[3].includes('om 20 dagar'), 'avtalet som snart ska sägas upp visas');
  ok(await p.locator('main button.bg-primary').count() === 1, 'bara en primär knapp på Idag');
  ok(!(await p.getByRole('switch').count()), 'inga inställningar på Idag');
  ok(!(await p.getByRole('button', { name: 'Tillbaka' }).count()), 'ingen Tillbaka på Idag');
  const nere = await p.getByRole('navigation', { name: 'Huvudmeny' }).filter({ visible: true }).getByRole('button').allInnerTexts();
  ok(JSON.stringify(nere.map((t) => t.trim())) === JSON.stringify(['Idag', 'Fakturor', 'Ärenden', 'Meny']), 'menyn längst ner: ' + nere.join(', '));
  ok(await ryms(p), 'Idag får plats på mobilen');
  if (process.env.BILD) await p.screenshot({ path: S + 'nytt-idag.png', fullPage: true });

  // 2. Dokument och avtal
  await meny(p, 'Dokument och avtal');
  ok(await p.getByRole('heading', { name: 'Dokument och avtal', level: 1 }).isVisible(), 'sidan Dokument och avtal öppnas från Meny');
  ok(await p.getByRole('button', { name: 'Meny', exact: true }).getAttribute('aria-current') === 'page', 'menyn visar Meny på undersidan');
  ok(await p.getByText(/Säg upp senast .*, om 20 dagar\./).isVisible(), 'avtalet visar sista dagen att säga upp');
  const [flik] = await Promise.all([p.context().waitForEvent('page'), p.locator('li', { hasText: 'Avtal sophämtning' }).getByRole('button', { name: 'Öppna' }).click()]);
  await flik.waitForURL(/token=/, { timeout: 5000 }).catch(() => {}); console.log('flik: ' + flik.url());
  ok(flik.url().includes('/storage/v1/object/sign/dokument/f1/dokument/s.pdf?token=tillfallig'), 'dokumentet öppnas i en ny flik med en tillfällig länk');
  ok(anrop.some((a) => a.startsWith('BODY /storage/v1/object/sign/dokument/f1/dokument/s.pdf') && a.includes('"expiresIn":300')), 'länken gäller i fem minuter');
  await flik.close();
  await p.getByRole('button', { name: 'Lägg till ett dokument' }).click(); await p.waitForTimeout(300);
  await p.locator('input[type=file]').setInputFiles({ name: 'Avtal_trappstadning-2027.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });
  await p.waitForFunction(() => [...document.querySelectorAll('input')].some((e) => e.value === 'Avtal trappstadning 2027'), null, { timeout: 5000 }).catch(() => {});
  ok(await p.getByLabel('Vad dokumentet heter').inputValue() === 'Avtal trappstadning 2027', 'titeln fylls i från filnamnet');
  await p.getByLabel('Sorts dokument').selectOption('avtal');
  await p.getByRole('button', { name: 'Spara dokumentet' }).click(); await p.waitForTimeout(300);
  ok(await p.getByText('Skriv vem avtalet är med.').isVisible(), 'ett avtal kräver att motparten står med');
  await p.getByLabel('Vem avtalet är med').fill('Teststäd AB');
  await p.getByLabel('När avtalet löper ut').fill(iso(300));
  await p.getByLabel('Uppsägningstid i månader').fill('6');
  await p.getByRole('button', { name: 'Spara dokumentet' }).click(); await p.waitForTimeout(1200);
  const upp = anrop.find((a) => a.startsWith('POST /storage/v1/object/dokument/'));
  ok(upp && /^POST \/storage\/v1\/object\/dokument\/f1\/dokument\/[0-9a-f-]{36}\.pdf$/.test(upp), 'filen laddas upp i föreningens mapp med ett slumpat namn: ' + upp);
  const dokBody = anrop.find((a) => a.startsWith('BODY /rest/v1/rpc/spara_dokument'));
  ok(dokBody && dokBody.includes('"p_typ":"avtal"') && dokBody.includes('"p_titel":"Avtal trappstadning 2027"') && dokBody.includes('"p_filvag":"f1/dokument/'), 'dokumentet sparas med typ, titel och sökväg');
  ok(dokBody && dokBody.includes('"p_motpart":"Teststäd AB"') && dokBody.includes('"p_uppsagningstid":6'), 'avtalet sparas i samma steg som dokumentet');
  ok(await p.getByText(/Avtal trappstadning 2027” är sparat\. Avtalet med Teststäd AB syns överst/).isVisible(), 'beskedet säger vad som hände och vad som händer sedan');
  await p.getByLabel('Sök bland dokumenten').fill('soph'); await p.waitForTimeout(200);
  ok(await p.locator('main li', { hasText: 'Avtal sophämtning' }).isVisible() && !(await p.locator('main li', { hasText: 'Avtal trappstadning' }).count()), 'sökningen filtrerar listan');
  ok(await ryms(p), 'dokumenten får plats på mobilen');
  if (process.env.BILD) await p.screenshot({ path: S + 'nytt-dokument.png', fullPage: true });

  // 3. Faktura för hand
  await p.getByRole('button', { name: 'Fakturor', exact: true }).click(); await p.waitForTimeout(1000);
  ok(!(await p.getByRole('button', { name: 'Tillbaka' }).count()), 'ingen Tillbaka på Fakturor');
  const egen = p.locator('li', { hasText: 'Testmåleri AB' });
  ok(await egen.getByText('Du lade in den').isVisible() && !(await egen.getByRole('button', { name: 'Attestera' }).count()), 'den som lade in fakturan kan inte attestera den');
  ok(await p.locator('li', { hasText: 'Testvärme AB' }).getByRole('button', { name: 'Attestera' }).isVisible(), 'en faktura som någon annan lade in kan attesteras');
  ok(await p.locator('li', { hasText: 'Testvärme AB' }).getByRole('button', { name: 'Visa fakturan' }).isVisible(), 'bilden på fakturan kan visas');
  await p.getByRole('button', { name: 'Lägg in en faktura' }).click(); await p.waitForTimeout(300);
  await p.getByRole('button', { name: 'Spara fakturan' }).click(); await p.waitForTimeout(200);
  ok(await p.getByText(/Ta ett foto av fakturan eller välj pdf:en/).isVisible(), 'utan bild sparas ingenting, och det står varför');
  await p.locator('input[type=file]').setInputFiles({ name: 'faktura.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync(__dirname + '/filer/skarp.jpg') }); await p.waitForTimeout(1200);
  await p.getByLabel('Leverantör', { exact: true }).fill('Testtak Nord AB');
  await p.getByLabel('Fakturanummer').fill('TN-77');
  await p.getByLabel('Belopp att betala, i kronor').fill('12 450,50');
  await p.getByLabel('Bankgiro').fill('50501234');
  await p.getByLabel('Förfallodag').fill(iso(25));
  await p.getByLabel('Någon i styrelsen beställde').check(); await p.getByLabel('Vem beställde?').selectOption({ index: 1 });
  await p.getByRole('button', { name: 'Spara fakturan' }).click(); await p.waitForTimeout(3500);
  ok(anrop.some((a) => /^POST \/storage\/v1\/object\/dokument\/f1\/fakturor\/[0-9a-f-]{36}\.pdf$/.test(a)), 'fotot blir en pdf i föreningens mapp för fakturor');
  const fb = anrop.find((a) => a.startsWith('BODY /rest/v1/rpc/lagg_in_faktura')) || '';
  ok(fb.includes('"p_belopp":12450.5') && fb.includes('"p_bankgiro":"5050-1234"') && fb.includes('"p_orgnr":null') && fb.includes('"p_underlag":"f1/fakturor/'), 'beloppet och bankgirot skrivs om rätt: ' + fb.slice(0, 200));
  ok(await p.getByText(/Fakturan från Testtak Nord AB är sparad men spärrad, eftersom bankgirot är nytt för Styrsam/).isVisible(), 'beskedet säger att ett nytt bankgiro spärras');
  ok(await ryms(p), 'attesten får plats på mobilen');

  // 4. Svar till medlemmen
  await p.getByRole('button', { name: 'Ärenden', exact: true }).click(); await p.waitForTimeout(1000);
  ok(await p.getByText(/Besvarat i telefon .* av Anna Testsson/).isVisible(), 'ett besvarat ärende visar hur, när och av vem');
  const fraga = p.locator('main li', { hasText: 'Får man sätta upp en markis?' });
  await fraga.getByRole('button', { name: 'Svara medlemmen' }).click(); await p.waitForTimeout(300);
  ok(await fraga.getByRole('radio', { name: 'E-post till prov@exempel.se' }).isChecked(), 'e-post väljs när medlemmen lämnade en adress');
  ok(await fraga.getByRole('radio').count() === 2, 'två sätt att svara: e-post eller brev');
  const svar = fraga.getByLabel('Svaret');
  ok((await svar.inputValue()).startsWith('Hej Prov') && (await svar.inputValue()).includes('Karin Kassör\nStyrelsen i Brf Testlinden'), 'svaret börjar med hälsning och slutar med namn');
  await svar.fill('Hej Prov\n\nJa, om färgen är grå. Ansök först.\n\nHälsningar\nKarin');
  await fraga.getByRole('button', { name: 'Spara och öppna e-posten' }).click(); await p.waitForTimeout(1200);
  ok(anrop.some((a) => a.startsWith('BODY /rest/v1/rpc/svara_arende') && a.includes('"p_arende":"a2"') && a.includes('"p_via":"epost"')), 'svaret sparas med hur det skickades');
  ok(await p.getByText(/Svaret är sparat, och e-posten öppnas med svaret ifyllt/).isVisible(), 'beskedet säger att e-posten öppnas');
  ok(await p.locator('main li', { hasText: 'Får man sätta upp en markis?' }).getByText(/Svaret skrevs som mejl .* av dig/).isVisible(), 'svaret syns för styrelsen');
  const tack = p.locator('main li', { hasText: 'Tack för cykelparkeringen.' });
  await tack.getByRole('button', { name: 'Svara medlemmen' }).click(); await p.waitForTimeout(300);
  ok(await tack.getByRole('radio').count() === 1 && await tack.getByRole('radio', { name: 'Brev i brevlådan' }).isChecked(), 'utan kontaktuppgift blir det brev');
  const [brev] = await Promise.all([p.context().waitForEvent('page'), tack.getByRole('button', { name: 'Spara och skriv ut brevet' }).click()]);
  await p.waitForTimeout(800);
  const brevtext = await brev.locator('body').innerText().catch(() => '');
  ok(brevtext.includes('Till Exempel Nilsson') && brevtext.includes('Brf Testlinden'), 'brevet öppnas för utskrift med mottagare och förening');
  await brev.close();
  ok(await ryms(p), 'ärendena får plats på mobilen');
  if (process.env.BILD) await p.screenshot({ path: S + 'nytt-arenden.png', fullPage: true });

  // 5. Beslut
  await meny(p, 'Beslut att följa upp');
  ok(await p.getByText(/Karin Kassör \(du\) är ansvarig/).isVisible(), 'beslutet visar vem som är ansvarig');
  await p.getByRole('button', { name: 'Skriv in ett beslut' }).click(); await p.waitForTimeout(300);
  await p.getByLabel('Vad styrelsen beslutade').fill('Rensa cykelrummet i april');
  await p.getByLabel('Vem som ser till att det blir gjort').selectOption('p2');
  await p.getByLabel('När det ska följas upp').fill(iso(60));
  await p.getByRole('button', { name: 'Spara beslutet' }).click(); await p.waitForTimeout(1000);
  ok(anrop.some((a) => a.startsWith('BODY /rest/v1/beslut') && a.includes('"beslutstext":"Rensa cykelrummet i april"') && a.includes('"ansvarig_person_id":"p2"')), 'beslutet sparas med ansvarig');
  ok(await p.getByText(/Beslutet är sparat\. Anna Testsson ser det på Idag två veckor före/).isVisible(), 'beskedet säger vem som ser det och när');
  await p.locator('main li', { hasText: 'Byta lås till cykelrummet' }).getByRole('button', { name: 'Det är genomfört' }).click(); await p.waitForTimeout(400);
  ok(!anrop.some((a) => a.startsWith('PATCH /rest/v1/beslut')), 'inget sparas under ångra-tiden');
  await p.waitForTimeout(10800);
  ok(anrop.some((a) => a.startsWith('BODY /rest/v1/beslut') && a.includes('"status":"genomfort"')), 'efter tio sekunder sparas det som genomfört');

  // 6. Styrelsen och Föreningen
  await meny(p, 'Styrelsen');
  ok(await p.locator('[data-test=bjud-in-styrelsen] select').first().locator('option').count() === 6, 'inbjudan har sex uppdrag att välja mellan');
  ok(await p.getByText(/Vilka som är firmatecknare ändrar du längre ned, när Bolagsverket/).isVisible(), 'det står var firmatecknarna ändras');
  ok(!(await p.getByText('Ta ut föreningens uppgifter').count()), 'Styrelsen visar bara styrelsen');
  await p.getByRole('button', { name: 'Tillbaka' }).click(); await p.waitForTimeout(600);
  ok(await p.getByRole('heading', { name: 'Meny', level: 1 }).isVisible(), 'Tillbaka leder till Meny');
  await p.getByRole('button', { name: /^Föreningen(?!s)/ }).click(); await p.waitForTimeout(800);
  ok(await p.getByRole('heading', { name: 'Ta ut föreningens uppgifter' }).isVisible() && await p.getByRole('button', { name: /^Abonnemang/ }).isVisible(), 'Föreningen har abonnemang, överlämning och uttag');
  await p.close();

  // 7. Läsläge: allt syns, inget nytt kan läggas till
  lage = 'slut'; respit = null;
  const l = await ny();
  ok(await l.getByText(/Styrsam är i läsläge, så du kan läsa men inte attestera eller svara/).isVisible(), 'Idag säger vad läsläget betyder');
  ok(!(await l.locator('main button.bg-primary').filter({ hasText: 'Gå till' }).count()), 'i läsläge lockar Idag inte till något som inte går');
  ok(await l.getByText('En faktura väntar på attest').isVisible(), 'fakturan syns utan att den kallas din attest');
  await l.getByRole('button', { name: 'Fakturor', exact: true }).click(); await l.waitForTimeout(900);
  ok(!(await l.getByRole('button', { name: 'Lägg in en faktura' }).count()), 'ingen faktura kan läggas in i läsläge');
  await l.getByRole('button', { name: 'Ärenden', exact: true }).click(); await l.waitForTimeout(900);
  ok(!(await l.getByRole('button', { name: 'Svara medlemmen' }).count()), 'inget svar kan sparas i läsläge');
  await meny(l, 'Dokument och avtal');
  ok(await l.getByRole('button', { name: 'Öppna' }).first().isVisible() && !(await l.getByRole('button', { name: 'Lägg till ett dokument' }).count()), 'dokumenten kan öppnas men inte läggas till');
  await meny(l, 'Beslut att följa upp');
  ok(!(await l.getByRole('button', { name: 'Skriv in ett beslut' }).count()) && !(await l.getByRole('button', { name: 'Det är genomfört' }).count()), 'besluten syns men ändras inte');
  await l.close();

  // 7b. Läsläge med respit: attest och svar fungerar, inget annat
  respit = iso(20);
  arenden.push({ id: 'a5', rubrik: 'Fråga från lägenhet 1401', kategori: 'fraga', meddelande: 'När töms containern?', avsandare_namn: 'Prov Svensson', avsandare_kontakt: null, skapad: iso(0) + 'T09:00:00Z', status: 'nytt', svar: null, svar_via: null, besvarad: null, besvarad_av: null });
  const r = await ny();
  ok(await r.getByText(/kan attesteras, och medlemmar kan få svar, till och med/).first().isVisible(), 'Idag säger hur länge attest och svar fungerar');
  await r.getByRole('button', { name: 'Fakturor', exact: true }).click(); await r.waitForTimeout(900);
  ok(!(await r.getByRole('button', { name: 'Lägg in en faktura' }).count()), 'under respiten läggs ingen ny faktura in');
  await r.getByRole('button', { name: 'Ärenden', exact: true }).click(); await r.waitForTimeout(900);
  ok(await r.getByRole('button', { name: 'Svara medlemmen' }).first().isVisible(), 'under respiten kan medlemmen få svar');
  await r.close();
  respit = null;

  // 8. Dator: menyn uppe i listen
  lage = 'aktiv';
  const d = await ny(1280);
  const uppe = await d.getByRole('navigation', { name: 'Huvudmeny' }).filter({ visible: true }).getByRole('button').allInnerTexts();
  ok(JSON.stringify(uppe) === JSON.stringify(['Idag', 'Fakturor', 'Ärenden', 'Meny']), 'på datorn ligger samma fyra val uppe: ' + uppe.join(', '));
  if (process.env.BILD) await d.screenshot({ path: S + 'nytt-dator.png', fullPage: true });
  await d.close();

  // Idag när inget väntar
  fakturor.length = 0; arenden.length = 0; beslut.length = 0; avtal.length = 0;
  const tom = await ny();
  const tomt = await tom.locator('main').innerText();
  ok(tomt.includes('Allt är i ordning') && await tom.locator('main ol > li').count() === 0, 'Idag säger Allt är i ordning när inget väntar: ' + tomt.replace(/\n+/g, ' | ').slice(0, 140));
  ok(await tom.locator('main button.bg-primary').count() <= 1, 'högst en huvudknapp när inget väntar');
  await tom.screenshot({ path: UT + 'ny5-idag-tom.png' });
  await tom.close();

  ok(fel.length === 0, 'inga fel i konsolen ' + fel.join(' | '));
  await b.close();
})();
