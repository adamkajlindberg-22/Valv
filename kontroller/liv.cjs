// Resan genom huset överst på hemsidan. Med ?resa=3d ritas huset i tre dimensioner också utan grafikkort, så att
// kontrollerna kan se det. Annars ska samma texter stå i ordning, var och en med en bild av sitt rum.
const { chromium } = require('playwright');
const crypto = require('crypto');
let fel = 0; const ok = (v, t) => { console.log((v ? 'OK   ' : 'FEL  ') + t); if (!v) fel++ };
const B = 'http://127.0.0.1:4190/';
const RUM = ['Trapphuset', 'Kassörens rum', 'Spärren', 'Styrelserummet', 'Arkivet', 'Revisorns rum', 'Vinden'];
const ARG = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

async function tre(namn, viewport) {
  const b = await chromium.launch({ args: ARG });
  const p = await (await b.newContext({ viewport })).newPage(); const konsol = [];
  p.on('console', (m) => { if (m.type() === 'error') konsol.push(m.text()) }); p.on('pageerror', (e) => konsol.push(String(e)));
  await p.goto(B + '?hem&resa=3d');
  ok(await p.getByRole('heading', { level: 1 }).isVisible(), `${namn}: rubriken syns innan huset har laddats`);
  // Här prövas att alla rum kommer fram, inte farten. Utan grafikkort tar den stora bilden 45–53 sekunder på en långsam maskin.
  const klart = await p.waitForFunction(() => document.documentElement.dataset.hus === 'klart', null, { timeout: 90000 }).then(() => true, () => false);
  ok(klart, `${namn}: huset och alla sju rum laddas`);
  ok(await p.locator('.resa-scen').getAttribute('aria-hidden') === 'true', `${namn}: bilden läses inte upp`);
  const bilder = new Set();
  for (let i = 0; i < 10; i++) {
    await p.evaluate((i) => { document.documentElement.style.scrollBehavior = 'auto'; const e = document.querySelectorAll('.kapitel')[i], r = e.getBoundingClientRect(); scrollTo(0, i ? scrollY + r.top + r.height * 0.6 - innerHeight / 2 : 0) }, i);
    await p.waitForTimeout(1300);
    // Utan grafikkort ritas bara några bilder i sekunden. Vänta tills texten har bytts klart, högst sex sekunder.
    await p.waitForFunction((i) => [...document.querySelectorAll('.kapitel')].every((e, j) => { const o = +getComputedStyle(e.querySelector('.kapitel-text')).opacity; return j === i ? o > 0.95 : o <= 0.05 }), i, { timeout: 6000 }).catch(() => {});
    const l = await p.evaluate((i) => { const k = [...document.querySelectorAll('.kapitel')], t = k[i].querySelector('.kapitel-text'), h = t.querySelector('h1, h2').getBoundingClientRect(), sista = t.lastElementChild.getBoundingClientRect(); return { syns: +getComputedStyle(t).opacity, andra: k.filter((e, j) => j !== i && +getComputedStyle(e.querySelector('.kapitel-text')).opacity > 0.05).length, topp: h.top, botten: sista.bottom, plan: [...document.querySelectorAll('.resa-plan rect.har')].length } }, i);
    ok(l.syns > 0.95 && l.andra === 0, `${namn}: bild ${i + 1} visar bara sin egen text`);
    ok(l.topp >= 0 && l.botten <= viewport.height + 1, `${namn}: bild ${i + 1} får plats på skärmen (${Math.round(l.topp)}–${Math.round(l.botten)} av ${viewport.height})`);
    if (i > 1 && i < 9) ok(l.plan === 1, `${namn}: planritningen visar rummet`);
    bilder.add(crypto.createHash('md5').update(await p.locator('.resa-duk').screenshot()).digest('hex'));
  }
  // Mellan två rum flyttar sig kameran. Då ska texten vara borta, inte glida upp över rummet.
  for (const i of [2, 5, 7]) {
    const glid = await p.evaluate(async (i) => { const k = document.querySelectorAll('.kapitel')[i], r = k.getBoundingClientRect(); scrollTo(0, scrollY + r.top + r.height * 0.9 - innerHeight / 2); await new Promise((f) => setTimeout(f, 1600)); return [...document.querySelectorAll('.kapitel-text')].filter((t) => +getComputedStyle(t).opacity > 0.05).length }, i);
    ok(glid === 0, `${namn}: texten är borta medan kameran lämnar rum ${i - 1}`);
  }
  // Menyn kommer tillbaka när man rullar uppåt, och bara då.
  const meny = () => p.locator('.hs-huvud').evaluate((e) => { const r = e.getBoundingClientRect(); return getComputedStyle(e).visibility === 'visible' && r.top > -1 && r.bottom > 40 });
  ok(!(await meny()), `${namn}: menyn är borta när man rullar nedåt`);
  await p.evaluate(() => scrollBy(0, -160));
  // Utan grafikkort ritas några få bilder i sekunden, så glidningen kan ta längre tid än på en vanlig dator.
  let framme = false; for (let i = 0; i < 25 && !framme; i++) { await p.waitForTimeout(200); framme = await meny() }
  ok(framme, `${namn}: menyn kommer tillbaka när man rullar uppåt`);
  // När resan tar slut ska huset följa med texten upp, inte ligga kvar bakom den.
  const slut = await p.evaluate(async () => { const r = document.querySelector('.resa'); scrollTo(0, scrollY + r.getBoundingClientRect().bottom - innerHeight / 2); await new Promise((k) => setTimeout(k, 300)); return Math.abs(document.querySelector('.resa-scen').getBoundingClientRect().bottom - r.getBoundingClientRect().bottom) });
  ok(slut < 2, `${namn}: huset släpper taget samtidigt som texten`);
  ok(bilder.size === 10, `${namn}: huset ser olika ut i varje bild`);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${namn}: inget sticker ut i sidled`);
  ok(konsol.length === 0, `${namn}: inga fel i konsolen ${konsol.join(' | ').slice(0, 200)}`);
  // Inbjudan på första bilden leder in i huset
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(500);
  const inbjudan = p.getByRole('link', { name: 'Gå in i huset' });
  if (viewport.height > 619) { await inbjudan.click(); await p.waitForTimeout(1200); ok(await p.evaluate(() => Math.abs(document.getElementById('ingar').getBoundingClientRect().top) < 4) && !(await inbjudan.isVisible()), `${namn}: Gå in i huset öppnar huset`) }
  // En länk rakt till ett rum
  const q = await (await b.newContext({ viewport })).newPage(); await q.goto(B + '?resa=3d#protokollet'); await q.waitForTimeout(1500);
  ok(await q.evaluate(() => { const r = document.getElementById('protokollet').getBoundingClientRect(); return r.top <= innerHeight / 2 && r.bottom > innerHeight / 2 }), `${namn}: länken #protokollet öppnar styrelserummet`);
  await b.close();
}

