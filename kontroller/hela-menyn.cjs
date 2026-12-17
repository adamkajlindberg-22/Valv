// Menyn visar först det som rollen brukar behöva. De här kontrollerna går till sidor genom menyn utan att pröva
// just urvalet, så de ber om hela menyn, på samma sätt som knappen Visa hela menyn gör. Urvalet prövas i meny.cjs.
const { chromium } = require('playwright');
const starta = chromium.launch.bind(chromium);
chromium.launch = async (...a) => {
  const b = await starta(...a);
  const nytt = b.newContext.bind(b);
  b.newContext = async (...x) => {
    const c = await nytt(...x);
    await c.addInitScript(() => { try { localStorage.setItem('valv-hela-menyn', '1') } catch { /* sidan har ingen lagring */ } });
    return c;
  };
  b.newPage = async (...x) => (await b.newContext(...x)).newPage();
  return b;
};
