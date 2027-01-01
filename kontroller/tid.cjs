// Tidsresa för kontrollerna: KONTROLL_DATUM=2028-02-29T09:00:00Z kontroller/kor.sh
// Klockan flyttas lika mycket i kontrollen och i webbläsaren, och går sedan som vanligt. Då syns fel som annars bara
// visar sig vissa dagar: nyår, skottdagen, när klockan ställs om, och strax efter midnatt när det ännu är gårdagen i UTC.
// KONTROLL_ZON=America/New_York ställer webbläsaren i en annan tidszon, som för den som är på resa.
const mal = process.env.KONTROLL_DATUM, zon = process.env.KONTROLL_ZON
if (mal || zon) {
  const flytta = (flytt) => {
    const Riktig = globalThis.Date, nu = () => Riktig.now() + flytt
    globalThis.Date = new Proxy(Riktig, {
      construct: (t, a, n) => Reflect.construct(t, a.length ? a : [nu()], n),
      apply: () => new Riktig(nu()).toString(),
      get: (t, k, m) => (k === 'now' ? nu : Reflect.get(t, k, m)),
    })
  }
  const flytt = mal ? Date.parse(mal) - Date.now() : 0
  if (Number.isNaN(flytt)) throw new Error(`KONTROLL_DATUM går inte att läsa: ${mal}`)
  flytta(flytt)
  const { chromium } = require('playwright'), starta = chromium.launch.bind(chromium)
  chromium.launch = async (...a) => {
    const b = await starta(...a), nySida = b.newContext.bind(b)
    b.newContext = async (o = {}) => { const c = await nySida(zon ? { ...o, timezoneId: zon } : o); await c.addInitScript(flytta, flytt); return c }
    b.newPage = async (o) => (await b.newContext(o)).newPage()
    return b
  }
}
