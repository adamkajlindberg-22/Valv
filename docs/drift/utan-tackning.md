# Appen utan täckning

En vattenläcka i källaren är just det tillfälle då telefonen saknar täckning. Därför sparas två saker på enheten när en inloggad ledamot har öppnat appen:

- **Appen själv.** `public/sw.js` sparar de filer som `src/live/utannat.ts` räknar upp när alla sidor är hämtade.
- **Uppgifterna på sidan Om något händer.** Jourens nummer, vem man ringer och var saker sitter, i webbläsarens `localStorage` under `valv-om-nagot-hander`. Var nycklarna finns sparas aldrig. Kopian skrivs om varje gång appen öppnas och tas bort vid utloggning.

Inget annat ur föreningens databas sparas. Visningsläget (`?visning`) sparar ingenting.

## När används det sparade

Är nätet uppe hämtas sidan alltid därifrån, så en ny version syns direkt. Svarar nätet inte inom fyra sekunder används den sparade sidan. Når appen inte databasen visas raden Om något händer överst, med det som är sparat och vilken dag det hämtades.

## Stänga av det

Ersätt `public/sw.js` med raderna nedan och publicera. Alla enheter som öppnar appen med nätet uppe slutar då använda det sparade.

```js
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  await caches.delete('styrsam-app')
  await self.registration.unregister()
})()))
```

Ta samtidigt bort anropet av `sparaAppen` i `src/live/LiveApp.tsx`, annars sparas appen igen.

## Kontroll

`kontroller/kor.sh utannat` provar allt detta: nätet borta, nätet som hänger, utgången inloggning, ny version och utloggning.