// Inget ska skickas till grafiken medan man rullar, för då stannar sidan till. Och skärpan ska vara kvar när man står still och läser.
async function flyt() {
  const b = await chromium.launch({ args: ARG }), p = await (await b.newContext({ viewport: { width: 200, height: 160 } })).newPage();
  await p.addInitScript(() => { window.N = { program: 0, byte: 0 }; const P = WebGL2RenderingContext.prototype, l = P.linkProgram, d = P.bufferData; P.linkProgram = function (...a) { N.program++; return l.apply(this, a) }; P.bufferData = function (...a) { N.byte += a[1]?.byteLength ?? 0; return d.apply(this, a) } });
  await p.goto(B + '?hem&resa=3d'); await p.waitForFunction(() => document.documentElement.dataset.hus === 'klart', null, { timeout: 45000 });
  await p.waitForTimeout(1700); const skarpa = () => p.locator('.resa-duk').evaluate((e) => e.width), fore = await skarpa(); await p.waitForTimeout(6000);
  ok(await skarpa() === fore, `flyt: huset är lika skarpt när man har stått still en stund (${fore} punkter brett)`);
  await p.evaluate(() => { N.program = 0; N.byte = 0 });
  for (let i = 1; i <= 24; i++) { await p.evaluate((i) => { const r = document.querySelector('.resa'); scrollTo({ top: (r.offsetHeight - innerHeight) * i / 24, behavior: 'instant' }) }, i); await p.waitForTimeout(200) }
  const n = await p.evaluate(() => N); ok(n.program === 0 && n.byte < 20000, `flyt: allt i huset är klart innan man rullar dit (${n.program} program, ${n.byte} byte)`);
  // Går ett rum inte att hämta ska resten av huset fungera som vanligt.
  const q = await (await b.newContext({ viewport: { width: 200, height: 160 } })).newPage(), brister = []; q.on('pageerror', (e) => brister.push(String(e))); let forsok = 0;
  await q.route(/\/arkiv-[^/]*\.hus/, (r) => { forsok++; return r.abort() }); await q.goto(B + '?hem&resa=3d');
  const helt = await q.waitForFunction(() => document.documentElement.dataset.hus === 'klart', null, { timeout: 45000 }).then(() => true, () => false);
  ok(helt && forsok === 3 && brister.length === 0 && await q.evaluate(() => document.documentElement.classList.contains('resa3d')), `flyt: huset står kvar om ett rum inte går att hämta (${forsok} försök) ${brister.join(' ')}`);
  await b.close();
}

