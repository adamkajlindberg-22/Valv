// Abonnemanget i det riktiga läget, med Supabase simulerat: provperiod, beställning, läsläge, avsluta uppdrag och överlämning.
const UT = require('./ut.cjs');
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const B = 'http://localhost:4180/';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const jwt = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'u1', exp, role: 'authenticated', aud: 'authenticated' }) + '.c2lnbmF0dXJl';
const user = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'karin@exempel.se', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const iso = (n) => new Date(Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

(async () => {
  const b = await chromium.launch(); const fel = []; const anrop = [];
  const ok = (v, t) => { console.log((v ? 'OK   ' : 'FEL  ') + t); if (!v) process.exitCode = 1; };
  const svara = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });

  let far = true; let lage = 'prov'; let typ = 'brf';
  let rad = { prov_till: iso(10), hushall: null, fakturaadress: null, leverans: null, mottagare: null, pris_per_ar: null, bestalld: null, bestalld_av_namn: null, faktura_belopp: null, faktura_forfaller: null, betald_till: null };
  const fakturor = [
    { id: 'fa1', leverantor_id: 'l1', fakturanummer: 'T-1001', belopp: 18750, bankgiro: '111-2222', forfaller: iso(4), status: 'att_attestera', sparr_skal: null, bankgiro_bekraftat_av: null, leverantorer: { namn: 'Testgrens Fastighetsservice' }, attester: [] },
  ];
  const arenden = [{ id: 'a1', rubrik: 'Felanmälan från lägenhet 1102', kategori: 'felanmalan', meddelande: 'Lampan i trapphuset är trasig.', avsandare_namn: 'Testa Persson', avsandare_kontakt: null, skapad: new Date().toISOString(), status: 'nytt' }];

  const hanterare = async (route) => {
    const req = route.request(); const u = new URL(req.url()); const m = req.method();
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    anrop.push(m + ' ' + u.pathname + u.search);
    if (req.postData()) anrop.push('BODY ' + req.postData());
    const objekt = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
    const ett = (r) => svara(route, 200, objekt ? r : [r]);
    if (u.pathname === '/auth/v1/otp') return svara(route, 200, {});
    if (u.pathname === '/auth/v1/verify') return svara(route, 200, { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r1', user });
    if (u.pathname === '/auth/v1/user') return svara(route, 200, user);
    if (u.pathname === '/auth/v1/logout') return svara(route, 204);
    if (u.pathname === '/rest/v1/personer' && u.search.includes('auth_user_id')) return ett({ id: 'p1', namn: 'Karin Kassör' });
    if (u.pathname === '/rest/v1/personer') return svara(route, 200, []);
    if (u.pathname === '/rest/v1/roller' && u.search.includes('forening_id')) return svara(route, 200, [
      { id: 'r2', person_id: 'p3', roll: 'ledamot', firmatecknare: false, mandat_fran: '2026-01-01', mandat_till: null, personer: { namn: 'Bertil Testberg' } },
      { id: 'r1', person_id: 'p1', roll: 'kassor', firmatecknare: true, mandat_fran: '2026-01-01', mandat_till: null, personer: { namn: 'Karin Kassör' } },
    ]);
    if (u.pathname === '/rest/v1/roller') return svara(route, 200, [{ roll: 'kassor', mandat_fran: '2026-01-01', mandat_till: null, foreningar: { id: 'f1', namn: 'Brf Testlinden' } }]);
    if (u.pathname === '/rest/v1/rpc/far_hantera_roller') return svara(route, 200, far);
    if (u.pathname === '/rest/v1/inbjudningar') return svara(route, 200, []);
    if (u.pathname === '/rest/v1/fakturor') return svara(route, 200, fakturor);
    if (u.pathname === '/rest/v1/arenden') return svara(route, 200, arenden);
    if (u.pathname === '/rest/v1/attestordning') return ett({ grans: 25000 });
    if (u.pathname === '/rest/v1/foreningar') return ett({ typ, formular_nyckel: 'a'.repeat(32) });
    if (u.pathname === '/rest/v1/abonnemang') return ett(rad);
    if (u.pathname === '/rest/v1/rpc/abonnemang_lage') return svara(route, 200, lage);
    if (u.pathname === '/rest/v1/rpc/registrera_besok') return svara(route, 204);
    if (u.pathname === '/rest/v1/rpc/bestall') {
      const x = JSON.parse(req.postData());
      rad = { ...rad, hushall: x.p_hushall, fakturaadress: x.p_fakturaadress, leverans: x.p_leverans, mottagare: x.p_mottagare, pris_per_ar: 4000, bestalld: iso(0), bestalld_av_namn: 'Karin Kassör' };
      lage = 'bestalld';
      return svara(route, 200, 4000);
    }
    if (u.pathname === '/rest/v1/rpc/avsluta_uppdrag') return svara(route, 204);
    if (m === 'GET' && !u.pathname.startsWith('/rest/v1/rpc/') && u.pathname.startsWith('/rest/v1/')) return svara(route, 200, objekt ? null : []);
    return svara(route, 404, { message: 'okänt' });
  };

  const ny = async () => {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    p.on('pageerror', (e) => fel.push(e.message));
    p.on('console', (msg) => msg.type() === 'error' && !msg.text().includes('Failed to load resource') && fel.push(msg.text()));
    await p.route('https://valv.test/**', hanterare);
    await p.goto(B); await p.waitForTimeout(800);
    await (async () => { const sb = p.locator('[data-test=valkommen]'); await sb.or(p.getByLabel('E-postadress')).first().waitFor().catch(() => {}); if (await sb.isVisible().catch(() => false)) await p.getByRole('button', { name: 'Logga in', exact: true }).click(); })(); await p.getByLabel('E-postadress').fill('karin@exempel.se');
    await p.getByRole('button', { name: 'Skicka kod' }).click(); await p.waitForTimeout(400);
    await p.getByLabel('Koden från mejlet').fill('123456');
    await p.getByRole('button', { name: 'Logga in' }).click(); await p.waitForTimeout(1400);
    return p;
  };

  // 1. Provperioden på Idag
  const p = await ny();
  ok(await p.getByText(/Ni provar Styrsam till .*, 10 dagar kvar\./).isVisible(), 'Idag visar provperioden och dagarna som är kvar');
  ok(await p.getByRole('button', { name: 'Beställ Styrsam' }).isVisible(), 'två veckor före slutet erbjuds beställningen');
  ok(anrop.filter((a) => a.startsWith('POST /rest/v1/rpc/registrera_besok')).length === 1, 'besöket registreras en gång');
  ok(anrop.includes('BODY ' + JSON.stringify({ p_forening: 'f1' })), 'besöket gäller föreningen');

  // 2. Beställningen
  await p.getByRole('button', { name: 'Beställ Styrsam' }).click(); await p.waitForTimeout(800);
  ok(await p.getByRole('heading', { name: 'Abonnemang', level: 1 }).isVisible(), 'sidan Abonnemang öppnas');
  ok(await p.getByText(/Ni provar Styrsam gratis till .*, 10 dagar kvar\. Inget betalas om ni inte beställer\./).isVisible(), 'ingressen säger vad som gäller');
  ok(await p.getByText('Priset visas när du har skrivit antalet.').isVisible(), 'utan antal visas inget pris');
  await p.getByLabel('Antal hushåll i föreningen').fill('32');
  ok(await p.getByText(/Fakturan blir 5\s000\skr per år: 4\s000\skr plus 1\s000\skr i moms\./).isVisible(), 'priset räknas när antalet skrivs, med moms först');
  ok(await p.getByText('31–50 hushåll (er förening)').isVisible(), 'prislistan visar föreningens nivå');
  await p.getByLabel('Antal hushåll i föreningen').fill('32 st');
  ok(await p.getByLabel('Antal hushåll i föreningen').inputValue() === '32', 'bara siffror tas emot');
  await p.getByRole('button', { name: 'Beställ Styrsam' }).click(); await p.waitForTimeout(300);
  ok(await p.getByRole('alert').getByText('Skriv föreningens fakturaadress.').isVisible(), 'fakturaadressen krävs');
  await p.getByLabel('Fakturaadress').fill('Brf Testlinden\nBox 1\n100 00 Exempelstad');
  await p.getByLabel('E-postadress för fakturan').fill('kassor@exempel.se');
  await p.getByRole('button', { name: 'Beställ Styrsam' }).click(); await p.waitForTimeout(300);
  ok(await p.getByRole('alert').getByText(/Kryssa i att du godkänner/).isVisible(), 'villkoren måste godkännas');
  ok(await p.getByRole('link', { name: 'Läs hela villkoren' }).getAttribute('href') === '../villkor/', 'länk till hela villkoren');
  ok(await p.getByRole('link', { name: 'biträdesavtalet' }).getAttribute('href') === '../bitradesavtal/', 'länk till biträdesavtalet');
  ok(await p.locator('button.bg-ink, button[class*="primar"]').count() <= 1, 'högst en primär knapp');
  await p.getByLabel(/Jag godkänner villkoren/).check();
  await p.getByRole('button', { name: 'Beställ Styrsam' }).click(); await p.waitForTimeout(500);
  ok(await p.getByText(/Beställningen av Styrsam för Brf Testlinden skickas om tio sekunder/).isVisible(), 'det står när beställningen skickas, och den kan ångras');
  await p.getByRole('button', { name: 'Ångra' }).click(); await p.waitForTimeout(10600);
  ok(!anrop.some((a) => a.startsWith('POST /rest/v1/rpc/bestall')), 'ångrad beställning skickas aldrig');
  await p.getByRole('button', { name: 'Beställ Styrsam' }).click(); await p.waitForTimeout(500);
  ok(!anrop.some((a) => a.startsWith('POST /rest/v1/rpc/bestall')), 'inget skickas under ångra-tiden');
  await p.waitForTimeout(10800);
  ok(anrop.includes('BODY ' + JSON.stringify({ p_forening: 'f1', p_hushall: 32, p_fakturaadress: 'Brf Testlinden\nBox 1\n100 00 Exempelstad', p_leverans: 'pdf', p_mottagare: 'kassor@exempel.se', p_referens: null, p_villkor_version: '2027-01-utkast-13', p_beslut: null })), 'beställningen skickar rätt fält och villkorens version');
  ok(await p.getByText(/Beställningen är gjord\. Fakturan på 5\s000\skr med moms kommer till kassor@exempel\.se inom en vecka/).isVisible(), 'det står vad som hände och vad som händer sedan');
  ok(await p.getByText('Karin Kassör, ' , { exact: false }).isVisible() && await p.getByText('Beställt av').isVisible(), 'det syns vem som godkände');
  ok(!(await p.getByLabel('Antal hushåll i föreningen').count()), 'formuläret är borta efter beställningen');
  ok(await p.getByText(/5\s000\skr med moms \(4\s000\skr utan moms\)/).isVisible(), 'beställningen visar priset med och utan moms');
  ok(await p.getByText('Så mycket blir fakturan, med 25 procent moms', { exact: false }).isVisible() && await p.getByText(/^9\s600\skr utan moms$/).isVisible() && (await p.locator('li', { hasText: 'Fler än 120 hushåll' }).innerText()).replace(/\s/g, ' ').includes('12 000 kr'), 'prislistan visar priset med moms först');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), 'sidan får plats på mobilen');
  if (process.env.BILD) await p.screenshot({ path: UT + 'abonnemang.png', fullPage: true });

  // 3. Avsluta uppdrag och överlämning
  await p.getByRole('button', { name: 'Meny', exact: true }).click(); await p.waitForTimeout(700);
  await p.getByRole('button', { name: /^Styrelsen\b/ }).click(); await p.waitForTimeout(900);
  ok(!(await p.getByRole('button', { name: 'Avsluta uppdraget' }).count()), 'avsluta uppdrag ligger bakom ett eget val');
  await p.getByRole('button', { name: 'Byt eller avsluta ett uppdrag' }).click(); await p.waitForTimeout(300);
  const bertil = p.locator('li', { hasText: 'Bertil Testberg' });
  ok(await bertil.getByRole('button', { name: 'Avsluta uppdraget' }).isVisible(), 'uppdraget kan avslutas för en annan ledamot');
  ok(!(await p.locator('li', { hasText: 'Karin Kassör (du)' }).getByRole('button', { name: 'Avsluta uppdraget' }).count()), 'men inte för det egna');
  await bertil.getByRole('button', { name: 'Avsluta uppdraget' }).click(); await p.waitForTimeout(400);
  ok(await p.getByText(/Uppdraget för Bertil Testberg som ledamot avslutas om tio sekunder\. Sedan kan Bertil inte längre se föreningen\./).isVisible(), 'det står vad som händer och när');
  ok(!anrop.some((a) => a.startsWith('POST /rest/v1/rpc/avsluta_uppdrag')), 'inget sparas under ångra-tiden');
  await p.waitForTimeout(10800);
  ok(anrop.includes('BODY ' + JSON.stringify({ p_roll: 'r2' })), 'efter tio sekunder avslutas rätt uppdrag');
  ok(await p.getByText(/Bertil Testberg har inte längre något uppdrag i Brf Testlinden/).isVisible(), 'det står vad som hände');
  await p.getByRole('button', { name: 'Meny', exact: true }).click(); await p.waitForTimeout(700);
  await p.getByRole('button', { name: /^Föreningen(?!s)/ }).click(); await p.waitForTimeout(900);
  await p.getByRole('button', { name: /Överlämning vid styrelsebyte/ }).click(); await p.waitForTimeout(900);
  ok(await p.getByRole('heading', { name: 'Överlämning i Brf Testlinden', level: 1 }).isVisible(), 'överlämningen öppnas');
  ok(await p.getByText(/Testgrens Fastighetsservice, 18\s750\skr, förfaller/).isVisible(), 'fakturan som väntar står med');
  ok(await p.getByText(/Felanmälan från lägenhet 1102, kom in/).isVisible(), 'ärendet som väntar står med');
  ok(await p.getByText(/Attestgränsen är 25\s000\skr/).isVisible(), 'attestgränsen står med');
  ok(await p.getByRole('button', { name: 'Skriv ut överlämningen' }).isVisible(), 'den kan skrivas ut');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), 'överlämningen får plats på mobilen');
  ok(await p.getByRole('button', { name: 'Meny', exact: true }).getAttribute('aria-current') === 'page', 'menyn längst ner visar Meny');
  await p.close();

  // 4. Läsläge efter provperioden
  lage = 'slut'; rad = { ...rad, prov_till: iso(-3), hushall: null, bestalld: null, bestalld_av_namn: null, pris_per_ar: null };
  const l = await ny();
  ok(await l.getByText('Styrsam är i läsläge', { exact: true }).isVisible(), 'läsläget står överst');
  ok(await l.getByText(/Provperioden slutade .*Ni kan läsa och ta ut allt som finns här, men inte lägga till något nytt\. Ingenting har raderats\./).isVisible(), 'det står vad läsläget betyder');
  ok(await l.getByText(/Medlemmarnas formulär fungerar som vanligt/).isVisible(), 'medlemmarna påverkas inte');
  await l.getByRole('button', { name: 'Fakturor', exact: true }).click(); await l.waitForTimeout(900);
  ok(await l.getByText('Testgrens Fastighetsservice').isVisible() && !(await l.getByRole('button', { name: 'Attestera' }).count()), 'fakturan syns men kan inte attesteras');
  await l.getByRole('button', { name: 'Ärenden', exact: true }).click(); await l.waitForTimeout(900);
  ok(await l.getByText('Lampan i trapphuset är trasig.').isVisible() && !(await l.getByRole('button', { name: /klart/i }).count()), 'ärendet syns men kan inte markeras klart');
  ok(await l.getByText('Styrsam är i läsläge', { exact: true }).isVisible(), 'läsläget står överst på varje sida');
  await l.getByRole('button', { name: 'Beställ Styrsam' }).click(); await l.waitForTimeout(800);
  ok(await l.getByLabel('Antal hushåll i föreningen').isVisible(), 'man kan beställa i läsläget');
  await l.close();

  // 5. En ledamot som inte får beställa, och en samfällighet
  far = false; typ = 'samfallighet'; lage = 'prov'; rad = { ...rad, prov_till: iso(40) };
  const m = await ny();
  ok(await m.getByText(/Ni provar Styrsam till .*, 40 dagar kvar\./).isVisible(), 'långt kvar: provperioden står på Idag');
  await m.getByRole('button', { name: 'Läs om abonnemanget' }).click(); await m.waitForTimeout(800);
  ok(await m.getByText('Styrelsebeslutet om att beställa').isVisible() && await m.getByText(/Ordföranden eller en firmatecknare kan beställa utan att skriva det här/).isVisible(), 'en annan ordinarie ledamot beställer med hänvisning till ett styrelsebeslut');
  ok(!(await m.getByLabel('Antal hushåll i föreningen').count()), 'och ser inget formulär');
  await m.close();

  // 6. Obetald faktura
  far = true; typ = 'brf'; lage = 'obetald'; rad = { ...rad, hushall: 32, pris_per_ar: 4000, bestalld: iso(-50), faktura_belopp: 5000, faktura_forfaller: iso(-20) };
  const o = await ny();
  ok(await o.getByText('Fakturan för Styrsam är inte betald').isVisible(), 'en obetald faktura står på Idag');
  ok(await o.getByText(/Är den inte betald om 40 dagar går Styrsam över till läsläge\. Ingenting raderas\./).isVisible(), 'det står när läsläget börjar');
  await o.close();

  console.log('sidfel:', fel);
  await b.close();
})();
