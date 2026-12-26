// När nätet försvinner: beskedet kommer på alla sidor, ingen sida påstår att något saknas, och Hämta igen läser in allt.
// Och en liten telefon med den största texten: ingen sida blir bredare än skärmen.
const UT = require('./ut.cjs');
const { chromium } = require('playwright');
let fel = 0, n = 0; const ok = (v, t) => { n++; if (!v) fel++; console.log((v ? 'OK  ' : 'FEL ') + t); };
const A = 'http://127.0.0.1:4180/?visning';
(async () => {
  const b = await chromium.launch();
  {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }); const p = await c.newPage();
    const sidfel = []; p.on('pageerror', (e) => sidfel.push(e.message));
    // Visningslägets påhittade server väntar 120 ms per fråga. Här får den också kunna vara borta.
    let bytt = 0;
    await p.route('**/assets/*.js', async (r) => {
      const s = await r.fetch(); const t = (await s.text()).replace(/await new Promise\((\w+)=>setTimeout\(\1,120\)\)/, (m, a) => { bytt++; return `await new Promise((${a},j)=>setTimeout(()=>globalThis.__borta?j(new TypeError('Failed to fetch')):${a}(),120))` });
      await r.fulfill({ response: s, body: t });
    });
    await p.goto(A + '#installningar'); await p.waitForTimeout(1500);
    ok(bytt === 1, 'kontrollen kan stänga av den påhittade servern');
    const ruta = p.locator('[data-test=nat-borta]');
    ok(await ruta.count() === 0, 'inget besked när allt fungerar');
    for (const s of ['idag', 'ekonomi', 'arenden', 'handelse', 'dokument']) {
      await p.evaluate((x) => { globalThis.__borta = true; location.hash = x }, s); await p.waitForTimeout(2300);
      ok(await ruta.count() === 1, `${s}: säger att Styrsam inte får svar inom ett par sekunder`);
      ok(!/inte inlagt|Inga fakturor väntar|Inget väntar|Inga ärenden väntar|Inga dokument än/.test(await p.locator('main').innerText()), `${s}: påstår inte att något saknas när det inte har hämtats`);
      if (s === 'idag') {
        const r = await ruta.boundingBox(); const band = await p.locator('.kvallsband').boundingBox();
        ok(band.y >= r.y + r.height, 'beskedet ligger ovanför bilden, inte bakom den');
        await p.screenshot({ path: UT + 'nat-idag.png' });
      }
      await p.evaluate(() => { globalThis.__borta = false }); await ruta.getByRole('button', { name: 'Hämta igen' }).click(); await p.waitForTimeout(1400);
      ok(await ruta.count() === 0 && (await p.evaluate(() => location.hash)) === '#' + s && await p.locator('main [role=status][aria-label=Laddar]').count() === 0, `${s}: Hämta igen läser in samma sida`);
    }
    await c.setOffline(true); await p.waitForTimeout(1800);
    ok(await ruta.count() === 1, 'flygplansläge: beskedet kommer utan att man gör något');
    await c.setOffline(false); await p.waitForTimeout(800);
    ok(await ruta.count() === 0, 'uppkopplad igen: beskedet försvinner av sig självt');
    ok(sidfel.length === 0, `inga fel på sidan ${sidfel.join(' | ')}`);
    await c.close();
  }
  {
    const c = await b.newContext({ viewport: { width: 320, height: 640 }, reducedMotion: 'reduce' }); const p = await c.newPage();
    await p.goto(A + '#idag'); await p.waitForTimeout(1200); await p.evaluate(() => { document.documentElement.style.fontSize = '125%' });
    for (const s of ['idag', 'ekonomi', 'arenden', 'besiktningar', 'abonnemang', 'moten', 'kommande', 'lan']) {
      await p.evaluate((x) => { location.hash = x }, s); await p.waitForTimeout(700);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${s}: största texten får plats på en liten telefon`);
    }
    await c.close();
  }
  {
    // Sidorna i menyn hämtas efter Idag. Sedan ska alla gå att öppna utan nät, och prototypen ska aldrig hämtas.
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }); const p = await c.newPage();
    const sidfel = [], filer = [], omladdat = []; p.on('pageerror', (e) => sidfel.push(e.message)); p.on('request', (r) => filer.push(r.url())); p.on('load', () => omladdat.push(1));
    let bruten = 0; await p.route('**/assets/Lan-*.js', (r) => { bruten++; return r.abort() });
    await p.goto(A + '#idag'); await p.waitForSelector('main h1'); await p.waitForFunction(() => performance.getEntriesByType('resource').some((r) => /\/Kontroll-[^/]*\.js/.test(r.name)), null, { timeout: 20000 }); await p.waitForTimeout(800);
    ok(bruten > 0 && omladdat.length === 1, `en sida som inte går att hämta i bakgrunden laddar inte om appen (${bruten} försök, ${omladdat.length} laddning)`);
    ok(!filer.some((u) => /Prototyp/.test(u)), 'prototypen hämtas aldrig i appen');
    const fore = filer.length; await c.setOffline(true);
    const saknas = [];
    for (const s of 'behorigheter jav rutin protokoll handelse leverantorer aret stamma underlag underhall sok avstamning forslag besiktningar forvaltning styrelsear tycktill kontroll'.split(' ')) {
      await p.evaluate((x) => { location.hash = x }, s); await p.waitForTimeout(350);
      if (await p.locator('main h1').count() !== 1 || await p.getByText('Något gick fel').count()) saknas.push(s);
    }
    ok(saknas.length === 0 && !filer.slice(fore).some((u) => /\.js/.test(u)), `alla sidor går att öppna utan nät ${saknas.join(', ')}`);
    ok(sidfel.length === 0, `inga fel när sidorna öppnas utan nät ${sidfel.join(' | ')}`);
    await c.close();
  }
  // Dubbelt så stor text på en vanlig telefon: 195 punkter att läsa på. Inget utanför kanten och inga ord som bryts bokstav för bokstav.
  await Promise.all([['Styrsam', 'http://localhost:4180/?visning#idag', 'idag ekonomi arenden moten protokoll stamma underlag dokument aret underhall leverantorer avstamning kontroll handelse overlamning meny lan kommande styrelsen besiktningar'.split(' ')],
    ['hemsidan', 'http://localhost:4190/?hem', ['']], ['bluffakturor', 'http://localhost:4190/bedrageri/', ['']], ['villkoren', 'http://localhost:4190/villkor/', ['']], ['underbiträden', 'http://localhost:4190/underbitraden/', ['']]].map(async ([namn, adress, sidor]) => {
    const p = await b.newPage({ viewport: { width: 195, height: 420 }, reducedMotion: 'reduce' });
    await p.goto(adress); await p.waitForTimeout(2000);
    for (const s of sidor) {
      if (s) { await p.evaluate((x) => { location.hash = x }, s); await p.waitForTimeout(600) }
      const brist = await p.evaluate(() => {
        const ut = document.documentElement.scrollWidth > innerWidth + 1 ? ['bredd ' + document.documentElement.scrollWidth] : [];
        for (const e of document.querySelectorAll('main *')) {
          if (e.children.length || e.closest('svg, thead') || !/\S{4}/.test(e.textContent)) continue;
          const r = e.getBoundingClientRect(), px = parseFloat(getComputedStyle(e).fontSize);
          if (r.width > 2 && r.width < px * 2.2 && r.height > px * 4) ut.push('bryts: ' + e.textContent.slice(0, 30));
        }
        return ut;
      });
      ok(brist.length === 0, `${namn} ${s}: läsbar med dubbelt så stor text ${brist.slice(0, 3).join(', ')}`);
    }
    await p.close();
  }));
  await b.close();
  console.log(`${n - fel}/${n} gick igenom`); process.exit(fel ? 1 : 0);
})();
