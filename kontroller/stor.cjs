// En stor förening efter fem år: 1 300 dokument, 2 400 fakturor, 1 250 avslutade ärenden och 160 leverantörer.
// Databasen lämnar högst 1 000 rader per fråga. Inget får försvinna utan att det syns, och ingen lista får bli tusentals rader lång.
// Föreningen låter förvaltaren betala, så ingen faktura markeras någonsin som betald i Styrsam.
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const B = 'http://localhost:4180/';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const jwt = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'u1', exp, role: 'authenticated', aud: 'authenticated' }) + '.x';
const user = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'karin@exempel.se', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const dag = (n) => new Date(Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const tid = (n) => new Date(Date.now() + n * 864e5).toISOString();
const id = (n) => n.toString(16).padStart(8, '0').split('').reverse().join('') + '-0000-4000-8000-000000000000';
const gor = (n, f) => Array.from({ length: n }, (_, i) => f(i));

const leverantorer = gor(160, (i) => ({ id: 'l' + i, namn: `Firma ${String(i).padStart(3, '0')} AB`, orgnr: null, bankgiro: `${5000 + i}-${1000 + i}`, blockerad: null }));
const fakturor = gor(2400, (i) => ({ id: 'f' + i, leverantor_id: 'l' + (i % 160), fakturanummer: 'NR' + i, belopp: 1000 + i, bankgiro: '5000-1000', forfaller: dag(20 - Math.floor(i * 0.76)),
  status: i < 3 ? 'att_attestera' : i === 2000 ? 'avvisad' : 'attesterad', betald: null, underlag: i === 2399 ? 'f1/fakturor/gammal.pdf' : null, inkom: tid(-10 - i * 0.76), leverantorer: { namn: leverantorer[i % 160].namn }, attester: i < 3 ? [] : [{ person_id: 'p2', attesterad: tid(-9 - i * 0.76) }] }));
const dokument = gor(1300, (i) => ({ id: 'd' + i, titel: i === 1299 ? 'Takritningen från 1931' : `Papper ${i}`, typ: ['protokoll', 'avtal', 'ovrigt'][i % 3], datum: dag(-i), filvag: `f1/dokument/${i}.pdf`, uppladdad: tid(-i), borttagen: null, for_boende: false }));
const arende = (i, status) => ({ id: id(i + (status === 'klart' ? 100000 : 1)), rubrik: `Felanmälan ${status === 'klart' ? 'gammal' : 'ny'} ${i}`, kategori: 'felanmalan', meddelande: 'Kranen droppar.', status, skapad: tid(-i / 3), vantar_pa_svar: status !== 'klart' && i < 5,
  avsandare_namn: `Boende ${i}`, svar: 'Tack, den är lagad.', svar_via: 'epost', besvarad: tid(-i / 3), besvarad_av: 'p2', har_lank: true, kalla: 'formulär' });
const oppna = gor(40, (i) => arende(i, 'nytt')), klara = gor(1250, (i) => arende(i, 'klart'));

(async () => {
  let fel = 0; const ok = (v, t) => { if (!v) fel++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
  const brister = []; let flest = 0;
  const b = await chromium.launch();
  const svara = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });
  const tradar = [];
  const hanterare = async (route) => {
    const r = route.request(), u = new URL(r.url()), p = u.pathname, q = u.searchParams;
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    const ett = (r.headers().accept || '').includes('vnd.pgrst.object');
    if (p === '/auth/v1/otp') return svara(route, {});
    if (p === '/auth/v1/verify') return svara(route, { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r1', user });
    if (p === '/auth/v1/user') return svara(route, user);
    const lista = (l) => { const fran = Number(q.get('offset') ?? 0), sida = l.slice(fran, fran + Math.min(1000, Number(q.get('limit') ?? 1000))); flest = Math.max(flest, sida.length); return svara(route, ett ? sida[0] ?? null : sida); };
    if (p === '/rest/v1/personer') return lista(q.has('auth_user_id') ? [{ id: 'p1', namn: 'Karin Prov' }] : [{ id: 'p1', namn: 'Karin Prov' }, { id: 'p2', namn: 'Anna Prov' }]);
    if (p === '/rest/v1/roller') return lista(q.has('person_id') ? [{ roll: 'kassor', mandat_fran: '2026-01-01', mandat_till: null, foreningar: { id: 'f1', namn: 'Brf Storgården' } }]
      : [{ id: 'r1', person_id: 'p1', roll: 'kassor', firmatecknare: true, mandat_fran: '2026-01-01', mandat_till: null, personer: { namn: 'Karin Prov' } }, { id: 'r2', person_id: 'p2', roll: 'ordforande', firmatecknare: true, mandat_fran: '2026-01-01', mandat_till: null, personer: { namn: 'Anna Prov' } }]);
    if (p === '/rest/v1/foreningar') return lista([{ typ: 'brf', betalar_sjalv: false, formular_nyckel: 'abcdef0123456789abcdef0123456789' }]);
    if (p === '/rest/v1/abonnemang') return lista([{ status: 'aktiv', prov_till: null, hushall: 900 }]);
    if (p === '/rest/v1/attestordning') return lista([{ grans: 25000, suppleanter_attesterar: false }]);
    if (p === '/rest/v1/dokument') return lista(q.get('borttagen') === 'not.is.null' ? [] : dokument);
    if (p === '/rest/v1/leverantorer') return lista(leverantorer);
    if (p === '/rest/v1/fakturor') return lista(!q.has('or') ? fakturor : fakturor.filter((f) => f.status === 'att_attestera' || (f.status === 'attesterad' && f.forfaller >= dag(-365))));
    if (p === '/rest/v1/attester') return lista(fakturor.filter((f) => f.status === 'attesterad').map((f) => ({ faktura_id: f.id, person_id: 'p2', attesterad: f.inkom })));
    if (p === '/rest/v1/arenden') return lista(q.get('status') === 'eq.klart' ? klara : oppna);
    if (p === '/rest/v1/rpc/arendemeddelanden') { const ids = JSON.parse(r.postData()).p_arenden; tradar.push(ids.length); return svara(route, []); }
    if (p === '/rest/v1/rpc/far_hantera_roller') return svara(route, true);
    if (p === '/rest/v1/rpc/abonnemang_lage') return svara(route, 'aktiv');
    if (p === '/rest/v1/rpc/registrera_besok') return svara(route, undefined, 204);
    if (p.startsWith('/storage/v1/object/sign/')) return svara(route, { signedURL: '/object/sign/x.pdf?token=t' });
    return svara(route, ett ? null : []);
  };
  for (const bredd of [390, 1280]) {
    const c = await b.newContext({ viewport: { width: bredd, height: 844 }, reducedMotion: 'reduce', locale: 'sv-SE', timezoneId: 'Europe/Stockholm' });
    await c.route('https://valv.test/**', hanterare);
    const p = await c.newPage(); p.on('pageerror', (e) => brister.push(e.message));
    const t = (x) => `${bredd}: ${x}`, main = p.locator('main'), text = () => main.innerText();
    const till = async (s) => { await p.evaluate((x) => { location.hash = x }, s); await p.waitForTimeout(900); };
    await p.goto(B); await p.waitForTimeout(700);
    await p.locator('[data-test=valkommen]').or(p.getByLabel('E-postadress')).first().waitFor().catch(() => {})
    if (await p.locator('[data-test=valkommen]').isVisible().catch(() => false)) await p.getByRole('button', { name: 'Logga in', exact: true }).click();
    await p.getByLabel('E-postadress').fill('karin@exempel.se'); await p.getByRole('button', { name: 'Skicka kod' }).click(); await p.waitForTimeout(400);
    await p.getByLabel('Koden från mejlet').fill('123456'); await p.getByRole('button', { name: 'Logga in' }).click(); await p.waitForTimeout(1300);

    await till('dokument');
    const rader = main.locator('ul.ark > li');
    ok(await rader.count() === 25 && /Visar 25 av 1\s300\./.test(await text()), t('dokumenten visas 25 i taget, och det står hur många de är'));
    await main.getByRole('button', { name: 'Visa 25 till' }).click(); ok(await rader.count() === 50, t('Visa 25 till visar nästa del'));
    await p.getByLabel('Sök bland dokumenten').fill('takritningen'); await p.waitForTimeout(200);
    ok(await rader.count() === 1 && /Takritningen från 1931/.test(await text()), t('det äldsta av 1 300 dokument går att hitta'));
    await p.getByLabel('Sök bland dokumenten').fill(''); await p.locator('[data-test=dokument-sort]').selectOption('avtal'); await p.waitForTimeout(200);
    ok(/Visar 25 av 433\./.test(await text()), t('en sort i taget går att visa'));
    if (process.env.BILD) await p.screenshot({ path: require('./ut.cjs') + `stor-dokument-${bredd}.png` });

    await till('ekonomi');
    ok(/1 000 kr/.test((await text()).replace(/\s/g, ' ')), t('de fakturor som väntar på attest visas'));
    await main.getByRole('tab', { name: /Attesterade/ }).click(); await p.waitForTimeout(300);
    const iListan = Number((await main.getByRole('tab', { name: /Attesterade/ }).innerText()).replace(/\D/g, ''));
    ok(iListan === fakturor.filter((f) => f.status === 'attesterad' && f.forfaller >= dag(-90)).length && iListan < 160, t(`när förvaltaren betalar står en attesterad faktura kvar i tre månader, inte för alltid (${iListan})`));
    ok(await main.locator('[role=tabpanel] ul.ark > li').count() === 25, t('de attesterade visas 25 i taget'));
    const till_f = main.locator('[data-test=till-forvaltaren]'), rakna = async () => Number((await till_f.getByRole('status').innerText()).match(/^\d+/)?.[0] ?? 0);
    const manad = await rakna(); if (process.env.BILD) await till_f.screenshot({ path: require('./ut.cjs') + `stor-forvaltaren-${bredd}.png` });
    await till_f.getByLabel('Vilka fakturor').selectOption('alla'); const alla = await rakna();
    ok(await till_f.getByLabel('Vilka fakturor').inputValue() === 'alla' && alla === iListan && manad > 0 && manad < alla, t(`listan till förvaltaren börjar med de nya, och alla går att välja (${manad} av ${alla})`));
    await p.evaluate(() => { const o = window.open; window.open = (...a) => { const w = o(...a); if (w) w.print = () => {}; return w }; });
    const [papper] = await Promise.all([p.waitForEvent('popup'), till_f.getByRole('button', { name: 'Skriv ut listan' }).click()]); await papper.waitForFunction(() => !!document.querySelector('.sum')); await papper.waitForTimeout(400);
    ok(await papper.locator('tbody tr').count() === alla + 1 && /Attesterad av Anna Prov/.test(await papper.locator('tbody tr').first().innerText()) && await papper.locator('.huvud').innerText().then((x) => /Brf Storgården/.test(x)), t('pappret har varje faktura, vem som attesterade och föreningens namn'));
    if (process.env.BILD) require('node:fs').writeFileSync(require('./ut.cjs') + 'stor-forvaltaren.pdf', await papper.pdf({ preferCSSPageSize: true })); await papper.close();

    await till('kommande');
    ok(!/Dagen har passerat/.test(await text()) && /Förvaltaren betalar den\./.test(await text()), t('Kommande påstår inte att en faktura som förvaltaren betalar är försenad'));

    await till('leverantorer');
    await p.locator('[data-test=leverantor-sok]').fill('5159-1159'); await p.waitForTimeout(200);
    ok(/Firma 159 AB/.test(await text()) && !/Firma 158 AB/.test(await text()), t('en leverantör hittas på sitt bankgiro'));

    await till('sok'); await p.waitForTimeout(900);
    const falt = p.locator('[data-test=sok-falt]'), aldre = p.locator('[data-test=sok-aldre]');
    await falt.fill('NR2399'); await p.waitForTimeout(400);
    ok(await aldre.count() === 1 && /Förföll \d+ \w+ \d{4}\. Attesterad\./.test(await aldre.innerText()) && await aldre.getByRole('button', { name: /Visa fakturan/ }).isVisible(), t('Sök hittar en fem år gammal faktura och kan visa den'));
    await falt.fill('NR2000'); await p.waitForTimeout(400); ok(/Avvisad\./.test(await aldre.first().innerText()), t('Sök hittar en avvisad faktura'));
    await falt.fill('NR290'); await p.waitForTimeout(400); ok(await aldre.count() === 1, t('en faktura som inte längre står under Fakturor visas i Sök i stället för att leda dit'));
    await falt.fill('NR100'); await p.waitForTimeout(400); await p.locator('[data-test=sok-grupp] button', { hasText: 'Faktura NR100.' }).click(); await p.waitForTimeout(1300);
    ok(/#ekonomi$/.test(p.url()) && await main.getByRole('tab', { name: /Attesterade/ }).getAttribute('aria-selected') === 'true' && await main.locator('#faktura-f100').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight - 100; }), t('träffen på en attesterad faktura öppnar rätt flik och visar fakturan, även långt ner i listan'));
    await till('sok'); await p.waitForTimeout(600);
    await falt.fill('gammal 1249'); await p.waitForTimeout(400);
    await p.locator('[data-test=sok-grupp] button').first().click(); await p.waitForTimeout(1500);
    ok(/#arenden$/.test(p.url()) && /Felanmälan gammal 1249/.test(await text()) && !/Felanmälan gammal 1248/.test(await text()), t('träffen på ett avslutat ärende leder till just det ärendet'));
    const synsRad = (l) => l.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
    ok(await synsRad(main.getByText('Felanmälan gammal 1249', { exact: true })), t('ärendet syns utan att man rullar'));
    ok(Math.max(...tradar) <= 500, t('trådarna med medlemmarna hämtas högst 500 åt gången'));
    if (process.env.BILD) await p.screenshot({ path: require('./ut.cjs') + `stor-arende-${bredd}.png` });
    await p.getByLabel('Sök ärende').fill(''); await p.waitForTimeout(300);
    ok(/Visar 25 av 1\s250\./.test(await text()), t('alla avslutade ärenden finns med, 25 i taget'));
    await till('idag'); await till('arenden'); ok(await p.getByLabel('Sök ärende').inputValue() === '', t('nästa gång är sökfältet tomt'));

    await till('sok'); await falt.fill('takritningen'); await p.waitForTimeout(400); await p.locator('[data-test=sok-grupp] button').first().click(); await p.waitForTimeout(1200);
    ok(await rader.count() === 1 && await synsRad(main.getByText('Takritningen från 1931', { exact: true })), t('träffen på ett dokument leder till just det dokumentet'));
    await till('sok'); await falt.fill('Firma 157'); await p.waitForTimeout(400); await p.locator('[data-test=sok-grupp]', { hasText: 'Leverantörer' }).getByRole('button').first().click(); await p.waitForTimeout(1200);
    ok(/#leverantorer$/.test(p.url()) && await synsRad(main.getByText('Firma 157 AB', { exact: true })) && !/Firma 156 AB/.test(await text()), t('träffen på en leverantör leder till just den'));
    for (const s of ['idag', 'ekonomi', 'arenden', 'dokument', 'leverantorer', 'kommande', 'overlamning', 'kontroll', 'forvaltning', 'moten', 'nyheter', 'beslut']) {
      await till(s); const [hojd, bred] = await p.evaluate(() => [document.documentElement.scrollHeight, document.documentElement.scrollWidth]);
      ok(hojd < 40000 && bred <= bredd && !/gick inte att hämta/.test(await text()), t(`${s} är en sida man kan läsa (${hojd} punkter hög)`));
    }
    await till('dokument'); await p.emulateMedia({ media: 'print' }); await p.evaluate(() => window.dispatchEvent(new Event('beforeprint'))); await p.waitForTimeout(300);
    ok(await rader.count() === 1300, t('på papper kommer alla dokument med'));
    await c.close();
  }
  ok(flest === 1000, 'provet har rader nog för att databasens gräns ska märkas');
  ok(brister.length === 0, `inga fel på sidan ${brister.slice(0, 3).join(' | ')}`);
  await b.close(); console.log(fel ? `${fel} FEL` : 'allt ok'); process.exit(fel ? 1 : 0);
})();
