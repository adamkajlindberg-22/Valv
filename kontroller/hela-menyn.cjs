// Menyn visar först det som rollen brukar behöva. De här kontrollerna går till sidor genom menyn utan att pröva
// just urvalet, så de ber om hela menyn, på samma sätt som knappen Visa hela menyn gör. Urvalet prövas i meny.cjs.
const { chromium } = require('playwright');

// KONTROLL_KLOCKA=2026-12-19T23:40:00Z kör kontrollen som om klockan vore just då, både här och i webbläsaren.
// Strax efter midnatt i Sverige är det fortfarande gårdagen i UTC, och där syns fel i hur dagen räknas.
const klocka = process.env.KONTROLL_KLOCKA;
if (klocka) {
  const skillnad = Date.parse(klocka) - Date.now();
  if (Number.isNaN(skillnad)) throw new Error('KONTROLL_KLOCKA ska vara en tidpunkt, till exempel 2026-12-19T23:40:00Z');
  const Riktig = Date;
  class Skjuten extends Riktig {
    constructor(...a) { if (a.length) super(...a); else super(Riktig.now() + skillnad); }
    static now() { return Riktig.now() + skillnad; }
  }
  global.Date = Skjuten;
}
const starta = chromium.launch.bind(chromium);
chromium.launch = async (...a) => {
  const b = await starta(...a);
  const nytt = b.newContext.bind(b);
  b.newContext = async (...x) => {
    const c = await nytt(...x);
    if (klocka) await c.clock.setSystemTime(new Date());
    await c.addInitScript(() => { try { localStorage.setItem('valv-hela-menyn', '1') } catch { /* sidan har ingen lagring */ } });
    // Kontrollerna väntar en kort, fast tid efter goto. När flera webbläsare startar samtidigt räcker den inte alltid,
    // så i visningsläget väntar goto själv in sidans rubrik.
    const nySida = c.newPage.bind(c);
    c.newPage = async (...y) => {
      const p = await nySida(...y), ga = p.goto.bind(p);
      p.goto = async (url, ...z) => {
        const svar = await ga(url, ...z);
        if (/[?&]visning/.test(url)) await p.locator('main h1').first().waitFor({ timeout: 10000 }).catch(() => {});
        return svar;
      };
      return p;
    };
    return c;
  };
  b.newPage = async (...x) => (await b.newContext(...x)).newPage();
  return b;
};
