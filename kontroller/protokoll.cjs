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
    const fel = [];
    p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) });
    p.on('pageerror', (e) => fel.push('PAGE ' + e.message));
    p.on('dialog', (d) => d.accept());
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

    // Erik fortsätter på utkastet och gör det klart.
    await som('Erik Sandberg, sekreterare');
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
    await p.getByRole('button', { name: 'Ta bort utkastet' }).click(); await vanta(p, 1200);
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
