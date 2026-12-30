// Öppningen på hemsidan och i appen: visas en gång per besök, går att hoppa över, och syns inte för den som
// har bett om mindre rörelse eller som kommer från en länk som ska öppna något direkt.
const { chromium } = require('playwright');
const HEM = 'http://localhost:4190/';
const APP = 'http://localhost:4190/app/';
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const synlig = (p) => p.locator('#oppning:not(.op-ut)').count();
(async () => {
  const b = await chromium.launch();
  const ny = async (extra = {}) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'sv-SE', ...extra });
    await c.addInitScript(() => { window.styrsamVisaOppning = true });
    const p = await c.newPage();
    const fel = [];
    p.on('pageerror', (e) => fel.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error' && !/valv\.test/.test(m.text())) fel.push(m.text()) });
    return { c, p, fel };
  };
  for (const [namn, w] of [['telefon', 390], ['dator', 1280]]) {
    const t = (s) => `${s} (${namn})`;
    const { c, p, fel } = await ny({ viewport: { width: w, height: 844 } });
    await p.goto(HEM);
    ok(await synlig(p) === 1, t('hemsidan öppnar med loggan och namnet'));
    ok(await p.locator('#oppning').getAttribute('aria-hidden') === 'true', t('skärmläsare hoppar över öppningen'));
    ok(await p.locator('meta[name="theme-color"]').getAttribute('content') === '#0B1020', t('statusraden har öppningens färg'));
    const box = await p.locator('#oppning .op-ord').boundingBox();
    ok(box && box.x > 0 && box.x + box.width < w, t('namnet får plats på skärmen'));
    await p.waitForTimeout(3000);
    ok(await p.locator('#oppning').count() === 0, t('öppningen är borta efter tre sekunder'));
    ok(await p.getByRole('heading', { level: 1 }).isVisible(), t('hemsidan syns efteråt'));
    await p.reload(); await p.waitForTimeout(200);
    ok(await p.locator('#oppning').count() === 0, t('öppningen visas bara en gång per besök'));
    await p.goto(APP); await p.waitForTimeout(200);
    ok(await p.locator('#oppning').count() === 0, t('appen visar den inte igen under samma besök'));
    ok(fel.length === 0, t('inga fel i konsolen') + (fel.length ? ': ' + fel.join(' | ') : ''));
    await c.close();
  }
  {
    const { c, p } = await ny();
    await p.goto(HEM); await p.waitForTimeout(400);
    const fore = Date.now();
    await p.mouse.click(200, 400);
    await p.locator('#oppning').waitFor({ state: 'detached', timeout: 2000 }).catch(() => {});
    ok(await p.locator('#oppning').count() === 0 && Date.now() - fore < 900, 'ett tryck hoppar över öppningen direkt');
    await c.close();
  }
  {
    const { c, p } = await ny();
    await p.goto(HEM); await p.waitForTimeout(300);
    await p.keyboard.press('Tab'); await p.waitForTimeout(500);
    ok(await p.locator('#oppning').count() === 0, 'en tangent hoppar över öppningen');
    ok(await p.evaluate(() => document.activeElement && document.activeElement.textContent.trim()) === 'Hoppa till innehållet', 'tangenten flyttar ändå till första länken');
    await c.close();
  }
  {
    const { c, p, fel } = await ny();
    await p.goto(APP + '?visning');
    ok(await synlig(p) === 1, 'appen öppnar med loggan när besöket börjar där');
    await p.waitForTimeout(3000);
    ok(await p.locator('#oppning').count() === 0, 'appen syns efter öppningen');
    ok(await p.locator('#root').evaluate((e) => e.children.length > 0), 'appen har ritats färdigt bakom öppningen');
    ok(await p.locator('meta[name="theme-color"]').getAttribute('content') !== '#0B1020', 'statusraden får tillbaka appens färg');
    ok(fel.length === 0, 'inga fel i appens konsol' + (fel.length ? ': ' + fel.join(' | ') : ''));
    await c.close();
  }
  {
    const { c, p } = await ny({ reducedMotion: 'reduce' });
    await p.goto(HEM); await p.waitForTimeout(100);
    ok(await p.locator('#oppning').count() === 0, 'med mindre rörelse visas ingen öppning');
    await c.close();
  }
  for (const [q, vad] of [['?formular=b7c2e91a4d6f48a3a0e5c1d29f8b7a64', 'formuläret'], ['?boende=b7c2e91a4d6f48a3a0e5c1d29f8b7a64', 'sidan för de boende'], ['?arende=' + 'a'.repeat(64), 'ett ärende'], ['?inbjudan=' + 'b'.repeat(64), 'en inbjudan'], ['?ko=' + 'b'.repeat(64), 'platsen i kön'], ['?plats=' + 'c'.repeat(64), 'ett erbjudande om en plats']]) {
    const { c, p } = await ny();
    await p.goto(APP + q); await p.waitForTimeout(150);
    ok(await p.locator('#oppning').count() === 0, `länken till ${vad} öppnas direkt, utan öppning`);
    await c.close();
  }
  // Appen öppnas inte: då ska det stå varför, i stället för en tom sida.
  for (const lage of ['gammal', 'segt', 'utan skript']) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'sv-SE', javaScriptEnabled: lage !== 'utan skript' });
    if (lage === 'gammal') await c.addInitScript(() => { delete Array.prototype.at; delete window.structuredClone });
    // En gammal webbläsare läser filen men förstår den inte. På ett dåligt nät kommer den inte fram.
    await c.route(/\/assets\/index-.*\.js/, (r) => lage === 'gammal' ? r.fulfill({ contentType: 'text/javascript', body: 'var = 1' }) : new Promise(() => {}));
    const p = await c.newPage();
    await p.goto(APP, { waitUntil: 'commit' });
    const text = { gammal: /för gammal för Styrsam.*iOS 15\.4/, segt: /längre tid än vanligt/, 'utan skript': /behöver JavaScript/ }[lage];
    const rad = p.locator('#start .rad');
    await rad.waitFor({ state: 'visible', timeout: 11000 }).catch(() => {});
    ok(await rad.count() === 1 && text.test(await rad.innerText()), `${lage}: sidan säger varför appen inte öppnas`);
    const knapp = p.locator('#start button');
    ok(await knapp.count() === (lage === 'segt' ? 1 : 0), `${lage}: ${lage === 'segt' ? 'det går att ladda om' : 'ingen knapp som inte hjälper'}`);
    if (process.env.KONTROLL_UT) await p.screenshot({ path: `${process.env.KONTROLL_UT}/oppning-${lage.replace(' ', '-')}.png` });
    await c.close();
  }
  {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } });
    const p = await c.newPage();
    await p.goto(HEM); await p.waitForTimeout(100);
    ok(await p.locator('#oppning').count() === 0, 'automatiska tester ser ingen öppning om de inte ber om den');
    await c.close();
  }
  await b.close();
  console.log(`\n${n - fail} av ${n} gick igenom`);
  process.exit(fail ? 1 : 0);
})();
