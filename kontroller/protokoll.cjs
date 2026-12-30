// Protokoll i visningsläget: utkast, klart, beslut till uppföljning, utskrift, koppla det underskrivna, nytt protokoll och revisorn.
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const B = 'http://localhost:4180/?visning';
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const vanta = (p, ms = 900) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  for (const [bredd, hojd] of [[390, 844], [1280, 900]]) {
    const ctx = await b.newContext({ viewport: { width: bredd, height: hojd } });
    const p = await ctx.newPage();
    let serverfil = '';   // visningslägets databas, för att spara som någon annan längre ned
    p.on('request', (r) => { if (/\/server-[^/]+\.js/.test(r.url())) serverfil = r.url() });
    const fel = [];
    p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) });
    p.on('pageerror', (e) => fel.push('PAGE ' + e.message));
    let svar = 'ja'; const fragor = [];
    p.on('dialog', (d) => { fragor.push(d.message()); return svar === 'ja' ? d.accept() : d.dismiss() });
    const som = async (namn) => { await p.getByLabel('Du ser appen som').selectOption({ label: namn }); await vanta(p, 1100) };
    const main = () => p.locator('main').innerText();
    const bredare = () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    const t = (s) => `${s} (${bredd})`;

    await p.goto(B + '#meny'); await vanta(p, 1500);
    ok((await main()).includes('utgå från förslaget från ett inspelat möte.'), t('Menyn har Protokoll'));
    await p.getByRole('link', { name: /^Protokoll/ }).or(p.getByRole('button', { name: /^Protokoll/ })).first().click(); await vanta(p);
    let m = await main();
    ok(m.includes('Utkast') && m.includes('Underskrivna'), t('sidan visar utkastet och det underskrivna'));
    ok(m.includes('Utkast med 5 punkter och ett beslut'), t('utkastet säger hur långt det har kommit'));
    ok(await p.getByRole('button', { name: /Öppna det underskrivna/ }).count() === 1, t('det underskrivna går att öppna'));

    // Texten försvinner inte om man råkar gå till en annan sida, och två som skriver samtidigt skriver inte över varandra.
    await som('Erik Sandberg, sekreterare');
    await p.getByRole('button', { name: /Fortsätt skriva/ }).click(); await vanta(p);
    const falt = () => p.locator('[data-test=protokoll-punkt] textarea').nth(1);
    await falt().fill('Eriks text om ekonomin.');
    svar = 'nej'; fragor.length = 0;
    await p.getByRole('link', { name: 'Ärenden' }).or(p.getByRole('button', { name: 'Ärenden' })).first().click(); await vanta(p, 500);
    ok(fragor.length === 1 && /inte sparat/.test(fragor[0]) && await falt().inputValue() === 'Eriks text om ekonomin.', t('Styrsam frågar innan osparad text lämnas, och texten står kvar'));
    await p.evaluate(() => { location.hash = 'idag' }); await vanta(p, 500);
    ok(fragor.length === 2 && await falt().inputValue() === 'Eriks text om ekonomin.' && await p.evaluate(() => location.hash) === '#protokoll', t('samma sak när adressen byts, som med bakåtknappen'));
    svar = 'ja';
    const annanSparar = (text) => p.evaluate(async ([text, vag]) => {
      const alla = Object.values(await import(vag)).filter((x) => typeof x === 'function');
      const svara = alla.find((x) => /Authorization/.test(x.toString()));
      const huvud = { Authorization: 'Bearer ' + JSON.parse(JSON.stringify(alla.find((x) => /access_token/.test(x.toString()))('u-p1'))).access_token, 'Content-Type': 'application/json' };
      const fraga = async (v, kropp) => (await svara('https://visning.styrsam.invalid/rest/v1/' + v, { method: kropp ? 'POST' : 'GET', headers: huvud, body: kropp && JSON.stringify(kropp) })).json();
      const pr = (await fraga('protokoll?select=*&status=eq.utkast')).find((x) => x.status === 'utkast');
      const inn = structuredClone(pr.innehall); inn.punkter[1].text = text;
      return fraga('rpc/spara_protokollutkast', { p_forening: pr.forening_id, p_protokoll: pr.id, p_datum: '2026-12-20', p_plats: '', p_innehall: inn, p_sedan: pr.andrad });
    }, [text, serverfil]);
    const sparat = await annanSparar('Birgittas text om ekonomin.');
    ok(!!sparat.id, t('en annan i styrelsen sparar samma utkast' + (sparat.id ? '' : ': ' + JSON.stringify(sparat))));
    await p.getByRole('button', { name: 'Spara utkastet' }).click(); await vanta(p, 900);
    const krock = p.locator('[data-test=protokoll-krock]');
    ok(await krock.count() === 1 && (await krock.innerText()).includes('Birgittas text om ekonomin.') && await falt().inputValue() === 'Eriks text om ekonomin.', t('Styrsam visar den andras text och skriver inte över den'));
    ok(!(await bredare()), t('inget sticker ut när texterna jämförs'));
    if (process.env.KONTROLL_UT) await krock.screenshot({ path: `${process.env.KONTROLL_UT}/protokoll-krock-${bredd}.png` }).catch(() => {});
    await p.getByRole('button', { name: 'Fortsätt från den andra' }).click(); await vanta(p, 400);
    ok(await falt().inputValue() === 'Birgittas text om ekonomin.' && await krock.count() === 0, t('det går att fortsätta från den andras text'));
    await falt().fill('Birgittas och Eriks text om ekonomin.');
    await annanSparar('Birgitta igen.');
    await p.getByRole('button', { name: 'Spara utkastet' }).click(); await vanta(p, 900);
    await p.getByRole('button', { name: 'Spara min version' }).click(); await vanta(p, 900);
    ok(await krock.count() === 0 && (await main()).includes('Sparat') && await falt().inputValue() === 'Birgittas och Eriks text om ekonomin.', t('det går att spara sin egen version efter att ha läst den andras'));
    await p.getByRole('button', { name: 'Tillbaka' }).first().click(); await vanta(p, 600);

    // Erik fortsätter på utkastet och gör det klart.
    await p.getByRole('button', { name: /Fortsätt skriva/ }).click(); await vanta(p);
    ok(await p.locator('[data-test=protokoll-punkt]').count() === 5, t('utkastet öppnas med sina fem punkter'));
    ok((await p.locator('[data-test=protokoll-beslut] input').first().inputValue()) === 'Byta lås till cykelrummet', t('beslutet står under sin punkt'));
    ok(!(await bredare()), t('inget sticker ut åt sidan när protokollet skrivs'));
    await p.getByRole('button', { name: 'Protokollet är klart' }).click(); await vanta(p, 300);
    ok((await p.locator('[data-test=protokoll-fraga]').innerText()).includes('När protokollet är klart går det inte att ändra.'), t('Styrsam frågar först'));
    await p.getByRole('button', { name: 'Ja, protokollet är klart' }).click(); await vanta(p, 1200);
    m = await main();
    ok(m.includes('Protokollet är klart') && m.includes('Beslutet finns nu under Beslut att följa upp.'), t('beslutet blir en uppföljning'));
    const ny = ctx.waitForEvent('page');
    await p.getByRole('button', { name: 'Skriv ut protokollet' }).click();
    const utskrift = await ny; await utskrift.waitForLoadState().catch(() => {}); await vanta(utskrift, 300);
    const ut = await utskrift.locator('body').innerText();
    ok(ut.includes('Protokoll fört vid styrelsemöte') && ut.includes('§ 3 Ärenden från medlemmarna') && ut.includes('Beslut: Byta lås till cykelrummet. Ansvarig: Erik Sandberg'), t('utskriften har paragraferna och beslutet'));
    ok(ut.includes('Vid protokollet') && ut.includes('Justerare') && ut.includes('Leila Haddad'), t('utskriften har rader för underskrift'));
    await utskrift.close();
    await p.getByRole('button', { name: 'Till protokollen' }).click(); await vanta(p);
    m = await main();
    ok(m.includes('Väntar på underskrift') && !m.includes('Utkast med'), t('protokollet väntar på underskrift'));
    await p.goto(B + '#beslut'); await vanta(p, 1300);
    ok((await main()).includes('Byta lås till cykelrummet'), t('beslutet finns under Beslut att följa upp'));

    // Det underskrivna läggs in under Dokument och kopplas.
    await p.goto(B + '#protokoll'); await vanta(p, 1300);
    await p.getByLabel('Det underskrivna protokollet').selectOption({ index: 1 });
    await p.getByRole('button', { name: 'Koppla' }).click(); await vanta(p, 1200);
    m = await main();
    ok(!m.includes('Väntar på underskrift') && (await p.locator('[data-test=protokoll-klart]').count()) === 2, t('det underskrivna är kopplat'));

    // Ett nytt protokoll med mallen.
    await p.getByRole('button', { name: 'Skriv ett nytt protokoll' }).click(); await vanta(p);
    ok(await p.locator('[data-test=protokoll-punkt]').count() === 9, t('mallen har nio punkter'));
    const kryss = await p.locator('fieldset input[type=checkbox]:checked').count();
    ok(kryss >= 5, t('styrelsen är förvald som närvarande'));
    ok((await p.getByLabel('Vid protokollet').inputValue()) !== '', t('den som skriver är förvald vid protokollet'));
    const ekonomi = p.locator('[data-test=protokoll-punkt]').nth(4);
    await ekonomi.getByRole('button', { name: /Lägg till ett beslut/ }).click(); await vanta(p, 200);
    await p.getByRole('button', { name: 'Lägg till en punkt' }).click(); await vanta(p, 200);
    ok(await p.locator('[data-test=protokoll-punkt]').count() === 10 && (await p.locator('[data-test=protokoll-punkt]').nth(8).locator('input').first().inputValue()) === 'Ny punkt', t('en ny punkt hamnar före Mötets avslutande'));
    await p.locator('[data-test=protokoll-punkt]').nth(0).locator('input').first().fill('');
    await p.getByRole('button', { name: 'Spara utkastet' }).click(); await vanta(p, 900);
    ok((await p.locator('body').innerText()).includes('Varje punkt behöver en rubrik'), t('en punkt utan rubrik sparas inte'));
    await p.locator('[data-test=protokoll-punkt]').nth(0).locator('input').first().fill('Mötets öppnande');
    await p.getByRole('button', { name: 'Protokollet är klart' }).click(); await vanta(p, 300);
    ok((await p.locator('[data-test=protokoll-fraga]').innerText()).includes('Välj vem som justerar protokollet först.') && await p.getByRole('button', { name: 'Ja, protokollet är klart' }).isDisabled(), t('utan justerare går protokollet inte att göra klart'));
    await p.getByRole('button', { name: 'Avbryt' }).last().click(); await vanta(p, 200);
    await p.getByRole('button', { name: 'Spara utkastet' }).click(); await vanta(p, 1200);
    m = await main();
    ok(m.includes('Utkast med 10 punkter och 0 beslut'), t('ett tomt beslut tas bort när utkastet sparas'));
    await p.locator('[data-test=protokoll-utkast] details.mer > summary').click(); await vanta(p, 200);
    await p.getByRole('button', { name: 'Ta bort utkastet' }).click(); await vanta(p, 200);
    await p.getByRole('button', { name: 'Ja, ta bort utkastet' }).click(); await vanta(p, 1200);
    ok(!(await main()).includes('Utkast med'), t('utkastet går att ta bort'));

    // Revisorn läser men skriver inte.
    await som('Gunnar Berglund, revisor');
    await p.goto(B + '#protokoll'); await vanta(p, 1300);
    m = await main();
    ok(m.includes('Underskrivna') && !(await p.getByRole('button', { name: 'Skriv ett nytt protokoll' }).count()), t('revisorn ser protokollen men kan inte skriva'));
    ok(!(await bredare()), t('inget sticker ut åt sidan'));
    ok(fel.length === 0, t('inga fel i konsolen' + (fel.length ? ': ' + fel.join(' | ') : '')));
    await ctx.close();
  }
  await b.close();
  console.log(`\n${n - fail} av ${n} gick igenom`);
  process.exit(fail ? 1 : 0);
})();
