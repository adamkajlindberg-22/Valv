// Den som har uppdrag i flera föreningar: en visas i taget, namnet överst leder till valet under Meny,
// och efter ett byte hämtas allt för den andra föreningen med rollen personen har där.
const UT = require('./ut.cjs');
const axeFynd = require('./axe.cjs');
const { chromium } = require('playwright');
const B = 'http://localhost:4180/';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const jwt = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'u1', exp, role: 'authenticated', aud: 'authenticated' }) + '.x';
const user = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'karin@exempel.se', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };

(async () => {
  const b = await chromium.launch(); const fel = []; let anrop = []; let antalFel = 0;
  const ok = (v, t) => { if (!v) antalFel++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
  const faktura = (id, lev, forening) => ({ id, leverantor_id: 'l' + id, fakturanummer: 'T-' + id, belopp: 8200, bankgiro: '111-2222', forfaller: '2027-01-20', status: 'att_attestera', sparr_skal: null,
    bankgiro_bekraftat_av: null, forening_id: forening, leverantorer: { namn: lev }, attester: [] });
  const fakturor = [faktura('1', 'Testgrens Fastighetsservice', 'f1'), faktura('2', 'Testlumen El AB', 'f2')];
  const arende = (id, forening) => ({ id, forening_id: forening, rubrik: 'Fråga från lägenhet 110' + id, kategori: 'fraga', meddelande: 'Får man sätta upp en markis?', avsandare_namn: 'Prov Andersson',
    avsandare_kontakt: null, skapad: new Date(Date.now() - 864e5).toISOString(), status: 'nytt', svar: null, svar_via: null, besvarad: null, besvarad_av: null,
    vantar_pa_svar: true, har_lank: false, avisera_epost: null });
  const arenden = [arende('1', 'f1'), arende('2', 'f1')];
  let rakneFel = false;
  let roller = [
    { roll: 'revisor', mandat_fran: '2026-01-01', mandat_till: null, foreningar: { id: 'f1', namn: 'Brf Testlinden' } },
    { roll: 'ledamot', mandat_fran: '2026-01-01', mandat_till: null, foreningar: { id: 'f2', namn: 'Brf Testeken' } },
  ];
  const svara = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });
  const hanterare = async (route) => {
    const req = route.request(); const u = new URL(req.url()); const m = req.method();
    anrop.push(m + ' ' + u.pathname + u.search);
    const objekt = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
    const en = (r) => svara(route, 200, objekt ? r : [r]);
    if (u.pathname === '/auth/v1/otp') return svara(route, 200, {});
    if (u.pathname === '/auth/v1/verify') return svara(route, 200, { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r1', user });
    if (u.pathname === '/auth/v1/user') return svara(route, 200, user);
    if (u.pathname.startsWith('/auth/v1/')) return svara(route, 204);
    if (u.pathname === '/rest/v1/personer' && u.search.includes('auth_user_id')) return en({ id: 'p1', namn: 'Karin Flerförening' });
    if (u.pathname === '/rest/v1/roller' && u.search.includes('foreningar')) return svara(route, 200, roller);
    if (u.pathname === '/rest/v1/rpc/abonnemang_lage') return svara(route, 200, 'aktiv');
    if (u.pathname === '/rest/v1/abonnemang') return en({ prov_till: '2026-01-01', hushall: 30, betald_till: '2099-01-01', bestalld: '2026-01-01' });
    if (u.pathname === '/rest/v1/attestordning') return en({ grans: 25000 });
    if (rakneFel && u.search.startsWith('?select=id&')) return svara(route, 500, { message: 'fel' });
    // Appen frågar bara efter antalet ärenden som väntar, med HEAD. Svaret är antalet i Content-Range, som hos PostgREST.
    if (u.pathname === '/rest/v1/arenden' && m === 'HEAD') {
      const n = arenden.filter((x) => u.search.includes('forening_id=eq.' + x.forening_id) && x.vantar_pa_svar).length;
      return route.fulfill({ status: 200, headers: { 'content-range': n ? `0-${n - 1}/${n}` : '*/0', 'access-control-expose-headers': 'Content-Range' }, body: '' });
    }
    if (u.pathname === '/rest/v1/arenden' && m === 'GET') return svara(route, 200, arenden.filter((x) => u.search.includes('forening_id=eq.' + x.forening_id)));
    if (u.pathname === '/rest/v1/fakturor') return svara(route, 200, fakturor.filter((f) => u.search.includes('forening_id=eq.' + f.forening_id)));
    if (u.pathname.startsWith('/rest/v1/rpc/')) return svara(route, 200, null);
    if (m !== 'GET') return svara(route, 204);
    return objekt ? svara(route, 406, { code: 'PGRST116', message: 'inga rader', details: 'The result contains 0 rows', hint: null }) : svara(route, 200, []);
  };

  // Tillgängligheten prövas i dagsläge och kvällsläge. Läget sätts som appen själv sätter det.
  const axeBada = async (p) => {
    const fynd = await axeFynd(p);
    await p.evaluate(() => { document.documentElement.dataset.theme = 'kvall'; }); await p.waitForTimeout(350);
    fynd.push(...(await axeFynd(p)).map((r) => 'kvällsläge, ' + r));
    await p.evaluate(() => { document.documentElement.dataset.theme = ''; }); await p.waitForTimeout(350);
    return fynd;
  };
  const oppna = async (bredd) => {
    const c = await b.newContext({ viewport: { width: bredd, height: 844 } }); const p = await c.newPage();
    p.on('pageerror', (e) => fel.push(e.message));
    p.on('console', (m) => m.type() === 'error' && !m.text().includes('Failed to load resource') && fel.push(m.text()));
    await p.route('https://valv.test/**', hanterare);
    await p.goto(B); await p.waitForTimeout(800);
    const sb = p.locator('[data-test=valkommen]'); await sb.or(p.getByLabel('E-postadress')).first().waitFor().catch(() => {}); if (await sb.isVisible().catch(() => false)) await p.getByRole('button', { name: 'Logga in', exact: true }).click();
    await p.getByLabel('E-postadress').fill('karin@exempel.se');
    await p.getByRole('button', { name: 'Skicka kod' }).click(); await p.waitForTimeout(500);
    await p.getByLabel('Koden från mejlet').fill('123 456');
    await p.getByRole('button', { name: 'Logga in' }).click(); await p.waitForTimeout(1500);
    return { c, p };
  };
  const tillFakturor = async (p, bredd) => { await p.getByRole('navigation', { name: 'Huvudmeny' })[bredd < 700 ? 'last' : 'first']().getByRole('button', { name: 'Fakturor' }).click(); await p.waitForTimeout(900); };
  const bred = async (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  for (const bredd of [390, 1280]) {
    const t = (s) => `${bredd}: ${s}`;
    roller = [roller.find((r) => r.roll === 'revisor'), roller.find((r) => r.roll === 'ledamot')];
    const { c, p } = await oppna(bredd);
    const knapp = p.locator('[data-test=byt-forening]');
    ok(await p.getByRole('heading', { name: 'Hej Karin' }).isVisible(), t('inloggad på Idag'));
    ok(await knapp.isVisible() && (await knapp.innerText()).includes('Brf Testeken'), t('namnet överst är en knapp och visar föreningen där rollen väger tyngst (ledamot före revisor)'));
    ok((await knapp.textContent()).includes('Byt förening'), t('knappen säger för skärmläsare att den byter förening'));
    const mått = await knapp.boundingBox();
    ok(mått.height >= 44, t(`knappen är minst 44 punkter hög (${Math.round(mått.height)})`));
    const andra = p.locator('[data-test=andra-foreningar]');
    ok(await andra.getByText('Du har också uppdrag i Brf Testlinden. Där finns en faktura som inte är attesterad och 2 ärenden utan svar.').isVisible(), t('Idag säger vad som väntar i den andra föreningen'));
    ok((await andra.getByRole('button', { name: 'Byt till Brf Testlinden' }).boundingBox()).height >= 44, t('länken Byt till på Idag är minst 44 punkter hög'));
    ok(await bred(p) <= 0, t('inget sticker ut i sidled på Idag'));
    await andra.scrollIntoViewIfNeeded(); await p.screenshot({ path: UT + `/foreningar-idag-${bredd}.png` });
    let fynd = await axeBada(p);
    ok(fynd.length === 0, t('Idag med raden om den andra föreningen har inga fynd i axe') + (fynd.length ? ': ' + fynd.join(' ; ') : ''));
    await tillFakturor(p, bredd);
    ok(await p.getByText('Testlumen El AB').first().isVisible() && await p.getByText('Testgrens Fastighetsservice').count() === 0, t('Fakturor visar bara den visade föreningens fakturor'));
    ok(await p.getByRole('button', { name: 'Attestera' }).count() === 1, t('som ledamot går fakturan att attestera'));

    await knapp.click(); await p.waitForTimeout(500);
    const avsnitt = p.locator('[data-test=dina-foreningar]');
    ok(await p.getByRole('heading', { name: 'Meny', exact: true }).isVisible() && await avsnitt.isVisible(), t('knappen leder till Meny, där Dina föreningar står överst'));
    const rader = avsnitt.locator('li');
    ok(await rader.count() === 2, t('båda föreningarna står i listan'));
    const eken = rader.filter({ hasText: 'Brf Testeken' }); const linden = rader.filter({ hasText: 'Brf Testlinden' });
    ok(await eken.getByText('Du är ledamot här.').isVisible() && await eken.getByText('Visas nu').isVisible() && await eken.getByRole('button').count() === 0, t('den visade föreningen är märkt Visas nu, med rollen där'));
    ok(await linden.getByText('Du är revisor här.').isVisible(), t('den andra föreningen visar rollen där'));
    const byt = linden.getByRole('button', { name: 'Byt till Brf Testlinden' });
    ok((await byt.boundingBox()).height >= 48, t('knappen Byt till är minst 48 punkter hög'));
    ok(await bred(p) <= 0, t('inget sticker ut i sidled i Meny'));
    await p.screenshot({ path: UT + `/foreningar-${bredd}.png` });
    fynd = await axeBada(p);
    ok(fynd.length === 0, t('Meny med Dina föreningar har inga fynd i axe') + (fynd.length ? ': ' + fynd.join(' ; ') : ''));

    anrop = [];
    await byt.click(); await p.waitForTimeout(1500);
    ok(await p.getByText('Nu visas Brf Testlinden.').isVisible(), t('ett meddelande säger vilken förening som visas'));
    ok(await p.getByRole('heading', { name: 'Hej Karin' }).isVisible() && (await knapp.innerText()).includes('Brf Testlinden'), t('efter bytet visas Idag, och namnet överst är den nya föreningen'));
    ok(await p.evaluate(() => localStorage.getItem('valv-forening')) === 'f1', t('valet sparas på enheten'));
    const medForening = anrop.filter((a) => a.includes('forening_id=eq.'));
    const forra = medForening.filter((a) => !a.includes('forening_id=eq.f1'));
    ok(medForening.length > 2 && forra.length === 2 && forra.every((a) => /^(GET|HEAD) \/rest\/v1\/(fakturor|arenden)\?select=id&/.test(a)),
      t(`allt som hämtas efter bytet gäller den nya föreningen, utom räkningen av vad som väntar i den förra (${medForening.length} anrop, ${forra.length} i den förra)`));
    ok(await andra.getByText('Du har också uppdrag i Brf Testeken. Där finns en faktura som inte är attesterad.').isVisible(), t('Idag säger nu vad som väntar i den förra föreningen'));
    ok(anrop.some((a) => a.startsWith('GET /rest/v1/abonnemang') && a.includes('f1')), t('abonnemanget läses om för den nya föreningen'));
    await tillFakturor(p, bredd);
    ok(await p.getByText('Testgrens Fastighetsservice').first().isVisible() && await p.getByText('Testlumen El AB').count() === 0, t('Fakturor visar den nya föreningens fakturor och inget från den förra'));
    ok(await p.getByRole('button', { name: 'Attestera' }).count() === 0, t('som revisor finns ingen knapp för att attestera'));
    await p.getByRole('navigation', { name: 'Huvudmeny' })[bredd < 700 ? 'last' : 'first']().getByRole('button', { name: 'Meny' }).click(); await p.waitForTimeout(500);
    ok(await p.getByText('Det du som revisor brukar behöva.').isVisible(), t('menyn följer rollen i den nya föreningen'));
    ok(await linden.getByText('Visas nu').isVisible() && await eken.getByRole('button', { name: 'Byt till Brf Testeken' }).isVisible(), t('listan visar nu den andra föreningen som val'));

    await p.reload(); await p.waitForTimeout(1500);
    ok((await knapp.innerText()).includes('Brf Testlinden'), t('efter omladdning visas samma förening'));

    await p.evaluate(() => { location.hash = 'idag'; }); await p.waitForTimeout(900);
    await andra.getByRole('button', { name: 'Byt till Brf Testeken' }).click(); await p.waitForTimeout(1200);
    ok((await knapp.innerText()).includes('Brf Testeken') && await p.getByText('Nu visas Brf Testeken.').isVisible(), t('bytet går också att göra direkt från Idag'));
    rakneFel = true; await p.reload(); await p.waitForTimeout(1500);
    ok(await andra.getByText('Du har också uppdrag i Brf Testlinden.').isVisible() && await andra.getByText(/Där finns/).count() === 0 && await andra.getByRole('button', { name: 'Byt till Brf Testlinden' }).isVisible(),
      t('går det inte att räkna står bara namnet och länken, utan siffror'));
    rakneFel = false;

    await p.evaluate(() => localStorage.setItem('valv-forening', 'f9')); await p.reload(); await p.waitForTimeout(1500);
    ok((await knapp.innerText()).includes('Brf Testeken'), t('finns den sparade föreningen inte kvar bland uppdragen visas den första'));

    roller = [roller.find((r) => r.roll === 'revisor')];
    await p.reload(); await p.waitForTimeout(1500);
    ok(await knapp.count() === 0 && await andra.count() === 0, t('med ett enda uppdrag finns ingen knapp för att byta och ingen rad om andra föreningar på Idag'));
    await p.evaluate(() => { location.hash = 'meny'; }); await p.waitForTimeout(500);
    ok(await p.locator('[data-test=dina-foreningar]').count() === 0 && await p.getByRole('heading', { name: 'Meny', exact: true }).isVisible(), t('och Meny har inget avsnitt om föreningar'));
    await c.close();
    roller.push({ roll: 'ledamot', mandat_fran: '2026-01-01', mandat_till: null, foreningar: { id: 'f2', namn: 'Brf Testeken' } });
  }
  ok(fel.length === 0, 'inga fel i konsolen' + (fel.length ? ': ' + fel.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(antalFel ? `\n${antalFel} FEL` : '\nAlla kontroller gick igenom');
  process.exit(antalFel ? 1 : 0);
})();
