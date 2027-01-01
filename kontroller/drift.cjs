// Styrsams drift, i det riktiga läget med Supabase simulerat: bara administratören ser sidan, kontrollerna visar vad
// som saknas, en registrering godkänns och en avslås i appen, felen och synpunkterna syns, och felrapporterna
// lämnar webbläsaren utan e-post, siffror och nycklar.
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const B = 'http://localhost:4180/';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const jwt = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'u1', exp, role: 'authenticated', aud: 'authenticated' }) + '.x';
const user = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'karin@exempel.se', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const session = { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r1', user };
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const vanta = (p, ms = 900) => p.waitForTimeout(ms);
const dagar = (d) => new Date(Date.now() - d * 864e5).toISOString();
const dag = (d) => new Date(Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) + 'T12:00:00Z') + d * 864e5).toISOString().slice(0, 10);

(async () => {
  const b = await chromium.launch();
  const oppna = async (admin, sida, over = {}) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'sv-SE', timezoneId: 'Europe/Stockholm' });
    await ctx.addInitScript((s) => { localStorage.setItem('sb-valv-auth-token', s); localStorage.setItem('styrsam-valkommen', '1') }, JSON.stringify(session));
    const p = await ctx.newPage();
    const fel = [], anrop = [];
    const ab = { orgnr: '769600-0001', typ: 'brf', prov_till: dag(-10), hushall: 42, pris_per_ar: 4000, leverans: 'pdf', mottagare: 'faktura@exempel.se', fakturaadress: 'Lindvägen 4', bestalld: dagar(2), bestalld_av_namn: 'Ada Ordförande', villkor_version: '2027-01' };
    const abonnemang = [
      { ...ab, forening_id: 'f1', namn: 'Brf Testlinden', lage: 'bestalld', gor: 'fakturera' },
      { ...ab, forening_id: 'f2', namn: 'Brf Björken', lage: 'obetald', gor: 'paminn', faktura_nummer: '1000', faktura_belopp: 5000, faktura_forfaller: dag(-12) },
      { ...ab, forening_id: 'f3', namn: 'Brf Eken', lage: 'prov', gor: null, bestalld: null, prov_till: dag(20), hushall: null, pris_per_ar: null, mottagare: null },
      { ...ab, forening_id: 'f4', namn: 'Brf Alen', lage: 'slut', gor: 'radera', uppsagd: dagar(400), slutar: dag(-370), raderas: dag(-1), radering_besked: dagar(35), kontakt: 'Alva Alm, alva@exempel.se, 070-174 06 11' },
      { ...ab, forening_id: 'f5', namn: 'Brf Granen', lage: 'slut', gor: 'besked', bestalld: null, prov_till: dag(-300), raderas: dag(30), radering_begard: dagar(1), radering_begard_av_namn: 'Gun Gran', kontakt: 'Gun Gran, gun@exempel.se' },
    ];
    const raderade = [], filer = { 'dokument/f4': ['a.pdf', 'b.pdf'], 'inspelningar/f4': [] };
    p.on('pageerror', (e) => fel.push(e.message));
    const svara = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });
    await p.route('https://valv.test/**', async (route) => {
      const req = route.request(); const u = new URL(req.url()); const m = req.method();
      const kropp = req.postData() || '';
      anrop.push(m + ' ' + u.pathname + ' ' + kropp);
      const objekt = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
      if (u.pathname === '/auth/v1/user') return svara(route, 200, user);
      if (u.pathname === '/auth/v1/settings') return svara(route, 200, { disable_signup: false });
      if (u.pathname === '/functions/v1/motesutskrift') return svara(route, 200, { pa: false });
      if (u.pathname === '/rest/v1/personer' && u.search.includes('auth_user_id')) { const r = { id: 'p1', namn: 'Karin Kassör' }; return svara(route, 200, objekt ? r : [r]); }
      if (u.pathname === '/rest/v1/roller') return svara(route, 200, [{ roll: 'kassor', mandat_fran: '2026-01-01', mandat_till: null, foreningar: { id: 'f1', namn: 'Brf Testlinden' } }]);
      if (u.pathname === '/rest/v1/rpc/abonnemang_lage') return svara(route, 200, 'aktiv');
      if (u.pathname === '/rest/v1/abonnemang') { const r = { prov_till: '2026-01-01', hushall: 30, betald_till: '2099-01-01', bestalld: '2026-01-01' }; return svara(route, 200, objekt ? r : [r]); }
      if (u.pathname === '/rest/v1/rpc/ar_styrsam_admin') return svara(route, 200, admin);
      if (!admin && u.pathname.startsWith('/rest/v1/rpc/admin_')) return svara(route, 403, { code: '42501', message: 'Bara den som driver Styrsam kan se det här' });
      if (u.pathname === '/rest/v1/rpc/admin_driftlage') return svara(route, 200, {
        brevo_nyckel: false, avsandare: 'hej@styrsam.se', app_adress: B, andra_inloggade: 0, konton: 3, foreningar: 2,
        kopia_lyckad: null, kopia_misslyckad: dagar(0.4), kopia_fel: 'Kopian misslyckades.',
        jobb: [{ namn: 'styrsam-veckobrev', schema: '0 6 * * 1', senast: dagar(2), lyckades: true, fel_7d: 0 }], mejl_fel: 0,
        fel_7d: 4, registreringar: 2, registrering_aldst: dagar(3), synpunkter_30d: 1, ...over,
      });
      if (u.pathname === '/rest/v1/rpc/admin_registreringar') return svara(route, 200, [
        { id: 'r1', skapad: dagar(3.1), forening: 'Brf Lönnen', orgnr: '769600-0099', hushall: 42, namn: 'Ada Ordförande', roll: 'ordforande', epost: 'ada@exempel.se', telefon: '070-000 00 00', meddelande: 'Vi har styrelsemöte i januari.', hanterad: null, avslagen: false, forening_id: null },
        { id: 'r2', skapad: dagar(0), forening: 'Brf Aspen', orgnr: '769600-0098', hushall: null, namn: 'Bo Kassör', roll: 'kassor', epost: 'bo@exempel.se', telefon: null, meddelande: null, hanterad: null, avslagen: false, forening_id: null },
        { id: 'r3', skapad: dagar(20), forening: 'Brf Eken', orgnr: '769600-0097', hushall: 12, namn: 'Cia', roll: 'ordforande', epost: 'cia@exempel.se', telefon: null, meddelande: null, hanterad: dagar(18), avslagen: false, forening_id: 'f9', tackat_ja: true, lank_till: null },
        { id: 'r4', skapad: dagar(25), forening: 'Brf Rönnen', orgnr: '769600-0096', hushall: 20, namn: 'Dag', roll: 'ordforande', epost: 'fel@exempel.se', telefon: null, meddelande: null, hanterad: dagar(20), avslagen: false, forening_id: 'f10', tackat_ja: false, lank_till: dagar(6) },
      ]);
      if (u.pathname === '/rest/v1/rpc/admin_felrapporter') return svara(route, 200, [
        { text: 'TypeError: Kan inte läsa egenskapen namn', plats: 'at Idag (https://exempel.se/app/assets/index-ab12.js:12:345)', sida: 'idag', version: 'abc1234', slag: 'fel', antal: 4, inloggade: 3, forst: dagar(2), senast: dagar(0.1) },
      ]);
      if (u.pathname === '/rest/v1/rpc/admin_synpunkter') return svara(route, 200, [
        { id: 's1', skapad: dagar(1), forening: 'Brf Testlinden', roll: 'kassor', sida: 'fakturor', text: 'Det vore bra att kunna sortera på förfallodag.', vill_ha_svar: true, epost: 'karin@exempel.se' },
      ]);
      if (u.pathname === '/rest/v1/rpc/admin_abonnemang') return svara(route, 200, abonnemang);
      if (u.pathname === '/rest/v1/rpc/admin_fakturerad') { Object.assign(abonnemang[0], { lage: 'fakturerad', gor: null, faktura_nummer: '1001', faktura_belopp: 5000, faktura_forfaller: dag(30) }); return svara(route, 200, 5000); }
      if (u.pathname === '/rest/v1/rpc/admin_betald') { Object.assign(abonnemang[1], { lage: 'aktiv', gor: null, betald_till: dag(365) }); return svara(route, 200, dag(365)); }
      if (u.pathname === '/rest/v1/rpc/admin_besked_lamnat') { Object.assign(abonnemang[4], { gor: null, radering_besked: dagar(0) }); return svara(route, 200, dag(30)); }
      if (u.pathname === '/rest/v1/rpc/admin_radera_forening') { abonnemang.splice(3, 1); raderade.push({ id: 'f4', raderad: dagar(0), begard: false, konton: 3, filer_borta: null }); return svara(route, 204); }
      if (u.pathname === '/rest/v1/rpc/admin_raderade') return svara(route, 200, raderade);
      if (u.pathname === '/rest/v1/rpc/admin_filer_borta') { raderade[0].filer_borta = dagar(0); return svara(route, 204); }
      // Lagringen: en mapp i mappen, och första försöket att ta bort misslyckas.
      const lista = u.pathname.match(/^\/storage\/v1\/object\/list\/(\w+)$/);
      if (lista) { const pre = JSON.parse(kropp).prefix, alla = filer[`${lista[1]}/f4`]; return svara(route, 200, pre === 'f4' ? (alla.length ? [{ name: 'mapp', id: null }] : []) : alla.map((n) => ({ name: n, id: 'x' + n }))); }
      if (m === 'DELETE' && u.pathname === '/storage/v1/object/dokument') { if (over.lagring !== 'ok') { over.lagring = 'ok'; return svara(route, 500, { message: 'fel' }); } filer['dokument/f4'] = []; return svara(route, 200, []); }
      if (u.pathname === '/rest/v1/rpc/admin_ny_forsta_lank') return svara(route, 200, [{ forening_id: 'f10', inbjudan: 'm'.repeat(64), epost: 'ratt@exempel.se', mejl: 'Hej Dag,\n\n' + B + '?inbjudan=' + 'm'.repeat(64) }]);
      if (u.pathname === '/rest/v1/rpc/admin_godkann_anmalan') return svara(route, 200, [{ forening_id: 'f8', inbjudan: 'n'.repeat(64), epost: 'ada@exempel.se', mejl: 'Hej Ada,\n\nTack för registreringen. Brf Lönnen är nu upplagd i Styrsam.\n\n' + B + '?inbjudan=' + 'n'.repeat(64) + '\n\nHälsningar\nStyrsam' }]);
      if (u.pathname === '/rest/v1/rpc/admin_avsla_anmalan') return svara(route, 204);
      if (u.pathname === '/rest/v1/rpc/rapportera_fel') return svara(route, 204);
      if (u.pathname.startsWith('/rest/v1/rpc/')) return svara(route, 200, null);
      return svara(route, 200, []);
    });
    await p.goto(B + '#' + sida); await vanta(p, 1800);
    return { ctx, p, fel, anrop };
  };

  // Den som inte är administratör ser ingenting av driften.
  {
    const { ctx, p, fel } = await oppna(false, 'meny');
    ok(await p.getByRole('heading', { name: 'Meny', exact: true }).isVisible(), 'en kassör kommer in i appen');
    ok(await p.locator('[data-test=meny-drift]').count() === 0, 'en kassör ser inte Styrsams drift i menyn');
    await p.goto(B + '#drift'); await vanta(p, 1200);
    ok(await p.locator('[data-test=drift]').count() === 0, 'en kassör kommer inte till driftsidan genom adressen');
    ok(fel.length === 0, 'inga fel i sidan för en kassör' + (fel.length ? ': ' + fel.join(' | ') : ''));
    await ctx.close();
  }

  // Administratören.
  {
    const { ctx, p, fel, anrop } = await oppna(true, 'idag');
    ok(/2 föreningar har registrerat sig och väntar på svar/.test(await p.locator('[data-test=drift-idag]').innerText().catch(() => '')), 'Idag säger att två föreningar väntar på svar');
    ok(/En förening ska få sin faktura/.test(await p.locator('[data-test=drift-idag]').innerText().catch(() => '')), 'och att en förening ska få sin faktura');
    await p.goto(B + '#meny'); await vanta(p, 1200);
    ok(await p.locator('[data-test=meny-drift]').getByText('Styrsams drift').isVisible(), 'Meny har Styrsams drift för administratören');
    await p.locator('[data-test=meny-drift] button').click(); await vanta(p, 1500);
    ok(await p.getByRole('heading', { name: 'Styrsams drift' }).isVisible(), 'driftsidan öppnas');
    const status = async (id) => p.locator(`[data-test=drift-${id}]`).getAttribute('data-status').catch(() => null);
    ok(await status('epost') === 'saknas' && /Ingen utöver dig har loggat in/.test(await p.locator('[data-test=drift-epost]').innerText()), 'e-posten till andra visas som saknad, med vad som ska göras');
    ok(await status('brevo') === 'saknas' && /brevo_api_key/.test(await p.locator('[data-test=drift-brevo]').innerText()), 'Brevo-nyckeln visas som saknad, med namnet den ska ha');
    ok(await status('kopia') === 'saknas' && /Ingen kopia har lyckats än/.test(await p.locator('[data-test=drift-kopia]').innerText()), 'säkerhetskopian visas som saknad');
    ok(await status('konton') === 'saknas' && /Allow new users to sign up/.test(await p.locator('[data-test=drift-konton]').innerText()), 'öppna konton visas, med var de stängs');
    ok(await status('utskrift') === 'saknas', 'utskriften av möten visas som avslagen');
    ok(await status('jobb') === 'klar', 'jobben som gått igenom visas som klara');
    ok(['klar', 'saknas'].includes(await status('kontakt')), 'kontaktuppgifterna har ett läge');
    ok(/^\d av \d är på plats$/.test(await p.locator('[data-test=drift-summa]').innerText()), 'sidan räknar hur mycket som är på plats');
    await p.screenshot({ path: `${process.env.KONTROLL_UT || '.'}/drift-mobil.png`, fullPage: true });

    // Registreringarna.
    const kort = p.locator('[data-test=drift-registrering]');
    ok(await kort.count() === 2, 'två nya registreringar visas');
    ok(/3 dagar sedan/.test(await kort.first().innerText()) && /769600-0099/.test(await kort.first().innerText()), 'den äldsta är märkt med hur länge den väntat och har organisationsnumret');
    ok(await p.getByText('Hanterade de senaste 30 dagarna (1)').isVisible(), 'den hanterade ligger under en egen rubrik');
    // Ingen har tackat ja, och länken har gått ut. En ny skapas till en rättad adress.
    const utan = p.locator('[data-test=drift-utan-ja]');
    ok(/Brf Rönnen/.test(await utan.innerText()) && /Länken har gått ut/.test(await utan.innerText()), 'en upplagd förening där ingen har tackat ja syns, med att länken har gått ut');
    await utan.getByRole('button', { name: /^Ny länk/ }).click(); await utan.locator('input').fill('ratt@exempel.se'); await utan.getByRole('button', { name: 'Skapa ny länk' }).click(); await vanta(p, 700);
    ok(anrop.some((a) => a.startsWith('POST /rest/v1/rpc/admin_ny_forsta_lank') && a.includes('"p_anmalan":"r4"') && a.includes('"p_epost":"ratt@exempel.se"')), 'en ny länk skapas till den rättade adressen');
    ok((await utan.getByRole('link', { name: 'Öppna i e-postprogrammet' }).getAttribute('href')).startsWith('mailto:ratt@exempel.se?'), 'mejlet går till den nya adressen');
    // Kassören som inte kryssat i firmatecknare stoppas innan något skickas.
    await kort.nth(1).getByRole('button', { name: 'Godkänn och lägg upp föreningen' }).click(); await vanta(p, 400);
    ok(/måste vara firmatecknare/.test(await kort.nth(1).innerText()) && !anrop.some((a) => a.includes('admin_godkann_anmalan')), 'en kassör utan firmateckning stoppas med en förklaring, utan att något skickas');
    // Avslå den andra.
    await kort.nth(1).getByRole('button', { name: 'Avslå' }).click(); await vanta(p, 300);
    ok(/inget mejl skickas/i.test(await kort.nth(1).innerText()), 'avslaget frågar först, och säger att inget mejl skickas');
    await kort.nth(1).getByRole('button', { name: 'Ja, avslå' }).click(); await vanta(p, 1200);
    ok(anrop.some((a) => a.startsWith('POST /rest/v1/rpc/admin_avsla_anmalan') && a.includes('"p_anmalan":"r2"')), 'avslaget sparas för rätt registrering');
    // Godkänn ordföranden.
    await p.locator('[data-test=drift-registrering]').first().getByRole('button', { name: 'Godkänn och lägg upp föreningen' }).click(); await vanta(p, 1200);
    const g = anrop.find((a) => a.startsWith('POST /rest/v1/rpc/admin_godkann_anmalan')) || '';
    ok(/"p_anmalan":"r1"/.test(g) && /"p_roll":"ordforande"/.test(g) && /"p_prov_dagar":90/.test(g) && /"p_typ":"brf"/.test(g), 'godkännandet skickar registreringen, rollen, typen och 90 dagars provperiod');
    const klar = p.locator('[data-test=drift-godkand]');
    ok(await klar.isVisible() && /Brf Lönnen är upplagd/.test(await klar.innerText()), 'appen säger att föreningen är upplagd');
    const mailto = await klar.getByRole('link', { name: 'Öppna i e-postprogrammet' }).getAttribute('href');
    ok(mailto.startsWith('mailto:ada@exempel.se?') && decodeURIComponent(mailto).includes('?inbjudan=' + 'n'.repeat(64)), 'mejlet går att öppna i e-postprogrammet, till rätt adress och med länken');
    ok(/inbjudan=n{64}/.test(await klar.locator('textarea').inputValue()), 'mejlet står också i en ruta att kopiera');

    // Abonnemangen: fakturan som ska skickas, betalningen som är sen och den som provar.
    const ab = p.locator('[data-test=drift-abonnemang]'), rad = (namn) => ab.locator('[data-test=drift-forening]').filter({ hasText: namn });
    ok(/4 föreningar väntar på att du gör något/.test(await ab.innerText()) && /Skicka 5\s000\skr med moms/.test(await rad('Brf Testlinden').innerText()) && /faktura@exempel\.se/.test(await rad('Brf Testlinden').innerText()), 'beställningen visar vad fakturan ska vara på och vart den ska');
    ok(/12 dagar sedan/.test(await rad('Brf Björken').innerText()) && /Skicka en påminnelse/.test(await rad('Brf Björken').innerText()), 'en sen betalning säger hur sen den är och vad som ska göras');
    ok(/Provar till/.test(await rad('Brf Eken').innerText()) && !await rad('Brf Eken').getByRole('button', { name: 'Fakturan är skickad' }).count(), 'den som provar ska inte faktureras');
    await rad('Brf Testlinden').getByRole('button', { name: 'Fakturan är skickad' }).click(); await vanta(p, 300);
    await rad('Brf Testlinden').getByRole('button', { name: 'Fakturan är skickad' }).click(); await vanta(p, 300);
    ok(/Skriv fakturans nummer/.test(await rad('Brf Testlinden').innerText()), 'fakturan behöver ett nummer');
    await rad('Brf Testlinden').getByLabel('Fakturans nummer').fill('1001'); await rad('Brf Testlinden').getByRole('button', { name: 'Fakturan är skickad' }).click(); await vanta(p, 900);
    ok(anrop.some((a) => a.startsWith('POST /rest/v1/rpc/admin_fakturerad') && a.includes('"p_nummer":"1001"') && a.includes('"p_hushall":42')) && /Faktura 1001 på 5\s000\skr förfaller/.test(await rad('Brf Testlinden').innerText()), 'fakturan markeras som skickad och raden byter läge');
    await rad('Brf Björken').getByRole('button', { name: 'Betalningen har kommit' }).click(); await vanta(p, 500);
    ok(!anrop.some((a) => a.includes('admin_betald')) && await p.getByRole('button', { name: 'Ångra' }).first().isVisible(), 'betalningen går att ångra innan den sparas');
    await p.waitForFunction(() => /Betalt till/.test(document.querySelector('[data-test=drift-abonnemang]').textContent), null, { timeout: 14000 }).catch(() => {});
    ok(anrop.some((a) => a.startsWith('POST /rest/v1/rpc/admin_betald') && a.includes('"p_forening":"f2"')) && /Betalt till/.test(await rad('Brf Björken').innerText()), 'betalningen sparas för rätt förening');
    await ab.screenshot({ path: `${process.env.KONTROLL_UT || '.'}/drift-abonnemang.png` });

    // Den som har slutat: besked först, sedan radering med namnet som bekräftelse, och filerna sist.
    ok(/Gun Gran begärde .* att allt raderas/.test(await rad('Brf Granen').innerText()) && /gun@exempel\.se/.test(await rad('Brf Granen').innerText()) && !await rad('Brf Granen').getByRole('button', { name: 'Radera föreningen' }).count(), 'ett besked som inte gått iväg säger vem man når, och föreningen går inte att radera än');
    await rad('Brf Granen').getByRole('button', { name: 'Jag har lämnat besked' }).click(); await vanta(p, 700);
    ok(/Styrelsen fick besked/.test(await rad('Brf Granen').innerText()), 'beskedet markeras som lämnat');
    await rad('Brf Alen').getByRole('button', { name: 'Radera föreningen' }).click(); await vanta(p, 200);
    await p.locator('[data-test=drift-radera]').getByRole('textbox').fill('Brf Al'); await p.getByRole('button', { name: 'Radera allt för gott' }).click(); await vanta(p, 300);
    ok(/precis som det står/.test(await rad('Brf Alen').innerText()) && !anrop.some((a) => a.includes('admin_radera_forening')), 'fel namn raderar ingenting');
    await p.locator('[data-test=drift-radera]').getByRole('textbox').fill('Brf Alen'); await p.getByRole('button', { name: 'Radera allt för gott' }).click(); await vanta(p, 1200);
    ok(await rad('Brf Alen').count() === 0 && /Filer kan vara kvar efter en raderad förening/.test(await ab.innerText()) && !anrop.some((a) => a.includes('admin_filer_borta')), 'föreningen är borta, och att filerna är kvar göms inte');
    await ab.getByRole('button', { name: 'Ta bort filerna' }).click(); await vanta(p, 1000);
    ok(anrop.some((a) => a.startsWith('DELETE /storage/v1/object/dokument') && a.includes('f4/mapp/a.pdf') && a.includes('f4/mapp/b.pdf')) && anrop.some((a) => a.includes('admin_filer_borta')) && !await ab.getByRole('button', { name: 'Ta bort filerna' }).count(), 'filerna tas bort vid nästa försök, också de som ligger i mappar');

    // Felen och synpunkterna.
    const felen = await p.locator('[data-test=drift-fel]').innerText();
    ok(/Kan inte läsa egenskapen namn/.test(felen) && /4 gånger/.test(felen) && /1 utan inloggning/.test(felen) && /index-ab12\.js:12:345/.test(felen), 'felen visas samlade, med antal och var de uppstod');
    const synp = p.locator('[data-test=drift-synpunkter]');
    ok(/sortera på förfallodag/.test(await synp.innerText()) && (await synp.getByRole('link', { name: 'karin@exempel.se' }).getAttribute('href')).startsWith('mailto:karin@exempel.se'), 'synpunkten visas, med e-post att svara till');

    const sma = await p.evaluate(() => [...document.querySelectorAll('[data-test=drift] button, [data-test=drift] a, [data-test=drift] summary, [data-test=drift] select, [data-test=drift] input')]
      .filter((e) => e.offsetParent !== null && e.type !== 'checkbox').map((e) => [Math.round(e.getBoundingClientRect().height), e.textContent.trim().slice(0, 30)]).filter(([h]) => h < 44));
    ok(sma.length === 0, 'allt att trycka på är minst 44 punkter högt' + (sma.length ? ': ' + JSON.stringify(sma) : ''));
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sidan sticker inte ut åt sidan på telefonen');

    // Felrapporter: tvättade, brus släpps, högst fem per sidladdning.
    const fore = anrop.filter((a) => a.includes('rapportera_fel')).length;
    await p.evaluate(() => {
      window.dispatchEvent(new ErrorEvent('error', { error: new Error('Prov för ada@exempel.se med bankgiro 5555-1234 och ?formular=hemlignyckel') }));
      window.dispatchEvent(new ErrorEvent('error', { error: new TypeError('Failed to fetch') }));
    });
    await vanta(p, 800);
    const rapporter = anrop.filter((a) => a.includes('rapportera_fel')).slice(fore);
    ok(rapporter.length === 1, 'ett riktigt fel rapporteras och tappad uppkoppling släpps');
    const r = rapporter[0] || '';
    ok(/Prov för \[e-post\]/.test(r) && !/ada@|5555|1234|hemlignyckel/.test(r), 'felrapporten är tvättad från e-post, siffror och nyckel innan den lämnar webbläsaren');
    ok(/"p_sida":"drift"/.test(r) && /"p_webblasare":"Chrome/.test(r), 'felrapporten säger sidan och webbläsaren' + (/"p_sida":"drift"/.test(r) ? '' : ': ' + r.slice(0, 300)));
    await p.evaluate(() => { for (let i = 0; i < 9; i++) window.dispatchEvent(new ErrorEvent('error', { error: new Error('Fel nummer ' + 'abcdefghij'[i]) })) });
    await vanta(p, 800);
    ok(anrop.filter((a) => a.includes('rapportera_fel')).length - fore <= 5, 'högst fem felrapporter skickas per sidladdning');
    ok(fel.filter((f) => !/Prov för|Fel nummer|Failed to fetch/.test(f)).length === 0, 'inga andra fel i sidan');
    await ctx.close();
  }

  // Mejlkön: vad som väntar, vad som gick fel och vad Brevo svarade.
  {
    const { ctx, p } = await oppna(true, 'idag', { brevo_nyckel: true, mejl_fel: 2, mejl_vantar: 40, mejl_dygn: 240, mejl_tak: 240, mejl_stopp: null, mejl_senaste_fel: '400: invalid_parameter' });
    await p.goto(B + '#drift'); await p.locator('[data-test=drift-mejlfel]').waitFor({ timeout: 9000 }).catch(() => {});
    const t = async () => (await p.locator('[data-test=drift-mejlfel]').innerText().catch(() => '')).replace(/\s+/g, ' ');
    ok(/2 mejl gick inte att skicka den senaste veckan/.test(await t()) && /40 mejl väntar på sin tur/.test(await t()) && /240 av 240 möjliga/.test(await t()) && /invalid_parameter/.test(await t()), 'mejlkön visar det som gick fel, det som väntar och gränsen');
    await ctx.close();
    const stopp = await oppna(true, 'idag', { brevo_nyckel: true, mejl_fel: 0, mejl_vantar: 900, mejl_dygn: 0, mejl_tak: 240, mejl_stopp: '401: Key not found', mejl_senaste_fel: null });
    await stopp.p.goto(B + '#drift'); await stopp.p.locator('[data-test=drift-mejlfel]').waitFor({ timeout: 9000 }).catch(() => {});
    ok(/Kön står stilla/.test(await stopp.p.locator('[data-test=drift-mejlfel]').innerText().catch(() => '')), 'en kö som står stilla säger det, med svaret från Brevo');
    await stopp.ctx.close();
  }

  // Felgränsen rapporterar när en sida går sönder.
  {
    const { ctx, p, anrop } = await oppna(false, 'idag');
    await p.evaluate(() => window.dispatchEvent(new CustomEvent('styrsam-fel', { detail: new Error('Sidan gick sönder') })));
    await vanta(p, 600);
    ok(anrop.some((a) => a.includes('rapportera_fel') && a.includes('"p_slag":"sida"') && a.includes('Sidan gick sönder')), 'ett fel som stoppar en sida rapporteras med sorten sida');
    await ctx.close();
  }

  await b.close();
  console.log(`\n${n - fail} av ${n} gick igenom`);
  process.exit(fail ? 1 : 0);
})();
