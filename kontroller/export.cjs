// Ta ut föreningens uppgifter och mer tid att ångra, i det riktiga läget med Supabase simulerat.
const UT = require('./ut.cjs');
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const fs = require('fs');
const S = UT;
const { execFileSync } = require('child_process');
const B = 'http://localhost:4180/';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const jwt = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'u1', exp, role: 'authenticated', aud: 'authenticated' }) + '.c2lnbmF0dXJl';
const user = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'karin@exempel.se', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };

(async () => {
  const b = await chromium.launch(); const fel = []; const anrop = [];
  const ok = (v, t) => { console.log((v ? 'OK   ' : 'FEL  ') + t); if (!v) process.exitCode = 1; };
  const svara = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body), headers: { 'access-control-allow-origin': '*' } });
  const fakturor = [
    { id: 'fa1', leverantor_id: 'l1', fakturanummer: 'T-1004', belopp: 46250, bankgiro: '555-6666', forfaller: '2026-12-22', inkom: '2026-12-01T09:00:00Z', underlag: 'f1/fakturor/u1.pdf', status: 'att_attestera', sparr_skal: null, bankgiro_bekraftat_av: null, leverantorer: { namn: 'Testlumen El AB' }, attester: [{ person_id: 'p2' }] },
    { id: 'fa2', leverantor_id: 'l2', fakturanummer: 'T-1003', belopp: 9400.5, bankgiro: '5512-0937', forfaller: '2026-12-20', inkom: '2026-12-02T09:00:00Z', status: 'sparrad', sparr_typ: 'nytt_bankgiro', sparr_skal: 'Nytt bankgiro "5512-0937"', bankgiro_bekraftat_av: null, leverantorer: { namn: 'Testkraft Hiss AB' }, attester: [] },
  ];
  const hanterare = async (route) => {
    const req = route.request(); const u = new URL(req.url()); const m = req.method();
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    anrop.push(m + ' ' + u.pathname + u.search);
    const objekt = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
    const p = u.pathname;
    if (p.startsWith('/storage/v1/object/dokument/') && m === 'GET') {
      if (p.endsWith('/x.pdf')) return route.fulfill({ status: 200, contentType: 'application/pdf', body: Buffer.from('%PDF-1.4 stadgar'), headers: { 'access-control-allow-origin': '*' } });
      return svara(route, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
    }
    if (p === '/auth/v1/otp') return svara(route, 200, {});
    if (p === '/auth/v1/verify') return svara(route, 200, { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r1', user });
    if (p === '/auth/v1/user') return svara(route, 200, user);
    if (p === '/rest/v1/personer' && u.search.includes('auth_user_id')) { const r = { id: 'p1', namn: 'Karin Kassör' }; return svara(route, 200, objekt ? r : [r]); }
    if (p === '/rest/v1/personer') return svara(route, 200, [{ id: 'p1', namn: 'Karin Kassör' }, { id: 'p2', namn: 'Anna Testsson' }]);
    if (p === '/rest/v1/rpc/abonnemang_lage') return svara(route, 200, 'aktiv');
    if (p === '/rest/v1/abonnemang') { const r = { prov_till: '2026-01-01', hushall: 30, betald_till: '2099-01-01', bestalld: '2026-01-01' }; return svara(route, 200, (req.headers()['accept'] || '').includes('vnd.pgrst.object') ? r : [r]); }
    if (p === '/rest/v1/roller' && u.search.includes('forening_id')) return svara(route, 200, [
      { id: 'r1', person_id: 'p1', roll: 'kassor', firmatecknare: true, mandat_fran: '2026-01-01', mandat_till: null, personer: { namn: 'Karin Kassör' } },
      { id: 'r2', person_id: 'p2', roll: 'ledamot', firmatecknare: true, mandat_fran: '2026-01-01', mandat_till: null, personer: { namn: 'Anna Testsson' } },
    ]);
    if (p === '/rest/v1/roller') return svara(route, 200, [{ roll: 'kassor', mandat_fran: '2026-01-01', mandat_till: null, foreningar: { id: 'f1', namn: 'Brf Testlinden' } }]);
    if (p === '/rest/v1/rpc/far_hantera_roller') return svara(route, 200, true);
    if (p === '/rest/v1/inbjudningar') return svara(route, 200, []);
    if (p === '/rest/v1/fakturor') return svara(route, 200, fakturor);
    if (p === '/rest/v1/attester' && m === 'GET') return svara(route, 200, [{ faktura_id: 'fa1', person_id: 'p2', attesterad: '2026-12-03T10:15:00Z' }]);
    if (p === '/rest/v1/attester') return svara(route, 201);
    if (p === '/rest/v1/leverantorer') return svara(route, 200, [{ id: 'l1', namn: 'Testlumen El AB', orgnr: '556600-0004', bankgiro: '555-6666', bankgiro_historik: [] }, { id: 'l2', namn: 'Testkraft Hiss AB', orgnr: '556600-0003', bankgiro: '274-8810', bankgiro_historik: [] }]);
    if (p === '/rest/v1/leverantorskontroller') return svara(route, 200, []);
    if (p === '/rest/v1/logg') return svara(route, 200, [{ tid: '2026-12-03T10:15:00Z', tabell: 'attester', rad_id: 'x', handling: 'insert', andrade_falt: null, person_id: 'p2' }]);
    if (p === '/rest/v1/arenden') return svara(route, 200, []);
    if (p === '/rest/v1/dokument' && new URL(route.request().url()).searchParams.get('borttagen') === 'not.is.null') return svara(route, 200, []);
    if (p === '/rest/v1/dokument') return svara(route, 200, [{ id: 'd1', typ: 'stadgar', titel: 'Stadgar 2024', datum: '2024-05-20', filvag: 'f1/dokument/x.pdf', uppladdad: '2026-12-01T10:00:00Z', uppladdad_av: 'p1' }]);
    if (p === '/rest/v1/avtal') return svara(route, 200, []);
    if (p === '/rest/v1/lan') return svara(route, 200, [{ id: 'la1', namn: 'Taklånet', belopp: 6200000, ranta: 2.85, bunden_till: '2027-03-15' }]);
    if (p === '/rest/v1/budgetar') return svara(route, 200, [{ id: 'bu1', ar: 2027, rader: [{ id: 'arsavgifter', slag: 'arsavgifter', namn: null, belopp: 1200000, anteckning: null }], hojning: 3, fran_manad: 1, utfall: {}, utfall_till: null, antagen: '2026-12-03', antagen_av: 'p1', skapad: '2026-12-01T10:00:00Z', andrad: '2026-12-03T10:00:00Z' }]);
    if (p === '/rest/v1/offertforfragningar') return svara(route, 200, [{ id: 'of1', rubrik: 'Byta lås', underlag: '', sista_svarsdag: null, pris_per: 'totalt', underhall_id: null, vald_offert: null, vald_nar: null, vald_av: null, motivering: null, skapad: '2026-12-01T10:00:00Z' }]);
    if (p === '/rest/v1/offerter') return svara(route, 200, [{ id: 'o1', forfragan_id: 'of1', anbudsgivare: 'Testlås AB', orgnr: null, pris: 12000, moms: 'inkl', prisform: 'fast', fskatt: true, forsakring: false, referenser: false, dokument_id: null, inkom: '2026-12-02T10:00:00Z' }]);
    if (p === '/rest/v1/ansokningar') return svara(route, 200, [{ id: 'an1', slag: 'andrahand', arende_id: null, lagenhet: '1203', sokande: 'Karin Andersson', status: 'beviljad', fran: '2027-02-01', till: '2028-01-31', beslut_datum: '2026-12-10', skapad: '2026-12-01T10:00:00Z' }]);
    if (p === '/rest/v1/platser') return svara(route, 200, [{ id: 'pl1', slag: 'pplats', beteckning: '7', laddning: false, avgift: 450, avgift_per: 'manad', anteckning: null, skapad: '2026-12-01T10:00:00Z' }]);
    if (p === '/rest/v1/platsinnehav') return svara(route, 200, [{ id: 'pi1', plats_id: 'pl1', lagenhet: '1203', namn: 'Karin Andersson', kontakt: null, fran: '2026-12-01', till: null, momsklausul: null, skapad: '2026-12-01T10:00:00Z' }]);
    if (p === '/rest/v1/platsko') return svara(route, 200, [{ id: 'pk1', slag: 'pplats', lagenhet: '1104', namn: 'Olle Grip', kontakt: null, kodatum: '2026-12-02', ordning: 1, status: 'star', skapad: '2026-12-02T10:00:00Z' }]);
    if (p === '/rest/v1/platsregler') return svara(route, 200, [{ regler: 'En plats per lägenhet.', vid_nej: 'behall', svarsdagar: 7, oppen: true, andrad: '2026-12-01T10:00:00Z' }]);
    if (p === '/rest/v1/handelseuppgifter') return svara(route, 200, [{ id: 'h1', slag: 'plats', typ: 'vatten', rubrik: 'Huvudkranen', text: 'I källaren', for_boende: false }]);
    if (p === '/rest/v1/protokoll') return svara(route, 200, [{ id: 'pr1', mote_id: 'm1', status: 'justerat', innehall: {}, text: 'Protokoll nummer 4', signaturer: [{ person: 'p2', tid: '2026-12-05T10:00:00Z' }], justerat_tid: '2026-12-05T10:00:00Z', underskrivet: null, skapad: '2026-12-01T10:00:00Z', andrad: null, skapad_av: 'p1' }]);
    if (p === '/rest/v1/motesinspelningar') return svara(route, 200, [{ id: 'in1', mote_id: 'm1', satt: 'telefon', startad: '2026-12-01T18:00:00Z', startad_av: 'p1', samtycke: true, avslutad: '2026-12-01T19:00:00Z', utskrift_dokument: null, forslag_dokument: null, anvant: null }]);
    if (['/rest/v1/moten', '/rest/v1/nyheter', '/rest/v1/arende_meddelanden', '/rest/v1/underhall', '/rest/v1/stammor', '/rest/v1/motioner', '/rest/v1/bedrageri_rapporter', '/rest/v1/varnade_bankgiron', '/rest/v1/behorigheter', '/rest/v1/jav', '/rest/v1/javsdeklarationer', '/rest/v1/rutin_lasningar', '/rest/v1/avstamningar', '/rest/v1/bankrader', '/rest/v1/forslag', '/rest/v1/forslag_svar', '/rest/v1/besiktningar', '/rest/v1/besiktningsanmarkningar', '/rest/v1/motessvar', '/rest/v1/moteshandlingar', '/rest/v1/arendehandelser', '/rest/v1/revisorsfragor'].includes(p)) return svara(route, 200, []);
    if (p === '/rest/v1/arshjul') return svara(route, 200, [{ id: 'ar1', handelse: 'Föreningsstämma', datum: '2027-05-31', upprepning: 'arligen', typ: 'mote', ansvarig_person_id: 'p2', senast_klar: null, klar_av: null, avslutad: false }]);
    if (p === '/rest/v1/beslut') return svara(route, 200, [{ id: 'b1', mote_id: null, paragraf: null, beslutstext: 'Byta lås', ansvarig_person_id: 'p2', uppfoljning: '2027-01-15', status: 'beslutat' }]);
    if (p === '/rest/v1/foreningar') { const r = { namn: 'Brf Testlinden', orgnr: '769699-0001', typ: 'brf', formular_nyckel: 'n' }; return svara(route, 200, objekt ? r : [r]); }
    if (p === '/rest/v1/attestordning') return svara(route, 200, objekt ? { grans: 25000 } : [{ grans: 25000, beslutad: '2026-01-01' }]);
    return svara(route, 404, { message: 'okänt' });
  };
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const p = await c.newPage();
  p.on('pageerror', (e) => fel.push(e.message));
  p.on('console', (msg) => msg.type() === 'error' && !msg.text().includes('Failed to load resource') && fel.push(msg.text()));
  await p.route('https://valv.test/**', hanterare);
  await p.goto(B); await p.waitForTimeout(800);
  await (async () => { const sb = p.locator('[data-test=valkommen]'); await sb.or(p.getByLabel('E-postadress')).first().waitFor().catch(() => {}); if (await sb.isVisible().catch(() => false)) await p.getByRole('button', { name: 'Logga in', exact: true }).click(); })(); await p.getByLabel('E-postadress').fill('karin@exempel.se');
  await p.getByRole('button', { name: 'Skicka kod' }).click(); await p.waitForTimeout(400);
  await p.getByLabel('Koden från mejlet').fill('123456');
  await p.getByRole('button', { name: 'Logga in' }).click(); await p.waitForTimeout(1200);

  // Mer tid att ångra
  ok(!(await p.getByRole('switch', { name: /Mer tid att ångra/ }).count()), 'inställningarna ligger inte på Idag');
  await p.getByRole('button', { name: 'Meny', exact: true }).click(); await p.waitForTimeout(700);
  await p.getByRole('button', { name: /^Inställningar/ }).click(); await p.waitForTimeout(600);
  const vaxel = p.getByRole('switch', { name: /Mer tid att ångra/ });
  ok(await vaxel.isVisible(), 'Inställningar har Mer tid att ångra');
  ok(await vaxel.getAttribute('aria-checked') === 'false', 'den är av från början');
  await vaxel.click();
  ok(await vaxel.getAttribute('aria-checked') === 'true', 'den går att slå på');
  ok(await p.evaluate(() => localStorage.getItem('valv-angra')) === '30', 'valet sparas på enheten');
  await p.getByRole('button', { name: 'Fakturor', exact: true }).click(); await p.waitForTimeout(1000);
  await p.getByRole('button', { name: 'Attestera' }).first().click(); await p.waitForTimeout(300);
  const besked = await p.locator('[aria-live=polite]').innerText(); ok(besked.includes('Attesterad av Anna och dig'), 'beskedet säger vad som hände: ' + besked);
  await p.mouse.move(5, 5); await p.waitForTimeout(12500);
  ok(!anrop.some((a) => a.startsWith('POST /rest/v1/attester')), 'efter tolv sekunder är inget sparat');
  ok(await p.getByRole('button', { name: 'Ångra' }).isVisible(), 'Ångra finns kvar efter tolv sekunder');
  await p.getByRole('button', { name: 'Ångra' }).click(); await p.waitForTimeout(300);
  await p.waitForTimeout(19000);
  ok(!anrop.some((a) => a.startsWith('POST /rest/v1/attester')), 'ångrad attest sparas aldrig');

  // Ta ut
  await p.getByRole('button', { name: 'Meny', exact: true }).click(); await p.waitForTimeout(700);
  await p.getByRole('button', { name: /^Föreningen(?!s)/ }).click(); await p.waitForTimeout(1000);
  ok(await p.getByRole('heading', { name: 'Ta ut föreningens uppgifter' }).isVisible(), 'Föreningen har Ta ut föreningens uppgifter');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Ladda ner attestlistan' }).click()]);
  ok(/^brf-testlinden-\d{4}-\d\d-\d\d-attestlista\.csv$/.test(dl.suggestedFilename()), 'filnamnet: ' + dl.suggestedFilename());
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  ok(csv.charCodeAt(0) === 0xfeff, 'filen börjar med BOM så att å, ä och ö visas rätt i Excel');
  const rader = csv.replace(/^﻿/, '').trim().split('\r\n');
  ok(rader.length === 3, 'rubrik och två fakturor');
  ok(rader[0].startsWith('"Leverantör";"Fakturanummer";"Belopp"'), 'rubrikraden');
  ok(rader[1].includes('"Testlumen El AB";"T-1004";"46250"') && rader[1].includes('"Anna Testsson";"2026-12-03 11:15"'), 'attesten med namn och tid i svensk tid');
  ok(rader[2].includes('"9400,5"') && rader[2].includes('"Spärrad, nytt bankgiro"') && rader[2].includes('"Nytt bankgiro ""5512-0937"""'), 'decimalkomma, status och citattecken');
  ok(await p.getByText(/Attestlistan med 2 fakturor är nedladdad/).isVisible(), 'beskedet säger vad som hände');
  await p.waitForTimeout(500);
  const [dl2] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Ladda ner allt om föreningen' }).click()]);
  const zipfil = S + 'export-ut.zip'; fs.copyFileSync(await dl2.path(), zipfil);
  ok(/^brf-testlinden-\d{4}-\d\d-\d\d\.zip$/.test(dl2.suggestedFilename()), 'allt kommer som en zip-fil: ' + dl2.suggestedFilename());
  let test = ''; try { test = execFileSync('unzip', ['-t', zipfil]).toString(); } catch (e) { test = String(e.stdout || e); }
  ok(/No errors detected/.test(test), 'zip-filen är hel');
  const lista = execFileSync('unzip', ['-Z1', zipfil]).toString().split('\n').filter(Boolean);
  ok(['LÄS MIG.txt', 'attestlista.csv', 'styrsam-uppgifter.json'].every((n) => lista.includes(n)) && lista.some((n) => /^Dokument\/Stadgar\/2024-05-20 Stadgar 2024\.pdf$/.test(n)), 'zip-filen har läs mig, attestlista, uppgifter och stadgarna: ' + lista.join(' | '));
  ok(execFileSync('unzip', ['-p', zipfil, lista.find((n) => n.startsWith('Dokument/'))]).toString() === '%PDF-1.4 stadgar', 'stadgarna ligger med som de är');
  const lasmig = execFileSync('unzip', ['-p', zipfil, 'LÄS MIG.txt']).toString();
  ok(/Fakturor\/2026-12-01 Testlumen El AB T-1004\.pdf/.test(lasmig) && !lista.some((n) => n.startsWith('Fakturor/')), 'en fil som inte gick att hämta står i läs mig: ' + lasmig.slice(-300));
  ok(await p.getByText(/en fil gick inte att hämta/).isVisible(), 'beskedet säger att en fil saknas');
  const allt = JSON.parse(execFileSync('unzip', ['-p', zipfil, 'styrsam-uppgifter.json']).toString());
  ok(allt.lan?.[0]?.namn === 'Taklånet' && allt.handelseuppgifter?.[0]?.rubrik === 'Huvudkranen', 'lånen och Om något händer följer med i uttaget');
  ok(allt.budgetar?.[0]?.ar === 2027 && allt.arbeten?.[0]?.rubrik === 'Byta lås' && allt.offerter?.[0]?.anbudsgivare === 'Testlås AB', 'budgeten och offerterna följer med i uttaget');
  ok(allt.protokoll?.[0]?.text === 'Protokoll nummer 4' && allt.inspelningar?.length === 1 && allt.bestallning?.[0]?.bestalld === '2026-01-01', 'protokollen med justeringen, vilka möten som spelades in och beställningen följer med i uttaget');
  ok(allt.ansokningar?.[0]?.lagenhet === '1203', 'ansökningarna följer med i uttaget');
  ok(allt.platser?.[0]?.beteckning === '7' && allt.platsinnehav?.[0]?.lagenhet === '1203' && allt.platsko?.[0]?.namn === 'Olle Grip' && allt.platsregler?.[0]?.regler === 'En plats per lägenhet.', 'platserna, vem som har dem, kön och reglerna följer med i uttaget');
  ok(['roller', 'fakturor', 'attester', 'leverantorer', 'logg', 'arenden', 'attestordning', 'dokument', 'avtal', 'beslut', 'lan', 'handelseuppgifter', 'budgetar', 'offertforfragningar', 'offerter', 'ansokningar', 'platser', 'platsinnehav', 'platsko', 'platsregler'].every((t) => anrop.some((a) => a.startsWith('GET /rest/v1/' + t + '?') && a.includes('forening_id=eq.f1'))), 'varje fråga gäller bara föreningen');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390), 'sidan får plats på mobilen');
  ok(fel.length === 0, 'inga fel i konsolen ' + fel.join(' | '));
  await b.close();
})();
