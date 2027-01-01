// Dokumentskyddet: papperskorgen, radering med två personer, foton som blir en pdf med granskning,
// beslut från protokollet, vad som gäller, gallring och att läsläget inte kan ändra något.
const UT = require('./ut.cjs');
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const fs = require('fs');
const { execFileSync } = require('child_process');
const B = 'http://localhost:4180/';
const S = UT;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const jwt = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'u1', exp, role: 'authenticated', aud: 'authenticated' }) + '.x';
const user = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'karin@exempel.se', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const iso = (n) => new Date(Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const tid = (n) => new Date(Date.now() + n * 864e5).toISOString();
const bild = (n) => ({ name: n + '.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync(__dirname + '/filer/' + n + '.jpg') });

(async () => {
  const b = await chromium.launch(); const fel = []; const anrop = []; const uppladdat = {};
  const ok = (v, t) => console.log((v ? 'OK   ' : 'FEL  ') + t);
  const svara = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });
  let lage = 'aktiv', vagra = '', tappa = 0; const nummer = new Map();
  const dokument = [
    { id: 'd1', titel: 'Protokoll styrelsemöte oktober', typ: 'protokoll', datum: '2026-10-14', filvag: 'f1/dokument/p1.pdf', uppladdad: tid(-50) },
    { id: 'd2', titel: 'Stadgar 2019', typ: 'stadgar', datum: '2019-05-01', filvag: 'f1/dokument/s19.pdf', uppladdad: tid(-40) },
    { id: 'd3', titel: 'Stadgar 2024', typ: 'stadgar', datum: '2024-05-20', filvag: 'f1/dokument/s24.pdf', uppladdad: tid(-40) },
    { id: 'd4', titel: 'Andrahand lägenhet 1203', typ: 'ansokan', datum: '2023-03-01', filvag: 'f1/dokument/a.pdf', uppladdad: tid(-30) },
    { id: 'd5', titel: 'Broschyr hissen', typ: 'ovrigt', datum: null, filvag: 'f1/dokument/b.pdf', uppladdad: tid(-20) },
    { id: 'd6', titel: 'Gammal offert', typ: 'ovrigt', datum: null, filvag: 'f1/dokument/o.pdf', uppladdad: tid(-90), borttagen: tid(-8), borttagen_av: 'p2', radering_begard: tid(-2), radering_begard_av: 'p2' },
    { id: 'd7', titel: 'Felaktig skanning', typ: 'ovrigt', datum: null, filvag: 'f1/dokument/x.pdf', uppladdad: tid(-3), borttagen: tid(-1), borttagen_av: 'p1', radering_begard: null, radering_begard_av: null },
  ];
  const beslut = [];

  const hanterare = async (route) => {
    const req = route.request(); const u = new URL(req.url()); const m = req.method(); const p = u.pathname;
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    anrop.push(m + ' ' + p + u.search);
    const objekt = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
    const kropp = () => { const d = req.postData(); anrop.push('BODY ' + p + ' ' + (d && d.length < 3000 ? d : '[fil]')); return d; };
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
    if (p === '/rest/v1/abonnemang') return svara(route, 200, objekt ? { status: 'aktiv', prov_till: null, hushall: 40 } : [{ status: 'aktiv', prov_till: null, hushall: 40 }]);
    if (p === '/rest/v1/fakturor') return svara(route, 200, []);
    if (p === '/rest/v1/arenden') return svara(route, 200, []);
    if (p === '/rest/v1/avtal_uppsagning') return svara(route, 200, []);
    if (p === '/rest/v1/beslut' && m === 'GET') return svara(route, 200, beslut);
    if (p === '/rest/v1/beslut' && m === 'POST') { const d = JSON.parse(kropp()); beslut.push({ id: 'b' + (beslut.length + 1), status: 'beslutat', ...d }); return svara(route, 201); }
    if (p === '/rest/v1/foreningar') { const r = { typ: 'brf', formular_nyckel: 'abcdef0123456789abcdef0123456789' }; return svara(route, 200, objekt ? r : [r]); }
    if (p === '/rest/v1/dokument' && m === 'GET') return svara(route, 200, u.searchParams.get('borttagen') === 'not.is.null' ? dokument.filter((x) => x.borttagen) : dokument);
    if (p === '/rest/v1/dokument') { kropp(); return svara(route, 403, { message: 'permission denied' }); }
    const dok = () => { const d = JSON.parse(kropp()); return dokument.find((x) => x.id === d.p_dokument); };
    if (p === '/rest/v1/rpc/kasta_dokument') { Object.assign(dok(), { borttagen: new Date().toISOString(), borttagen_av: 'p1' }); return svara(route, 204); }
    if (p === '/rest/v1/rpc/aterstall_dokument') { Object.assign(dok(), { borttagen: null, borttagen_av: null, radering_begard: null, radering_begard_av: null }); return svara(route, 204); }
    if (p === '/rest/v1/rpc/radera_dokument') {
      const d = dok();
      if (d.radering_begard_av && d.radering_begard_av !== 'p1') { dokument.splice(dokument.indexOf(d), 1); return svara(route, 200, d.filvag); }
      Object.assign(d, { radering_begard: new Date().toISOString(), radering_begard_av: 'p1' }); return svara(route, 200, 'begard');
    }
    if (p === '/rest/v1/rpc/spara_dokument') {
      const d = JSON.parse(kropp()), nr = req.headers()['x-styrsam-nyckel'];
      if (vagra && d.p_titel === vagra) { vagra = ''; return svara(route, 400, { code: '22023', message: 'Avtalet måste ha ett slutdatum', details: null, hint: null }); }
      // Som databasen: samma nummer en gång till sparar inget nytt. tappa är svar som försvinner på vägen tillbaka.
      const igen = nummer.has(nr); if (!igen) nummer.set(nr, 'd9');
      if (igen && !tappa) return svara(route, 409, { code: 'PT409', message: 'Det är redan sparat', details: '"d9"', hint: 'redan_sparat' });
      if (igen) { tappa--; return route.abort('failed'); }
      dokument.unshift({ id: 'd9', titel: d.p_titel, typ: d.p_typ, datum: d.p_datum, filvag: d.p_filvag, uppladdad: new Date().toISOString() });
      if (tappa) { tappa--; return route.abort('failed'); }
      return svara(route, 200, 'd9');
    }
    if (p.startsWith('/storage/v1/object/sign/dokument/')) { kropp(); return svara(route, 200, { signedURL: '/object/sign/dokument/' + p.slice('/storage/v1/object/sign/dokument/'.length) + '?token=tillfallig' }); }
    if (p.startsWith('/storage/v1/object/sign/')) return route.fulfill({ status: 200, contentType: 'text/plain', body: 'filen' });
    if (p.startsWith('/storage/v1/object/dokument/') && m === 'POST') {
      if (uppladdat[p]) return svara(route, 400, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' });
      { const ct = req.headers()['content-type'] || ''; let data = req.postDataBuffer(), typ = ct;
        const m = /boundary=(.+)$/.exec(ct);
        if (m) { const del = Buffer.from('--' + m[1]); const delar = []; let i = data.indexOf(del);
          while (i >= 0) { const j = data.indexOf(del, i + del.length); if (j < 0) break; delar.push(data.slice(i + del.length + 2, j - 2)); i = j; }
          const fil = delar.find((d) => /filename=/.test(d.slice(0, d.indexOf('\r\n\r\n')).toString())) || Buffer.alloc(0);
          const hs = fil.indexOf('\r\n\r\n'); typ = (/Content-Type: (\S+)/i.exec(fil.slice(0, hs).toString()) || [])[1]; data = fil.slice(hs + 4); }
        uppladdat[p] = { typ, data }; }
      return svara(route, 200, { Key: 'dokument/' + p.split('/dokument/')[1], Id: 'x' });
    }
    if (p === '/storage/v1/object/dokument' && m === 'DELETE') { kropp(); return svara(route, 200, []); }
    return svara(route, 404, { message: 'okänt ' + p });
  };

  const ny = async (bredd = 390) => {
    const c = await b.newContext({ viewport: { width: bredd, height: 844 } });
    await c.route('https://valv.test/**', hanterare);
    const p = await c.newPage();
    p.on('pageerror', (e) => fel.push(e.message));
    p.on('console', (m) => m.type() === 'error' && !m.text().includes('Failed to load resource') && fel.push(m.text()));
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
  const rad = (p, text) => p.locator('main li', { hasText: text });

  // 1. Idag säger till om det som väntar på den andra personen, och om gallring
  let p = await ny();
  const idag = await p.locator('main ol > li').allInnerTexts();
  ok(idag.some((t) => t.includes('Ska ”Gammal offert” raderas för gott?')), 'Idag frågar den andra om radering: ' + idag.map((t) => t.split('\n')[1]).join(' | '));
  ok(idag.some((t) => t.includes('En gammal ansökan kan gallras')), 'Idag föreslår gallring av den gamla ansökan');
  ok(!idag.some((t) => t.includes('Felaktig skanning')), 'det jag själv bett om att radera frågar inte mig');

  // 2. Dokumentlistan
  await meny(p, 'Dokument och avtal');
  const prot = rad(p, 'Protokoll styrelsemöte oktober');
  ok(await prot.getByText(/Sparas för gott\./).isVisible() && !(await prot.getByRole('button', { name: 'Lägg i papperskorgen' }).count()), 'ett gammalt protokoll sparas för gott och kan inte kastas');
  ok(await prot.getByRole('button', { name: 'Skriv in besluten' }).isVisible(), 'vid protokollet finns Skriv in besluten');
  ok(await rad(p, 'Stadgar 2024').getByText('Gäller', { exact: true }).isVisible() && await rad(p, 'Stadgar 2019').getByText('Ersatt av en nyare').isVisible(), 'de senaste stadgarna gäller, de gamla är ersatta');
  ok(await rad(p, 'Andrahand lägenhet 1203').getByText('Kan gallras').isVisible() && await p.getByText('En ansökan är äldre än två år').isVisible(), 'den gamla ansökan är märkt och förklarad');
  await p.getByRole('button', { name: 'Visa bara ansökningarna' }).click(); await p.waitForTimeout(200);
  ok(await p.locator('section', { has: p.getByRole('heading', { name: 'Ansökningar som kan gallras' }) }).locator('li').count() === 1, 'Visa bara ansökningarna visar bara ansökan');
  await p.getByRole('button', { name: 'Visa alla dokument' }).click(); await p.waitForTimeout(200);
  ok(await p.getByRole('heading', { name: 'Papperskorgen' }).isVisible() && await p.getByText('Anna Testsson vill radera det för gott.', { exact: false }).isVisible(), 'papperskorgen öppnas själv när någon väntar på mitt ja');
  ok(await rad(p, 'Felaktig skanning').getByRole('button', { name: 'Radera för gott' }).isVisible(), 'det som ingen bett om att radera kan jag be om');
  ok(await ryms(p), 'dokumentsidan ryms på mobilen');
  if (process.env.BILD) await p.screenshot({ path: S + 'dok-lista.png', fullPage: true });

  // 3. Lägga i papperskorgen, med ångra
  ok(!(await rad(p, 'Broschyr hissen').getByRole('button', { name: 'Lägg i papperskorgen' }).isVisible()), 'Lägg i papperskorgen ligger bakom Mer');
  await rad(p, 'Broschyr hissen').locator('details.mer > summary').click(); await p.waitForTimeout(200);
  await rad(p, 'Broschyr hissen').getByRole('button', { name: 'Lägg i papperskorgen' }).click(); await p.waitForTimeout(400);
  ok(await p.getByText(/”Broschyr hissen” läggs i papperskorgen om tio sekunder\. Där kan det läggas tillbaka\./).isVisible(), 'beskedet säger vad som händer och att det går att ångra');
  ok(!anrop.some((a) => a.includes('rpc/kasta_dokument')), 'inget sparas under ångra-tiden');
  await p.waitForTimeout(10800);
  ok(anrop.some((a) => a.startsWith('BODY /rest/v1/rpc/kasta_dokument') && a.includes('"p_dokument":"d5"')), 'efter tio sekunder läggs det i papperskorgen');
  ok(await p.locator('section', { has: p.getByRole('heading', { name: 'Papperskorgen' }) }).getByText('Broschyr hissen').isVisible(), 'dokumentet syns i papperskorgen');

  // 4. Be om radering, och säga ja till någon annans
  await rad(p, 'Felaktig skanning').getByRole('button', { name: 'Radera för gott' }).click(); await p.waitForTimeout(900);
  ok(anrop.some((a) => a.startsWith('BODY /rest/v1/rpc/radera_dokument') && a.includes('"p_dokument":"d7"')), 'begäran om radering skickas');
  ok(await p.getByText(/Du har bett om att radera ”Felaktig skanning”\. En annan ordinarie ledamot behöver också säga ja/).isVisible(), 'beskedet säger att en till behövs');
  ok(await rad(p, 'Felaktig skanning').getByText(/Du har bett om att radera det för gott/).isVisible() && !(await rad(p, 'Felaktig skanning').getByRole('button', { name: /Radera för gott/ }).count()), 'jag kan inte säga ja till min egen begäran');
  await rad(p, 'Gammal offert').getByRole('button', { name: 'Ja, radera för gott' }).click(); await p.waitForTimeout(400);
  ok(await p.getByText(/”Gammal offert” raderas för gott om tio sekunder\./).isVisible() && !anrop.some((a) => a.includes('"p_dokument":"d6"')), 'det andra jat går att ångra i tio sekunder');
  await p.waitForTimeout(10800);
  ok(anrop.some((a) => a.startsWith('BODY /rest/v1/rpc/radera_dokument') && a.includes('"p_dokument":"d6"')), 'det andra jat skickas');
  ok(anrop.some((a) => a.startsWith('BODY /storage/v1/object/dokument') && a.includes('f1/dokument/o.pdf')), 'filen tas bort ur lagringen när raden är raderad');
  ok(!(await rad(p, 'Gammal offert').count()), 'dokumentet är borta');
  await rad(p, 'Broschyr hissen').getByRole('button', { name: 'Lägg tillbaka' }).click(); await p.waitForTimeout(900);
  ok(anrop.some((a) => a.startsWith('BODY /rest/v1/rpc/aterstall_dokument') && a.includes('"p_dokument":"d5"')) && await p.getByText('”Broschyr hissen” är tillbaka bland dokumenten.').isVisible(), 'Lägg tillbaka fungerar och säger det');
  ok(!anrop.some((a) => a.startsWith('DELETE /rest/v1/dokument')), 'Styrsam tar aldrig bort en rad direkt');

  // 5. Foton som blir en pdf
  await p.getByRole('button', { name: 'Lägg till ett dokument' }).click(); await p.waitForTimeout(300);
  const filfalt = p.locator('form input[type=file]');
  await filfalt.setInputFiles([bild('skarp'), bild('mork')]); await p.waitForTimeout(1200);
  ok(await p.getByText('Sida 1', { exact: true }).isVisible() && await p.getByText('Sida 2', { exact: true }).isVisible(), 'två foton blir två sidor');
  ok(await p.getByText('2 foton blir en pdf, i den ordningen.').isVisible(), 'det står att fotona blir en pdf');
  const s1 = p.locator('form li', { hasText: 'Sida 1' }), s2 = p.locator('form li', { hasText: 'Sida 2' });
  ok(!(await s1.getByText(/ser mörk ut|ser suddig ut|är liten/).count()), 'det skarpa fotot får ingen varning');
  ok(await s2.getByText(/Sidan ser mörk ut/).isVisible(), 'det mörka fotot får en varning');
  await filfalt.setInputFiles([bild('suddig'), bild('liten')]); await p.waitForTimeout(1200);
  ok(await p.locator('form li', { hasText: 'Sida 3' }).getByText(/Sidan ser suddig ut/).isVisible(), 'det suddiga fotot får en varning');
  ok(await p.locator('form li', { hasText: 'Sida 4' }).getByText(/Bilden är liten/).isVisible(), 'den lilla bilden får en varning');
  await p.locator('form li', { hasText: 'Sida 4' }).getByRole('button', { name: 'Ta bort sidan' }).click(); await p.waitForTimeout(200);
  ok(await p.getByText('3 foton blir en pdf, i den ordningen.').isVisible(), 'en sida kan tas bort');
  await p.getByRole('button', { name: 'Flytta upp sida 3' }).click(); await p.waitForTimeout(200);
  ok(await p.locator('form li', { hasText: 'Sida 2' }).getByText(/Sidan ser suddig ut/).isVisible() && await p.getByRole('button', { name: /^Flytta upp/ }).count() === 2, 'en sida kan flyttas uppåt');
  await p.getByRole('button', { name: 'Flytta upp sida 3' }).click(); await p.waitForTimeout(200);
  // Äldre Safari kan inte vända bilden i createImageBitmap. Då läses den som en vanlig bild.
  await p.evaluate(() => { window.sparadBitmap = window.createImageBitmap; window.createImageBitmap = () => Promise.reject(new TypeError('from-image')) });
  await filfalt.setInputFiles([bild('liten')]); await p.waitForTimeout(800);
  ok(await p.locator('form li', { hasText: 'Sida 4' }).getByText(/Bilden är liten/).isVisible(), 'en äldre telefon kan också läsa ett foto');
  await p.locator('form li', { hasText: 'Sida 4' }).getByRole('button', { name: 'Ta bort sidan' }).click(); await p.waitForTimeout(200);
  await p.evaluate(() => { window.createImageBitmap = window.sparadBitmap });
  await filfalt.setInputFiles([{ name: 'trasig.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]) }]); await p.waitForTimeout(800);
  ok(await p.getByText(/Den här bilden går inte att läsa här/).isVisible(), 'en bild som inte går att läsa sägs till om');
  await p.getByLabel('Sorts dokument').selectOption('ritning');
  ok(await p.getByText(/Ritningar, besiktningar och beslut om ombyggnad hör till huset/).isVisible(), 'hur länge det sparas står vid sorten');
  await p.getByLabel('Vad dokumentet heter').fill('Ritning tvättstugan');
  await p.getByRole('button', { name: 'Spara dokumentet' }).click(); await p.waitForTimeout(400);
  ok(await p.getByText('En av bilderna går inte att läsa. Ta bort den och ta fotot igen.').isVisible() && !Object.keys(uppladdat).length, 'med en trasig bild sparas inget');
  await p.locator('form li', { hasText: 'Sida 4' }).getByRole('button', { name: 'Ta bort sidan' }).click(); await p.waitForTimeout(200);
  // Filer som inte är vad de heter, eller som ingen annan kan öppna, sägs ifrån om när de väljs.
  const filer = (n) => require('path').join(__dirname, 'filer', n), fotona = await p.locator('form li', { hasText: /^Sida/ }).count();
  await filfalt.setInputFiles([{ name: 'tom.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(0) }]); await p.waitForTimeout(400);
  ok(await p.getByText('”tom.pdf” är tom. Hämta hem den igen och välj den på nytt.').isVisible(), 'en tom fil sägs till om');
  await filfalt.setInputFiles([{ name: 'avtal.pdf', mimeType: 'application/pdf', buffer: Buffer.from('PK\u0003\u0004 word') }]); await p.waitForTimeout(400);
  ok(await p.getByText(/”avtal.pdf” heter pdf men är något annat/).isVisible() && await p.locator('form li', { hasText: /^Sida/ }).count() === fotona, 'en fil som inte är en pdf tas inte emot, och fotona är kvar');
  await filfalt.setInputFiles([{ name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') }, bild('skarp')]); await p.waitForTimeout(400);
  ok(await p.getByText(/Välj en pdf, eller ett eller flera foton. Har ni flera dokument/).isVisible(), 'pdf och foton på en gång förklaras');
  if (process.env.BILD) await p.screenshot({ path: S + 'dok-sidor.png', fullPage: true });
  // Dokumentet kommer fram men svaret försvinner, tre gånger. Ett tryck till sparar inget nytt.
  tappa = 3; const innan = dokument.length, anropInnan = anrop.length;
  await p.getByRole('button', { name: 'Spara dokumentet' }).click();
  ok(await p.getByText(/Dokumentet sparades inte\. Styrsam fick inget svar\..*Inget görs två gånger om du trycker igen\./).waitFor({ timeout: 15000 }).then(() => true, () => false), 'försvinner svaret sägs det, och att det går bra att trycka igen');
  ok(tappa === 0 && !anrop.slice(anropInnan).some((x) => x.startsWith('DELETE /storage/')), 'filen ligger kvar när ingen vet om dokumentet kom fram');
  await p.getByRole('button', { name: 'Spara dokumentet' }).click(); await p.waitForTimeout(3000);
  ok(dokument.length === innan + 1 && await p.getByText('”Ritning tvättstugan” är sparat.', { exact: false }).count() > 0, 'andra trycket säger att det är sparat, och dokumentet finns en enda gång');
  const vagar = Object.keys(uppladdat);
  ok(vagar.length === 1 && /\/f1\/dokument\/[0-9a-f-]{36}\.pdf$/.test(vagar[0]), 'en pdf laddas upp i föreningens mapp: ' + vagar.join(', '));
  const pdf = uppladdat[vagar[0]] || { data: Buffer.alloc(0) };
  ok(pdf.typ === 'application/pdf' && pdf.data.slice(0, 5).toString() === '%PDF-', 'filen är en pdf: ' + pdf.typ);
  fs.writeFileSync(S + 'dok-ut.pdf', pdf.data);
  let info = ''; try { info = execFileSync('pdfinfo', [S + 'dok-ut.pdf']).toString(); } catch (e) { info = String(e); }
  ok(/Pages:\s+3/.test(info), 'pdf:en har tre sidor och går att öppna: ' + (info.match(/Pages:.*/) || [info.slice(0, 80)])[0]);
  ok(pdf.data.length < 3 * 1024 * 1024, 'pdf:en är liten nog: ' + Math.round(pdf.data.length / 1024) + ' kB');
  ok(anrop.some((a) => a.startsWith('BODY /rest/v1/rpc/spara_dokument') && a.includes('"p_typ":"ritning"')), 'dokumentet sparas som ritning');

  // 6. Beslut från protokollet
  await rad(p, 'Protokoll styrelsemöte oktober').getByRole('button', { name: 'Skriv in besluten' }).click(); await p.waitForTimeout(1200);
  ok(await p.getByRole('heading', { name: 'Beslut att följa upp', level: 1 }).isVisible() && await p.getByRole('heading', { name: 'Skriv in ett beslut' }).isVisible(), 'formuläret för beslut öppnas direkt');
  ok(await p.getByRole('combobox', { name: /^Står i protokollet/ }).inputValue() === 'd1', 'protokollet är redan valt');
  await p.getByLabel('Paragraf').fill('§ 7');
  await p.getByLabel('Vad styrelsen beslutade').fill('Måla trapphuset före sommaren');
  await p.getByRole('button', { name: 'Spara beslutet' }).click(); await p.waitForTimeout(1200);
  const bb = anrop.find((a) => a.startsWith('BODY /rest/v1/beslut')) || '';
  ok(bb.includes('"dokument_id":"d1"') && bb.includes('"paragraf":"§ 7"') && bb.includes('Måla trapphuset'), 'beslutet sparas med protokoll och paragraf');
  ok(await p.getByText('Ett beslut sparat').isVisible() && await p.getByLabel('Vad styrelsen beslutade').inputValue() === '' && await p.getByRole('combobox', { name: /^Står i protokollet/ }).inputValue() === 'd1', 'formuläret står kvar för nästa beslut ur samma protokoll');
  await rad(p, 'Måla trapphuset').locator('details.mer > summary').click(); await p.waitForTimeout(200);
  ok(await rad(p, 'Måla trapphuset').getByText('Står i protokollet från styrelsemöte oktober, § 7.').isVisible() && await rad(p, 'Måla trapphuset').getByRole('button', { name: 'Öppna protokollet' }).isVisible(), 'beslutet visar protokollet och kan öppna det');
  await p.getByRole('button', { name: 'Klar', exact: true }).click(); await p.waitForTimeout(300);
  ok(!(await p.getByRole('heading', { name: 'Skriv in ett beslut' }).count()) && await p.getByRole('button', { name: 'Skriv in ett beslut' }).isVisible(), 'Klar stänger formuläret');
  ok(await ryms(p), 'beslutssidan ryms på mobilen');
  if (process.env.BILD) await p.screenshot({ path: S + 'dok-beslut.png', fullPage: true });
  await p.context().close();

  // Många filer på en gång: namn, sort och datum föreslås, fel fil sägs till om, och det som inte sparades går att försöka med igen
  p = await ny();
  await meny(p, 'Dokument och avtal');
  await p.getByRole('button', { name: 'Lägg in flera på en gång' }).click(); await p.waitForTimeout(300);
  const flera = p.locator('[data-test=flera-dokument]'), rader = p.locator('[data-test=flera-rad]');
  const enPdf = (name) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
  await flera.locator('input[type=file]').setInputFiles([enPdf('Protokoll styrelsemöte 2025-03-12.pdf'), enPdf('Stadgar 2024.pdf'), enPdf('Hissavtal.pdf'), { ...bild('skarp'), name: 'IMG_2034.jpg' }, { name: 'lista.xlsx', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from('x') }]);
  await p.waitForTimeout(300);
  ok(await rader.count() === 4 && (await flera.getByRole('alert').innerText()).includes('lista.xlsx'), 'fyra filer tas emot, och kalkylarket sägs till om');
  ok(await rader.nth(0).getByLabel('Vad det heter').inputValue() === 'Protokoll styrelsemöte 12 mars 2025' && await rader.nth(0).getByLabel('Sort').inputValue() === 'protokoll' && await rader.nth(0).getByLabel('Datum').inputValue() === '2025-03-12', 'namn, sort och datum föreslås ur filnamnet');
  ok((await rader.nth(1).innerText()).includes('Det finns redan ett dokument med det namnet.'), 'ett dokument som redan finns sägs till om');
  ok(await rader.nth(3).getByLabel('Vad det heter').inputValue() === '', 'kamerans eget filnamn blir inget namn på dokumentet');
  ok(await ryms(p) && await rader.locator('input, select').evaluateAll((l) => l.every((x) => x.getBoundingClientRect().height >= 44)), 'raderna ryms på mobilen med stora fält');
  const fore = anrop.length;
  await p.getByRole('button', { name: 'Spara 4 dokument' }).click(); await p.waitForTimeout(400);
  ok(await rader.locator('[role=alert]').count() === 2 && !anrop.slice(fore).some((x) => x.includes('/storage/')), 'inget laddas upp förrän avtalets slut och fotots namn är ifyllda');
  await rader.nth(2).getByLabel('Vem avtalet är med').fill('Hissbolaget Upp'); await rader.nth(2).getByLabel('När det löper ut').fill('2028-06-30');
  await rader.nth(3).getByLabel('Vad det heter').fill('Kvitto på färg');
  await rader.nth(1).getByRole('button', { name: /^Ta bort filen/ }).click(); await p.waitForTimeout(200);
  vagra = 'Hissavtal';
  await p.getByRole('button', { name: 'Spara 3 dokument' }).click(); await p.waitForTimeout(3500);
  ok(await rader.filter({ hasText: 'är sparat.' }).count() === 2 && (await rader.nth(1).innerText()).includes('Sparades inte.'), 'två sparas och den som misslyckades står kvar och är märkt');
  ok(anrop.slice(fore).some((x) => x.startsWith('DELETE /storage/')), 'filen till det som inte sparades tas bort igen');
  ok((await rader.nth(1).getByLabel('Vem avtalet är med').inputValue()) === 'Hissbolaget Upp', 'det som skrevs finns kvar');
  await p.getByRole('button', { name: 'Spara dokumentet' }).click(); await p.waitForTimeout(1500);
  ok(await p.getByText('3 dokument är sparade.').isVisible() && !(await flera.count()), 'andra försöket sparar det sista');
  const sparat = anrop.slice(fore).filter((x) => x.startsWith('BODY /rest/v1/rpc/spara_dokument'));
  ok(sparat.length === 4 && sparat.at(-1).includes('"p_motpart":"Hissbolaget Upp"') && sparat.at(-1).includes('"p_slut":"2028-06-30"'), 'inget sparas två gånger, och avtalet får motpart och slutdatum');
  await p.context().close();

  // 7. I läsläge kan inget kastas, läggas tillbaka eller raderas, och Idag frågar inget
  lage = 'slut';
  dokument.push({ id: 'd8', titel: 'Väntar på ja', typ: 'ovrigt', datum: null, filvag: 'f1/dokument/v.pdf', uppladdad: tid(-9), borttagen: tid(-2), borttagen_av: 'p2', radering_begard: tid(-1), radering_begard_av: 'p2' });
  p = await ny(1280);
  ok(!(await p.locator('main ol > li').filter({ hasText: /raderas för gott|kan gallras/ }).count()), 'i läsläge frågar Idag inget om dokumenten');
  await meny(p, 'Dokument och avtal');
  ok(!(await p.locator('main details.mer').count()) && !(await p.getByRole('button', { name: 'Skriv in besluten' }).count()), 'i läsläge kan inget kastas och inga beslut skrivas in');
  await p.getByRole('button', { name: /Visa papperskorgen|Dölj papperskorgen/ }).click().catch(() => {}); await p.waitForTimeout(200);
  const korg = p.locator('section', { has: p.getByRole('heading', { name: 'Papperskorgen' }) });
  if (!(await korg.getByText('Väntar på ja').isVisible())) { await korg.getByRole('button', { name: /papperskorgen/ }).click(); await p.waitForTimeout(200); }
  ok(await korg.getByText('Väntar på ja').isVisible() && !(await korg.getByRole('button', { name: /Lägg tillbaka|Radera/ }).count()), 'papperskorgen syns men inget kan ändras');
  if (process.env.BILD) await p.screenshot({ path: S + 'dok-dator.png', fullPage: true });
  await p.close();

  ok(fel.length === 0, 'inga fel i konsolen ' + fel.join(' | '));
  await b.close();
})();
