// Gör att appen går att öppna utan täckning, till exempel i källaren vid en vattenläcka. Appen själv talar om när allt
// är hämtat och vilka filer den består av, se src/live/utannat.ts. Först då sparas de, så att det sparade alltid är helt.
// Är nätet uppe hämtas sidan alltid därifrån. Det sparade används när svaret uteblir. Inget ur föreningens databas går
// genom den här filen. Ska den bort: publicera en sw.js som bara avregistrerar sig, se docs/drift/utan-tackning.md.
const NAMN = 'styrsam-app', OMRADE = self.registration.scope, SKAL = OMRADE + 'sparad-sida', VANTA = 4000

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('message', (e) => {
  if (e.data?.typ !== 'spara' || !Array.isArray(e.data.filer)) return
  e.waitUntil(spara(e.data.filer.filter((u) => typeof u === 'string' && u.startsWith(OMRADE)), e.data.start)
    .then((klar) => e.source?.postMessage({ typ: 'sparad', klar }), () => e.source?.postMessage({ typ: 'sparad', klar: false })))
})

async function spara(filer, start) {
  const lada = await caches.open(NAMN)
  const finns = new Set((await lada.keys()).map((r) => r.url))
  // Filerna under assets/ byter namn när de ändras, så de behöver bara hämtas en gång.
  await Promise.all(filer.filter((u) => !(u.includes('/assets/') && finns.has(u))).map(async (u) => {
    const svar = await fetch(u)
    if (!svar.ok) throw new Error(u)
    await lada.put(u, svar)
  }))
  const sida = await fetch(OMRADE, { cache: 'no-cache' })
  const html = await sida.text()
  // Har Styrsam publicerats på nytt sedan sidan öppnades hör filerna inte ihop. Då sparas den nya nästa gång.
  if (!sida.ok || !start || !html.includes(start)) return false
  await lada.put(SKAL, new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } }))
  const behalls = new Set([...filer, SKAL])
  await Promise.all([...finns].filter((u) => !behalls.has(u)).map((u) => lada.delete(u)))
  return true
}

// Nätet först. Svarar det inte inom några sekunder används det sparade, om det finns. Har sidan nyss fått vänta
// förgäves hämtas filerna som hör till den direkt ur det sparade, så att man inte väntar en gång per fil.
let hangde = 0
async function natetForst(fraga, nyckel) {
  const sparat = await (await caches.open(NAMN)).match(nyckel)
  if (!sparat) return fetch(fraga)
  if (fraga.mode !== 'navigate' && Date.now() - hangde < 20000) return sparat
  let klocka
  try {
    return await Promise.race([fetch(fraga), new Promise((_, nej) => { klocka = setTimeout(() => nej(new Error('sent')), VANTA) })])
  } catch { hangde = Date.now(); return sparat } finally { clearTimeout(klocka) }
}

self.addEventListener('fetch', (e) => {
  const { request: r } = e, u = new URL(r.url)
  if (r.method !== 'GET' || !r.url.startsWith(OMRADE)) return
  if (r.mode === 'navigate') {
    const sida = u.origin + u.pathname
    if ((sida === OMRADE || sida === OMRADE + 'index.html') && !u.searchParams.has('visning')) e.respondWith(natetForst(r, SKAL))
  } else if (u.pathname.includes('/assets/')) {
    e.respondWith(caches.open(NAMN).then((l) => l.match(r.url)).then((sparat) => sparat ?? fetch(r)))
  } else if (/\/(tema|start|oppning)\.js$/.test(u.pathname)) {
    e.respondWith(natetForst(r, u.origin + u.pathname))
  }
})