async function stilla() {
  const b = await chromium.launch();
  for (const [namn, vp] of [['mobil', { width: 390, height: 800 }], ['dator', { width: 1280, height: 860 }]]) {
    const p = await (await b.newContext({ viewport: vp, reducedMotion: 'reduce' })).newPage();
    await p.goto(B + '?hem'); await p.waitForTimeout(500);
    ok(!(await p.evaluate(() => document.documentElement.classList.contains('resa3d'))), `minskade rörelser, ${namn}: huset står stilla`);
    for (const r of RUM) ok(await p.getByRole('heading', { name: r, exact: true }).isVisible(), `minskade rörelser, ${namn}: ${r} går att läsa`);
    await p.evaluate(async () => { for (const i of document.querySelectorAll('.kapitel-bild')) { i.scrollIntoView(); await i.decode().catch(() => {}) } });
    ok(await p.evaluate(() => [...document.querySelectorAll('.kapitel-bild')].every((i) => i.naturalWidth > 600 && i.alt.length > 20)), `minskade rörelser, ${namn}: varje rum har en bild med beskrivning`);
    ok(!(await p.locator('.resa-duk').isVisible()), `minskade rörelser, ${namn}: ingen tom yta`);
    await p.close();
  }
  const u = await (await b.newContext({ javaScriptEnabled: false })).newPage(); await u.goto(B); 
  ok(await u.getByRole('heading', { name: 'Vinden', exact: true }).isVisible() && await u.locator('.kapitel-bild').first().isVisible(), 'utan skript: rummen går att läsa och har bilder');
  await Promise.all(['for-vem', 'ingar', 'trapphuset', 'kassoren', 'sparren', 'protokollet', 'arkivet', 'revisorn', 'vinden', 'film', 'bedragerier', 'vardag', 'pris', 'sakerhet', 'fragor', 'kontakt', 'registrera'].map(async (id) => {
    const q = await (await b.newContext()).newPage(); await q.goto(B + '#' + id); await q.waitForTimeout(500);
    ok(!q.url().includes('/app/') && await q.locator('#' + id).count() === 1, `länken #${id} stannar på hemsidan`); await q.close();
  }));
  await b.close();
}
(async () => {
  // Två i taget, annars hinner en långsam dator inte rita
  await Promise.all([tre('mobil', { width: 390, height: 844 }), tre('mobil med Safaris fält', { width: 390, height: 664 })]);
  await Promise.all([tre('liten mobil', { width: 375, height: 553 }), tre('dator', { width: 1280, height: 800 })]);
  await Promise.all([tre('surfplatta', { width: 1024, height: 768 }), stilla()]);
  await flyt();
  console.log(fel ? fel + ' fel' : 'Allt gick igenom'); process.exit(fel ? 1 : 0);
})();
