// Inspelade möten i visningsläget: samtycke, inspelning i delar, raden överst på andra sidor, utskrift,
// förslag till protokoll, att förslaget används i protokollet, båda dokumenten under Dokument och en uppladdad fil.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
require('./hela-menyn.cjs');
const B = 'http://localhost:4180/?visning';
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const vanta = (p, ms = 900) => p.waitForTimeout(ms);

// En kort wav-fil med en ton, som en inspelning från telefonens röstmemo.
function wav(sekunder) {
  const takt = 16000, n = takt * sekunder, buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(takt, 24);
  buf.writeUInt32LE(takt * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(i / 8) * 3000), 44 + i * 2);
  return buf;
}

(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ut = process.env.KONTROLL_UT || require('os').tmpdir();
  const fil = path.join(ut, 'motet.wav');
  fs.writeFileSync(fil, wav(4));

  for (const [bredd, hojd] of [[1280, 900], [390, 844]]) {
    const ctx = await b.newContext({ viewport: { width: bredd, height: hojd } });
    const p = await ctx.newPage();
    const fel = [];
    p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) });
    p.on('pageerror', (e) => fel.push('PAGE ' + e.message));
    const dialoger = [];
    p.on('dialog', (d) => { dialoger.push(d.message()); d.accept() });
    const som = async (namn) => { await p.getByLabel('Du ser appen som').selectOption({ label: namn }); await vanta(p, 1100) };
    const main = () => p.locator('main').innerText();
    const bredare = () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    const t = (s) => `${s} (${bredd})`;
    // Idag visar de tre viktigaste sakerna först. Resten ligger under Visa dem, så fäll ut dem innan texten läses.
    const allaPaIdag = async () => { const b = p.getByRole('button', { name: /Visa dem/ }); if (await b.count()) { await b.first().click(); await vanta(p, 500) } return main() };
    const hash = async (h) => { await p.evaluate((x) => { location.hash = x }, h); await vanta(p, 1200) };
    const oppnaUtkastet = async () => { await hash('#protokoll'); await p.getByRole('button', { name: /Fortsätt skriva/ }).first().click(); await vanta(p, 1300) };

    await p.goto(B + '#idag'); await vanta(p, 1500);
    await som('Erik Sandberg, sekreterare');
    await oppnaUtkastet();
    const start = p.locator('[data-test=inspelning-start]');
    ok(await start.count() === 1, t('protokollet från mötet går att spela in'));
    ok((await start.innerText()).includes('Ljudet tas bort när det som sades är nedskrivet'), t('det står att ljudet tas bort'));

    if (bredd === 1280) {
      // Inspelningen: samtycke först, sedan delar om femton sekunder.
      ok(await p.getByRole('button', { name: 'Spela in mötet' }).isDisabled(), t('inspelningen startar inte utan samtycke'));
      await p.getByLabel('Alla som är med på mötet vet att det spelas in').check();
      await p.getByRole('button', { name: 'Spela in mötet' }).click(); await vanta(p, 1500);
      ok((await p.locator('[data-test=inspelning-pagar]').innerText()).includes('Mötet spelas in'), t('mötet spelas in'));
      await vanta(p, 17000);
      ok((await p.locator('[data-test=inspelning-pagar]').innerText()).includes('En del av ljudet har skickats'), t('den första delen skickas medan mötet pågår'));
      await p.getByRole('button', { name: 'Pausa' }).click(); await vanta(p, 1500);
      ok((await p.locator('[data-test=inspelning-pagar]').innerText()).includes('Inspelningen är pausad'), t('inspelningen går att pausa'));
      await p.getByRole('button', { name: 'Fortsätt spela in' }).click(); await vanta(p, 6000);

      // På en annan sida syns inspelningen överst, och den går att avsluta där.
      await hash('#idag');
      const rad = p.locator('[data-test=inspelning-pagar]');
      ok(await rad.count() === 1 && (await rad.innerText()).includes('Mötet spelas in'), t('inspelningen syns överst på Idag'));
      ok(!(await bredare()), t('raden överst sticker inte ut åt sidan'));
      await oppnaUtkastet();
      ok(await p.locator('[data-test=inspelning-pagar]').count() === 1, t('tillbaka i protokollet syns inspelningen en gång'));
      await p.getByRole('button', { name: 'Avsluta inspelningen' }).click();
      await p.locator('[data-test=inspelning-klar]').waitFor({ timeout: 40000 }).catch(() => {});
      let k = await p.locator('[data-test=inspelning-klar]').innerText().catch(() => '');
      ok(k.includes('Det som sades är nedskrivet') && k.includes('Ljudet är borttaget'), t('mötet skrivs ut när inspelningen avslutas'));
      ok(k.includes('Skrivet av AI. Granska innan protokollet blir klart.') && await p.locator('[data-test=inspelning-klar] [data-ai-genererat]').count() === 1, t('förslaget är märkt som skrivet av AI'));
      ok(k.includes('Att kontrollera') && k.includes('vem som beställer'), t('det som var oklart står med'));
      ok(/\d+ punkter och ett beslut/.test(k), t('förslaget säger hur många punkter och beslut det har'));

      // Förslaget in i protokollet. Utkastet har egen text, så Styrsam frågar först.
      await p.getByRole('button', { name: 'Använd förslaget i protokollet' }).click(); await vanta(p, 1800);
      ok(dialoger.some((d) => d.includes('Protokollet har redan text')), t('Styrsam frågar innan egen text byts'));
      ok(await p.locator('[data-test=protokoll-ai]').count() === 1, t('protokollet säger att punkterna är skrivna av AI'));
      const rubriker = await p.locator('[data-test=protokoll-punkt] input').evaluateAll((l) => l.map((x) => x.value));
      ok(rubriker.includes('Cykelställ') && rubriker.includes('Anta den lägre av de två offerterna på nya cykelställ'), t('förslagets punkter och beslut står i protokollet'));
      ok(rubriker.includes('Ärenden från medlemmarna'), t('punkterna följer dagordningen'));

      // Båda dokumenten under Dokument.
      await hash('#dokument');
      const m = await main();
      ok(m.includes('Utskrift av styrelsemötet') && m.includes('Förslag till protokoll, styrelsemötet'), t('utskriften och förslaget finns under Dokument'));
      ok(m.includes('Utskrift av möte') && m.includes('Förslag till protokoll.') || m.includes('Förslag till protokoll,'), t('dokumenten har sina typer'));
      await p.screenshot({ path: path.join(ut, 'inspelning-dokument.png'), fullPage: true });

      // Revisorn läser föreningens dokument, men inte utskriften eller förslaget.
      await som('Gunnar Berglund, revisor');
      await hash('#dokument');
      const rev = await main();
      ok(rev.includes('Dokument och avtal') && !rev.includes('Utskrift av styrelsemötet') && !rev.includes('Förslag till protokoll, styrelsemötet'), t('revisorn ser inte utskriften och förslaget'));
      await som('Erik Sandberg, sekreterare');

      // Protokollet blir klart och det underskrivna kopplas. Då föreslår Styrsam att utskriften tas bort.
      await oppnaUtkastet();
      await p.getByRole('button', { name: 'Protokollet är klart' }).click(); await vanta(p, 400);
      await p.getByRole('button', { name: 'Ja, protokollet är klart' }).click(); await vanta(p, 1400);
      ok((await main()).includes('Protokollet är klart'), t('protokollet med förslaget går att göra klart'));
      await p.getByRole('button', { name: 'Till protokollen' }).click(); await vanta(p, 1200);
      await p.getByLabel('Det underskrivna protokollet').first().selectOption({ index: 1 });
      await p.getByRole('button', { name: 'Koppla' }).first().click(); await vanta(p, 1400);
      await hash('#idag');
      ok((await allaPaIdag()).includes('dokument från inspelade möten kan tas bort'), t('Idag föreslår att utskriften tas bort när protokollet är klart'));
      await hash('#dokument');
      const kort = p.locator('[data-test=motesdokument-ta-bort]');
      ok(await kort.count() === 1 && (await kort.innerText()).includes('Utskrift av styrelsemötet') && (await kort.innerText()).includes('tar aldrig bort något själv'), t('Dokument visar vad som kan tas bort'));
      await kort.getByRole('button', { name: /Lägg dem i papperskorgen/ }).click(); await vanta(p, 600);
      ok(await kort.count() === 0, t('utskriften och förslaget läggs i papperskorgen'));
      await p.getByRole('button', { name: 'Ångra' }).first().click(); await vanta(p, 900);
      ok(await p.locator('[data-test=motesdokument-ta-bort]').count() === 1, t('det går att ångra'));
    } else {
      // En inspelning från telefonens röstmemo laddas upp efter mötet.
      await p.getByLabel('Alla som är med på mötet vet att det spelas in').check();
      await p.locator('[data-test=inspelning-start] input[type=file]').setInputFiles(fil);
      await p.locator('[data-test=inspelning-klar]').waitFor({ timeout: 30000 }).catch(() => {});
      const k = await p.locator('[data-test=inspelning-klar]').innerText().catch(() => '');
      ok(k.includes('Det som sades är nedskrivet'), t('en uppladdad inspelning skrivs ut'));
      ok(!(await bredare()), t('inget sticker ut åt sidan på telefonen'));
      await p.screenshot({ path: path.join(ut, 'inspelning-klar.png'), fullPage: true });

      // Förslaget är inte använt än. Idag påminner, och knappen öppnar protokollet.
      await p.getByRole('button', { name: 'Stäng' }).first().click().catch(() => {});
      await hash('#idag');
      const paIdag = await allaPaIdag();
      ok(paIdag.includes('Förslaget till protokoll från mötet') && paIdag.includes('är klart'), t('Idag säger att förslaget är klart'));
      await p.getByRole('button', { name: 'Öppna protokollet' }).click(); await vanta(p, 1600);
      ok(await p.locator('[data-test=inspelning-klar]').count() === 1 && await p.getByRole('button', { name: 'Använd förslaget i protokollet' }).count() === 1, t('protokollet öppnas med förslaget'));

      // Mötet i dag på Styrelsemöten: där spelas det in. Det märks som inspelat, och kallelsen säger det.
      await hash('#moten');
      ok(await p.locator('[data-test=spela-in-presentation]').count() === 1, t('Styrelsemöten visar hur mötet spelas in'));
      // Ett tryck märker nästa möte. Sedan tas det tillbaka, så att presentationen syns igen.
      await p.locator('[data-test=spela-in-presentation]').getByRole('button', { name: /^Välj att spela in mötet/ }).click(); await vanta(p, 1200);
      ok(await p.locator('[data-test=spela-in-presentation]').count() === 0 && (await p.locator('[data-test=mote]').first().innerText()).includes('Spelas in') && await p.getByText(/spelas in\. Det står i kallelsen/).count() > 0, t('ett tryck märker nästa möte som inspelat'));
      await p.getByRole('button', { name: 'Ändra mötet' }).first().click(); await vanta(p, 600);
      ok(await p.locator('[data-test=mote-spelas-in] input').isChecked(), t('rutan är ikryssad när mötet öppnas'));
      await p.locator('[data-test=mote-spelas-in] input').uncheck(); await p.getByRole('button', { name: 'Spara ändringarna' }).click(); await vanta(p, 1200);
      await p.getByRole('button', { name: /^Bestäm (nästa möte|ett möte till)$/ }).click(); await vanta(p, 600);
      await p.locator('[data-test=mote-spelas-in] input').check();
      const idag = await p.evaluate(() => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }));
      await p.getByLabel('Dag', { exact: true }).fill(idag);
      await p.getByLabel('Klockan', { exact: true }).fill('23:30');
      await p.getByRole('button', { name: 'Spara mötet' }).click(); await vanta(p, 1500);
      const kort = p.locator('[data-test=mote]').first();
      ok((await kort.innerText()).includes('Inspelning av mötet') && await kort.locator('[data-test=inspelning-start]').count() === 1, t('mötet i dag går att spela in från Styrelsemöten'));
      ok(await kort.getByRole('button', { name: 'Spela in mötet' }).count() === 1, t('Spela in mötet finns på mötesdagen'));
      ok((await kort.innerText()).includes('Spelas in') && await p.locator('[data-test=spela-in-presentation]').count() === 0, t('mötet är märkt som inspelat'));
      // Ett möte om en vecka som spelas in: kallelsen säger det.
      await p.getByRole('button', { name: /^Bestäm (nästa möte|ett möte till)$/ }).click(); await vanta(p, 600);
      const sen = await p.evaluate(() => new Date(Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) + 'T12:00:00Z') + 7 * 864e5).toISOString().slice(0, 10));
      await p.getByLabel('Dag', { exact: true }).fill(sen);
      await p.locator('[data-test=mote-spelas-in] input').check();
      await p.getByRole('button', { name: 'Spara mötet' }).click(); await vanta(p, 1500);
      const veckan = p.locator('[data-test=mote]').filter({ has: p.getByRole('button', { name: 'Skicka kallelsen' }) }).first();
      await veckan.getByRole('button', { name: 'Skicka kallelsen' }).click(); await vanta(p, 700);
      const kallelse = await p.locator('[data-test=kallelse]').first().innerText();
      ok(kallelse.includes('Mötet spelas in') && kallelse.includes('Säg till före mötet om du inte vill bli inspelad'), t('kallelsen säger att mötet spelas in'));

      // Revisorn ser inte inspelningen.
      await som('Gunnar Berglund, revisor');
      await hash('#moten');
      const moten = await main();
      ok(moten.includes('Styrelsemöten') && await p.locator('[data-test=inspelning]').count() === 0, t('revisorn kan inte spela in mötet'));
    }
    ok(fel.length === 0, t('inga fel i konsolen') + (fel.length ? ': ' + fel.slice(0, 3).join(' | ') : ''));
    await ctx.close();
  }
  await b.close();
  console.log(`${n - fail} av ${n} OK`);
  process.exit(fail ? 1 : 0);
})();
