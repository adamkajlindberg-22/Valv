// Den första vyn på hemsidan ska stå stilla tills man rullar. Först visas en stillbild av huset, sedan tar 3D-huset över.
// Står huset inte på exakt samma plats i de två ser sidan ut att zooma. Prövas i flera fönster, för felet syns bara i vissa.
const { chromium } = require('playwright');
let fel = 0; const ok = (v, t) => { console.log((v ? 'OK   ' : 'FEL  ') + t); if (!v) fel++ };
const HEM = process.env.STILLA_ADRESS || 'http://127.0.0.1:4190/';
const ARG = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const text = (p) => p.evaluate(() => ['h1', 'p', 'a'].map((q) => { const r = document.querySelector('.kapitel-topp ' + q).getBoundingClientRect(); return [r.left, r.top, r.width].map(Math.round).join() }).join(' '));
// Hur olika två bilder är, från 0 till 255 i snitt per punkt, när den ena har skalats lite. Rätt läge ska vara det bästa.
// Himlens ton skiljer någon nyans på korta telefoner. Felet som provet är till för gav 27 till 34.
const olika = (p, a, b) => p.evaluate(async ([a, b]) => {
  const W = 400, las = async (s, z) => { const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), H = Math.round(W * i.height / i.width), c = new OffscreenCanvas(W, H).getContext('2d'); c.drawImage(i, W / 2 * (1 - z), H / 2 * (1 - z), W * z, H * z); return c.getImageData(0, 0, W, H).data };
  const mal = await las(b, 1), ut = {};
  for (const z of [1, 1.03, 0.97]) { const x = await las(a, z); let s = 0, n = 0; for (let i = 0; i < x.length; i += 4) if (x[i + 3] === 255) { s += Math.abs(x[i] - mal[i]) + Math.abs(x[i + 1] - mal[i + 1]) + Math.abs(x[i + 2] - mal[i + 2]); n += 3 } ut[z] = +(s / n).toFixed(1) }
  return ut;
}, [a, b]);

async function prova(b, w, h) {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: Math.min(w, h) < 700 && w < 900, hasTouch: Math.min(w, h) < 700 && w < 900, bypassCSP: true }), p = await c.newPage(), konsol = [];
  // Ljusstakarna i fönstren tänds i advent, men inte på stillbilden. Datumet sätts till oktober så att provet blir lika året runt.
  await p.addInitScript(() => { const D = Date, nu = new D(2026, 9, 15, 20).getTime(); globalThis.Date = class extends D { constructor(...a) { super(...(a.length ? a : [nu])) } } });
  p.on('pageerror', (e) => konsol.push(e.message));
  await p.goto(HEM + '?hem&resa=3d', { timeout: 90000 }); 
  // Texten tonar in under den första sekunden. Vänta tills den står stilla innan den mäts.
  await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.querySelectorAll('.kapitel-topp .kapitel-text > *')].flatMap((e) => e.getAnimations()).map((a) => a.finished)])); const fore = await text(p);
  const klar = await p.waitForFunction(() => document.querySelector('.resa-duk')?.classList.contains('klar'), null, { timeout: 60000 }).then(() => true, () => false);
  ok(klar, `${w}×${h}: 3D-huset tar över`);
  // Muspekaren får inte vrida huset i den första vyn.
  if (w >= 700) await p.mouse.move(w * 0.95, h * 0.9);
  await p.waitForTimeout(3500);
  ok(await text(p) === fore, `${w}×${h}: rubriken, texten och knappen står kvar`);
  await p.addStyleTag({ content: '.resa-duk,.resa-dis,.resa-in,.hs-huvud,.kapitel-text{transition:none!important}.kapitel-text,.resa-dis,.resa-in,.hs-huvud{visibility:hidden!important}html.utan3d .resa-duk{opacity:0!important}' });
  const tre = (await p.screenshot()).toString('base64'); await p.evaluate(() => document.documentElement.classList.add('utan3d')); await p.waitForTimeout(200);
  const d = await olika(p, (await p.screenshot()).toString('base64'), tre);
  ok(d[1] < 6 && d[1] < d[1.03] * 0.8 && d[1] < d[0.97] * 0.8, `${w}×${h}: huset är lika stort och står på samma plats i stillbilden och i 3D (skillnad ${d[1]}, 3 % större ${d[1.03]}, 3 % mindre ${d[0.97]})`);
  ok(konsol.length === 0, `${w}×${h}: inga fel ${konsol.join(' | ').slice(0, 200)}`); await c.close();
}
(async () => {
  // Två webbläsare åt gången, så att provet blir klart på ungefär en minut.
  await Promise.all([[[1440, 700], [390, 844], [820, 1100]], [[1920, 940], [390, 664], [1024, 768], [844, 340]]].map(async (fonster) => { const b = await chromium.launch({ args: ARG }); for (const [w, h] of fonster) await prova(b, w, h); await b.close() }));
  process.exit(fel ? 1 : 0);
})();
