// Tillgänglighet: axe mot WCAG 2.2 nivå AA på appens sidor i visningsläget och på hemsidan,
// på telefon och dator, i dagsläge och kvällsläge. Kontrollen börjar med att visa att axe hittar fel
// som läggs in med flit, så att noll fynd betyder något.
// TILLG_ALLT=1 går igenom alla sidor i alla fyra kombinationer. Utan den körs alla sidor i två
// kombinationer och de sidor som ändras oftast i alla fyra.
const { chromium } = require('playwright');
const axeFynd = require('./axe.cjs');
const APP = 'http://localhost:4180/', SAJT = 'http://localhost:4190/';
const ALLA = ['idag', 'ekonomi', 'meny', 'kontroll', 'forvaltning', 'styrelsear', 'stamma', 'moten', 'protokoll', 'beslut', 'forslag', 'arenden', 'dokument', 'leverantorer', 'avstamning',
  'aret', 'underhall', 'besiktningar', 'underlag', 'styrelsen', 'nyheter', 'behorigheter', 'jav', 'rutin', 'revisorsfragor', 'foreningen', 'abonnemang', 'overlamning', 'installningar',
  'ny', 'tycktill', 'sok', 'kommande', 'lan', 'handelse', 'budget', 'offerter', 'ansokningar', 'platser'];
const OFTA = ['idag', 'ekonomi', 'meny', 'kontroll', 'forvaltning', 'stamma'];
const REVISOR = ['idag', 'meny', 'kontroll', 'ekonomi', 'revisorsfragor'];
const ANDRA = ['Erik Sandberg, sekreterare', 'Anna Ek, kassör', 'Johan Nilsson, ledamot', 'Per Åström, suppleant'];
const allt = !!process.env.TILLG_ALLT;

(async () => {
  const b = await chromium.launch(); let antalFel = 0, korningar = 0; const fel = [];
  const ok = (v, t) => { if (!v) antalFel++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
  const prova = async (p, var_) => { korningar++; const f = await axeFynd(p); for (const rad of f) { antalFel++; console.log('FEL  ' + var_ + ': ' + rad); } return f.length; };
  const som = async (p, person) => {
    await p.goto(APP + '?visning#idag'); await p.waitForTimeout(900);
    await p.getByLabel('Du ser appen som').selectOption({ label: person }); await p.waitForTimeout(900);
  };
  const sida = async (p, s) => {
    await p.goto(APP + '?visning#' + s); await p.waitForTimeout(1000);
    return (await p.locator('main h1').count()) > 0;
  };
  // Fäller ut det som är hopfällt, så att också innehållet i avsnitten prövas.
  const oppna = async (p) => {
    const k = p.locator('main button[aria-expanded="false"]'); const n = Math.min(await k.count(), 6);
    for (let i = 0; i < n; i++) { try { await k.nth(0).click({ timeout: 800 }); } catch { break; } }
    if (n) await p.waitForTimeout(350);
    return n;
  };

  for (const bredd of [390, 1280]) for (const tema of ['dag', 'kvall']) {
    const hel = allt || (bredd === 390 && tema === 'dag') || (bredd === 1280 && tema === 'kvall');
    const c = await b.newContext({ viewport: { width: bredd, height: bredd > 700 ? 900 : 844 }, locale: 'sv-SE', timezoneId: 'Europe/Stockholm', colorScheme: tema === 'kvall' ? 'dark' : 'light' });
    const p = await c.newPage(); p.on('pageerror', (e) => fel.push(e.message));
    const t = (s) => `${s} (${tema}, ${bredd})`;
    let fynd = 0;

    await som(p, 'Birgitta Holm, ordförande');
    if (bredd === 390 && tema === 'dag') {
      await sida(p, 'kontroll');
      await p.evaluate(() => { const d = document.createElement('div'); d.id = 'prov'; d.innerHTML = '<p style="color:#bbb;background:#fff">Svag text</p><button></button><img src="x.png">'; document.querySelector('main').appendChild(d); });
      const f = (await axeFynd(p)).join(' ');
      ok(f.includes('color-contrast') && f.includes('button-name') && f.includes('image-alt'), 'axe hittar svag kontrast, en knapp utan namn och en bild utan text när de läggs in med flit');
      await p.evaluate(() => document.getElementById('prov').remove());
    }
    ok((await p.evaluate(() => document.documentElement.dataset.theme || '')) === (tema === 'kvall' ? 'kvall' : ''), t('sidan visas i rätt läge'));
    for (const s of (hel ? ALLA : OFTA)) {
      if (!await sida(p, s)) { ok(false, t(`sidan ${s} visas för ordföranden`)); continue; }
      fynd += await prova(p, t('ordföranden, ' + s));
      if (await oppna(p)) fynd += await prova(p, t('ordföranden, ' + s + ' med avsnitt utfällda'));
    }
    await som(p, 'Gunnar Berglund, revisor');
    for (const s of REVISOR) {
      if (!await sida(p, s)) { ok(false, t(`sidan ${s} visas för revisorn`)); continue; }
      fynd += await prova(p, t('revisorn, ' + s));
      if (await oppna(p)) fynd += await prova(p, t('revisorn, ' + s + ' med avsnitt utfällda'));
    }
    if (hel) for (const person of ANDRA) {
      await som(p, person); await sida(p, 'meny');
      fynd += await prova(p, t(person.split(', ')[1] + 'en, meny'));
      await sida(p, 'idag'); fynd += await prova(p, t(person.split(', ')[1] + 'en, idag'));
    }
    ok(fynd === 0, t('appen har inga fynd'));

    // Hemsidan och sidan om bluffakturor, överst och längst ned på sidan.
    let hfynd = 0;
    for (const u of ['', 'bedrageri/']) {
      await p.goto(SAJT + u); await p.waitForTimeout(1200);
      hfynd += await prova(p, t('hemsidan /' + u));
      await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(900);
      hfynd += await prova(p, t('hemsidan /' + u + ' längst ned'));
    }
    ok(hfynd === 0, t('hemsidan har inga fynd'));
    await c.close();
  }
  ok(fel.length === 0, 'inga fel i webbläsarens konsol' + (fel.length ? ': ' + fel.slice(0, 3).join(' | ') : ''));
  console.log(`${korningar} körningar av axe`);
  await b.close();
  process.exit(antalFel ? 1 : 0);
})();
