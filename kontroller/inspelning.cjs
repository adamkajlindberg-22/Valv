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
    const hash = async (h) => { await p.evaluate((x) => { location.hash = x }, h); await vanta(p, 1200) };
    const oppnaUtkastet = async () => { await hash('#protokoll'); await p.getByRole('button', { name: /Fortsätt skriva/ }).first().click(); await vanta(p, 1300) };

    await p.goto(B + '#idag'); await vanta(p, 1500);
    await som('Erik Sandberg, sekreterare');
    await oppnaUtkastet();
    const start = p.locator('[data-test=inspelning-start]');
    ok(await start.count() === 1, t('protokollet från mötet går att spela in'));
    ok((await start.innerText()).includes('Ljudet tas bort när det är utskrivet'), t('det står att ljudet tas bort'));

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
      ok(k.includes('Mötet är utskrivet') && k.includes('Ljudet är borttaget'), t('mötet skrivs ut när inspelningen avslutas'));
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
    } else {
      // En inspelning från telefonens röstmemo laddas upp efter mötet.
      await p.getByLabel('Alla som är med på mötet vet att det spelas in').check();
      await p.locator('[data-test=inspelning-start] input[type=file]').setInputFiles(fil);
      await p.locator('[data-test=inspelning-klar]').waitFor({ timeout: 30000 }).catch(() => {});
      const k = await p.locator('[data-test=inspelning-klar]').innerText().catch(() => '');
      ok(k.includes('Mötet är utskrivet'), t('en uppladdad inspelning skrivs ut'));
      ok(!(await bredare()), t('inget sticker ut åt sidan på telefonen'));
      await p.screenshot({ path: path.join(ut, 'inspelning-klar.png'), fullPage: true });

      // Mötet i dag på Styrelsemöten: där spelas det in.
      await hash('#moten');
      await p.getByRole('button', { name: /^Bestäm (nästa möte|ett möte till)$/ }).click(); await vanta(p, 600);
      const idag = await p.evaluate(() => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }));
      await p.getByLabel('Dag', { exact: true }).fill(idag);
      await p.getByLabel('Klockan', { exact: true }).fill('23:30');
      await p.getByRole('button', { name: 'Spara mötet' }).click(); await vanta(p, 1500);
      const kort = p.locator('[data-test=mote]').first();
      ok((await kort.innerText()).includes('Inspelning av mötet') && await kort.locator('[data-test=inspelning-start]').count() === 1, t('mötet i dag går att spela in från Styrelsemöten'));
      ok(await kort.getByRole('button', { name: 'Spela in mötet' }).count() === 1, t('Spela in mötet finns på mötesdagen'));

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
