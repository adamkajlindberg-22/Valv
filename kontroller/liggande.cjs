// En telefon som hålls på sidan är bred men låg. Då ska rubriken, texten och knapparna ändå få plats i en och samma bild,
// både på startsidan och i appen. Prövas med webbläsarens fält framme, som tar ungefär 50 punkter av höjden.
require('./hela-menyn.cjs');
const { chromium } = require('playwright');
let fel = 0; const ok = (v, t) => { console.log((v ? 'OK   ' : 'FEL  ') + t); if (!v) fel++ };
const HEM = 'http://127.0.0.1:4190/', APP = 'http://127.0.0.1:4180/?visning';
const ARG = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const FONSTER = [[844, 340], [667, 320], [932, 380]];
// Ligger hela elementet i bilden, under det som står ovanför?
const syns = (p, val, over) => p.evaluate(([val, over]) => {
  const tak = over ? document.querySelector(over).getBoundingClientRect().bottom : 0, e = [...document.querySelectorAll(val)].filter((x) => x.getClientRects().length);
  return e.length > 0 && e.every((x) => { const r = x.getBoundingClientRect(); return r.top >= tak - 6 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1 }) ? '' : e.map((x) => { const r = x.getBoundingClientRect(); return `${Math.round(r.top)}–${Math.round(r.bottom)} av ${innerHeight}` }).join(', ') || 'saknas';
}, [val, over]);
const lage = (w, h, mer) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, locale: 'sv-SE', ...mer });

async function hem(b, w, h, resa) {
  const c = await b.newContext(lage(w, h, { bypassCSP: true })), p = await c.newPage(), konsol = [], n = `${w}×${h} ${resa === '3d' ? '3D' : 'stillbilder'}`;
  p.on('pageerror', (e) => konsol.push(e.message));
  await p.goto(`${HEM}?hem&resa=${resa}`, { timeout: 60000 });
  if (resa === '3d') await p.waitForFunction(() => document.querySelector('.resa-duk')?.classList.contains('klar'), null, { timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(1800);
  let r = await syns(p, '.kapitel-topp h1, .kapitel-topp .hs-ingress, .kapitel-topp .hs-hero-val a', '.hs-marke');
  ok(!r, `${n}: rubriken, texten och båda knapparna syns utan att man rullar ${r}`);
  if (resa === '3d') {
    const antal = await p.locator('.kapitel').count();
    for (let k = 1; k < antal; k++) {
      await p.evaluate((k) => { const r = document.querySelectorAll('.kapitel')[k].getBoundingClientRect(); scrollTo({ top: scrollY + r.top + r.height / 2 - innerHeight / 2, behavior: 'instant' }) }, k);
      await p.waitForFunction((k) => document.querySelectorAll('.kapitel')[k].classList.contains('har'), k, { timeout: 15000 }).catch(() => {});
      r = await syns(p, `.kapitel:nth-child(${await p.evaluate((k) => { const e = document.querySelectorAll('.kapitel')[k]; return [...e.parentElement.children].indexOf(e) + 1 }, k)}) .kapitel-text > *`);
      if (r) ok(false, `${n}: texten till rum ${k} ryms inte ${r}`);
    }
    ok(true, `${n}: ${antal - 1} rum prövade`);
  } else {
    await p.evaluate(() => { const f = document.querySelector('#film'); scrollTo({ top: f.offsetTop + (f.offsetHeight - innerHeight) * 0.42, behavior: 'instant' }) }); await p.waitForTimeout(1600);
    const t = await p.evaluate(() => { const r = document.querySelector('.telefon').getBoundingClientRect(); return [r.top, r.bottom, r.width].map(Math.round) });
    ok(t[2] >= h * 0.38 && t[0] >= -2 && t[1] <= h + 2, `${n}: telefonen med filmen fyller höjden (${t[2]} bred, ${t[0]}–${t[1]})`);
    r = await syns(p, '.film-steg > li[data-steg="2"] h3, .film-steg > li[data-steg="2"] li, .film-prickar button'); ok(!r, `${n}: filmens text och flikar ryms ${r}`);
  }
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n}: inget sticker ut`);
  ok(konsol.length === 0, `${n}: inga fel ${konsol.join(' | ').slice(0, 200)}`); await c.close();
}

async function app(b, w, h) {
  const c = await b.newContext(lage(w, h, { reducedMotion: 'reduce' })), p = await c.newPage(), konsol = [];
  p.on('pageerror', (e) => konsol.push(e.message));
  await p.goto(APP + '#idag'); await p.waitForTimeout(600);
  for (const s of ['idag', 'ekonomi', 'moten', 'handelse', 'dokument']) {
    await p.evaluate((s) => { location.hash = s; scrollTo(0, 0) }, s); await p.waitForTimeout(700);
    const r = await syns(p, 'main h1'), band = await p.evaluate(() => Math.round(document.querySelector('.kvallsband').getBoundingClientRect().bottom));
    ok(!r && band <= h - 28, `${w}×${h} appen ${s}: rubriken syns och innehållet börjar i bild (bandet slutar på ${band}) ${r}`);
  }
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w}×${h} appen: inget sticker ut`);
  ok(konsol.length === 0, `${w}×${h} appen: inga fel ${konsol.join(' | ').slice(0, 200)}`); await c.close();
}
(async () => {
  const b = await chromium.launch({ args: ARG });
  await Promise.all([(async () => { for (const [w, h] of FONSTER) { await app(b, w, h); await hem(b, w, h, 'stilla') } })(), (async () => { for (const [w, h] of FONSTER.slice(0, 2)) await hem(b, w, h, '3d') })()]);
  await b.close(); process.exit(fel ? 1 : 0);
})();
