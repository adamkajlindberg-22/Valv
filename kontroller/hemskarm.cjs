// Styrsam på hemskärmen: rutan på Meny och i Inställningar, stegen för iPhone, Android och dator, knappen som
// installerar där webbläsaren kan, Inte nu, och att rutan inte syns när Styrsam redan är öppnad från hemskärmen.
const { chromium, devices } = require('playwright');
require('./hela-menyn.cjs');
const B = 'http://localhost:4180/?visning';
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const vanta = (p, ms = 900) => p.waitForTimeout(ms);
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

(async () => {
  const b = await chromium.launch();
  const oppna = async (namn, extra = {}, init) => {
    const ctx = await b.newContext({ locale: 'sv-SE', timezoneId: 'Europe/Stockholm', ...extra });
    if (init) await ctx.addInitScript(init);
    const p = await ctx.newPage();
    const fel = [];
    p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) });
    p.on('pageerror', (e) => fel.push('PAGE ' + e.message));
    await p.goto(B + '#meny'); await vanta(p, 1500);
    return { ctx, p, fel, t: (s) => `${s} (${namn})` };
  };
  const ruta = (p) => p.locator('[data-test=hemskarm]');
  const sma = (p) => p.evaluate(() => [...document.querySelectorAll('[data-test=hemskarm] button, [data-test=hemskarm] summary')]
    .filter((e) => e.offsetParent !== null).map((e) => Math.round(e.getBoundingClientRect().height)).filter((h) => h < 44));

  // iPhone: stegen för Safari kommer först.
  {
    const { ctx, p, fel, t } = await oppna('iPhone', { ...devices['iPhone 13'] });
    ok(await ruta(p).count() === 1, t('Meny har rutan Lägg Styrsam på hemskärmen'));
    ok(/App Store eller Google Play/.test(await ruta(p).innerText()), t('rutan säger att appen inte hämtas från App Store'));
    await ruta(p).getByRole('button', { name: 'Visa hur' }).click(); await vanta(p, 300);
    const steg = await p.locator('[data-test=hemskarm-steg]').innerText();
    ok(/På iPhone och iPad, i Safari/.test(steg.split('Andra telefoner')[0]) && /Lägg till på hemskärmen/.test(steg), t('stegen för iPhone visas först'));
    ok(!(await p.locator('[data-test=hemskarm-steg] details').evaluate((e) => e.open)), t('de andra telefonerna är hopfällda'));
    await p.getByText('Andra telefoner och datorer').click(); await vanta(p, 200);
    const alla = await p.locator('[data-test=hemskarm-steg]').innerText();
    ok(/På Android, i Chrome/.test(alla) && /På datorn/.test(alla), t('Android och dator finns under Andra telefoner och datorer'));
    ok((await sma(p)).length === 0, t('knapparna är minst 44 punkter höga'));
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), t('rutan sticker inte ut åt sidan'));
    await p.screenshot({ path: `${process.env.KONTROLL_UT || '.'}/hemskarm-iphone.png`, fullPage: false });
    // Inte nu döljer rutan på Meny, även efter omladdning, men hjälpen finns kvar i Inställningar.
    await ruta(p).getByRole('button', { name: 'Inte nu' }).click(); await vanta(p, 300);
    ok(await ruta(p).count() === 0, t('Inte nu döljer rutan'));
    await p.reload(); await vanta(p, 1500);
    ok(await ruta(p).count() === 0, t('rutan är borta även efter omladdning'));
    await p.goto(B + '#installningar'); await vanta(p, 1400);
    ok(await ruta(p).count() === 1 && await ruta(p).getByRole('button', { name: 'Inte nu' }).count() === 0, t('Inställningar har hjälpen kvar, utan Inte nu'));
    ok(fel.length === 0, t('inga fel i konsolen') + (fel.length ? ': ' + fel.join(' | ') : ''));
    await ctx.close();
  }

  // Android utan webbläsarens fråga: stegen för Chrome.
  {
    const { ctx, p, t } = await oppna('Android', { viewport: { width: 412, height: 915 }, userAgent: ANDROID, isMobile: true, hasTouch: true });
    await ruta(p).getByRole('button', { name: 'Visa hur' }).click(); await vanta(p, 300);
    const steg = await p.locator('[data-test=hemskarm-steg]').innerText();
    ok(/På Android, i Chrome/.test(steg.split('Andra telefoner')[0]) && /Installera appen/.test(steg), t('stegen för Android visas först'));
    await ctx.close();
  }

  // Android där webbläsaren kan installera: en knapp som gör det direkt.
  {
    const init = () => {
      window.addEventListener('load', () => setTimeout(() => {
        const e = new Event('beforeinstallprompt', { cancelable: true });
        e.prompt = () => { window.__fragad = (window.__fragad || 0) + 1; return Promise.resolve() };
        e.userChoice = Promise.resolve({ outcome: 'accepted' });
        window.dispatchEvent(e);
        window.__stoppad = e.defaultPrevented;
      }, 50));
    };
    const { ctx, p, fel, t } = await oppna('Android med installation', { viewport: { width: 412, height: 915 }, userAgent: ANDROID, isMobile: true, hasTouch: true }, init);
    ok(await p.evaluate(() => window.__stoppad === true), t('webbläsarens egen ruta längst ned visas inte'));
    const knapp = ruta(p).getByRole('button', { name: 'Lägg på hemskärmen' });
    ok(await knapp.count() === 1 && await ruta(p).getByRole('button', { name: 'Visa hur' }).count() === 0, t('knappen Lägg på hemskärmen ersätter Visa hur'));
    await knapp.click(); await vanta(p, 400);
    ok(await p.evaluate(() => window.__fragad) === 1, t('knappen ber webbläsaren installera appen'));
    ok(/Styrsam läggs på hemskärmen/.test(await p.locator('body').innerText()), t('ett besked säger vad som händer'));
    await p.evaluate(() => window.dispatchEvent(new Event('appinstalled'))); await vanta(p, 300);
    ok(/Styrsam finns på hemskärmen/.test(await ruta(p).innerText()), t('när appen är installerad säger rutan det'));
    ok(fel.length === 0, t('inga fel i konsolen') + (fel.length ? ': ' + fel.join(' | ') : ''));
    await ctx.close();
  }

  // Datorn: Installera Styrsam, ett eget fönster.
  {
    const { ctx, p, t } = await oppna('dator', { viewport: { width: 1280, height: 900 } });
    ok(/eget fönster/.test(await ruta(p).innerText()), t('rutan förklarar vad installationen ger på datorn'));
    await ruta(p).getByRole('button', { name: 'Visa hur' }).click(); await vanta(p, 300);
    ok(/På datorn/.test((await p.locator('[data-test=hemskarm-steg]').innerText()).split('Andra telefoner')[0]), t('stegen för datorn visas först'));
    await ctx.close();
  }

  // Öppnad från hemskärmen: ingen ruta.
  {
    const init = () => {
      const orig = window.matchMedia.bind(window);
      window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false } : orig(q));
    };
    const { ctx, p, t } = await oppna('från hemskärmen', { ...devices['iPhone 13'] }, init);
    ok(await ruta(p).count() === 0, t('Meny visar ingen ruta när Styrsam är öppnad från hemskärmen'));
    await p.goto(B + '#installningar'); await vanta(p, 1400);
    ok(await ruta(p).count() === 0, t('inte heller i Inställningar'));
    await ctx.close();
  }

  await b.close();
  console.log(`\n${n - fail} av ${n} gick igenom`);
  process.exit(fail ? 1 : 0);
})();
