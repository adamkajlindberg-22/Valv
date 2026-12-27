// Hemsidans filmer ur appen: fem kapitel, väljaren, minskade rörelser, utan skript, inget som sticker ut.
const { chromium } = require('playwright');
let fel = 0; const ok = (v, t) => { console.log((v ? 'OK   ' : 'FEL  ') + t); if (!v) fel++ };
(async () => {
  const b = await chromium.launch();
  for (const [namn, vp] of [['mobil', { width: 360, height: 740 }], ['dator', { width: 1440, height: 900 }]]) {
    const p = await (await b.newContext({ viewport: vp })).newPage();
    const fels = []; p.on('pageerror', (e) => fels.push(e.message));
    const svar = []; p.on('response', (r) => { if (/\.mp4/.test(r.url())) svar.push(r.status()) });
    await p.goto('http://127.0.0.1:4190/?hem'); await p.waitForTimeout(1500);
    ok(fels.length === 0, `${namn}: inga fel i sidan`);
    ok(await p.evaluate(() => document.documentElement.classList.contains('rorlig')), `${namn}: filmen följer scrollen när rörelser är tillåtna`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${namn}: inget sticker ut åt sidan`);
    ok(await p.locator('h1').count() === 1, `${namn}: en enda huvudrubrik`);
    ok(await p.locator('#film ol > li').count() === 5, `${namn}: fem kapitel`);
    const filmer = await p.evaluate(() => [...document.querySelectorAll('#film video')].map((v) => ({ namn: v.getAttribute('aria-label') || '', bild: v.getAttribute('poster') || '', ljud: v.muted, rad: v.hasAttribute('playsinline'), kalla: v.querySelector('source')?.getAttribute('src') || '' })));
    ok(filmer.length === 5 && filmer.every((f) => f.namn.length > 20), `${namn}: fem filmer, var och en med en beskrivning för skärmläsare`);
    ok(filmer.every((f) => f.bild && f.kalla && f.ljud && f.rad), `${namn}: varje film har stillbild, är tyst och spelas på plats`);
    // Väljaren under telefonen går till varje film i tur och ordning.
    const steg = [], spelar = [];
    for (let i = 1; i <= 5; i++) {
      await p.locator('.film-prickar button').nth(i - 1).click(); await p.waitForTimeout(1900);
      steg.push(await p.evaluate(() => document.querySelector('.film')?.dataset.film));
      spelar.push(await p.evaluate(() => [...document.querySelectorAll('#film video')].map((v) => (v.paused ? '-' : 'x')).join('')));
    }
    ok(steg.join(',') === '1,2,3,4,5', `${namn}: väljaren går till film 1–5 (${steg.join(',')})`);
    ok(spelar.join(',') === 'x----,-x---,--x--,---x-,----x', `${namn}: bara den valda filmen spelas (${spelar.join(',')})`);
    ok(await p.locator('.film-prickar button[aria-current="step"]').count() === 1, `${namn}: ett streck är markerat`);
    ok(svar.length >= 5 && svar.every((s) => s === 200 || s === 206), `${namn}: filmerna hämtas utan fel (${svar.length})`);
    // Texten bredvid följer filmen: mitt i varje moment är rätt rad markerad.
    // Testservern kan inte spola i en film, så tiden ställs på elementet och sidan får veta att den har ändrats.
    const tider = require('../hemsida/filmer/tider.json'), fel2 = [];
    for (let i = 1; i <= 5; i++) {
      const vem = await p.evaluate((i) => document.querySelector(`#film video[data-film="${i}"]`).dataset.namn, i);
      if (tider[vem]?.length !== 3) { fel2.push(`film ${i} (${vem}) saknar tider`); continue }
      for (const [k, start] of tider[vem].entries()) {
        const nu = await p.evaluate(([i, t]) => { const v = document.querySelector(`#film video[data-film="${i}"]`); v.pause(); Object.defineProperty(v, 'currentTime', { get: () => t, configurable: true }); v.dispatchEvent(new Event('seeked')); delete v.currentTime; return [...document.querySelectorAll(`.film-steg > li[data-steg="${i}"] .film-moment li`)].findIndex((l) => l.getAttribute('aria-current')) }, [i, start + 0.8]);
        if (nu !== k) fel2.push(`${vem} ${start} s: rad ${nu + 1}`);
      }
    }
    ok(!fel2.length, `${namn}: texten markerar momentet som filmen visar ${fel2.join(', ')}`);
    ok(await p.evaluate(() => [...document.querySelectorAll('#film video')].every((v) => !v.controls)), `${namn}: inga reglage när filmen följer scrollen`);
    const knapp = await p.locator('a', { hasText: 'Prova utan konto' }).first().getAttribute('href');
    ok(/app\/\?visning/.test(knapp || ''), `${namn}: Prova utan konto leder till visningsläget`);
    // Utanför avsnittet står filmerna stilla.
    await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(900);
    ok(await p.evaluate(() => [...document.querySelectorAll('#film video')].every((v) => v.paused)), `${namn}: filmerna pausas när avsnittet inte syns`);
    await p.close();
  }
  // Minskade rörelser: kapitlen som lista, filmerna med reglage, ingen klibbig scen och ingen film som startar av sig själv.
  const c = await b.newContext({ viewport: { width: 390, height: 800 }, reducedMotion: 'reduce' });
  const p = await c.newPage(); await p.goto('http://127.0.0.1:4190/?hem'); await p.waitForTimeout(1200);
  ok(!(await p.evaluate(() => document.documentElement.classList.contains('rorlig'))), 'minskade rörelser: filmen följer inte scrollen');
  ok(await p.locator('#film ol > li').nth(3).isVisible(), 'minskade rörelser: alla fyra kapitel syns som lista');
  ok(await p.evaluate(() => [...document.querySelectorAll('#film video')].every((v) => v.controls && v.paused)), 'minskade rörelser: filmerna har reglage och står stilla');
  const h = await p.evaluate(() => document.querySelector('.film').offsetHeight);
  ok(h < 2600, `minskade rörelser: avsnittet är ingen lång scrollsträcka (${h} px)`);
  await p.locator('#film ol > li').nth(2).click(); await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.querySelector('.film').dataset.film) === '3', 'minskade rörelser: ett tryck på kapitlet byter film');
  ok(await p.evaluate(() => [...document.querySelectorAll('#film video')].filter((v) => getComputedStyle(v).display !== 'none').length) === 1, 'minskade rörelser: en film visas i taget');
  // Utan JavaScript.
  const u = await (await b.newContext({ viewport: { width: 390, height: 800 }, javaScriptEnabled: false })).newPage();
  await u.goto('http://127.0.0.1:4190/?hem'); await u.waitForTimeout(800);
  ok(await u.locator('#film ol > li').nth(3).isVisible(), 'utan JavaScript: alla fyra kapitel syns');
  ok(await u.locator('#film video').first().isVisible() && await u.evaluate(() => document.querySelector('#film video').controls), 'utan JavaScript: den första filmen syns med reglage');
  ok(await u.locator('.film-not').isVisible(), 'utan JavaScript: det står att föreningen är påhittad');
  await b.close();
  console.log(fel ? `${fel} fel` : 'Allt gick igenom'); process.exit(fel ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1) });
