import { hamtaForeningsuppgifter } from './data'

// Länkarna de boende använder, utan inloggning. Samma nyckel öppnar formuläret och sidan Från styrelsen.
export const formularLank = (nyckel: string) => `${location.origin}${location.pathname}?formular=${nyckel}`
export const boendeLank = (nyckel: string) => `${location.origin}${location.pathname}?boende=${nyckel}`

export const POPUP_STOPP_ANSLAG = 'Webbläsaren stoppade fönstret med anslaget. Tillåt fönster från Styrsam och försök igen.'

const skydda = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

// Ett anslag för trapphuset: QR-koden till sidan för de boende, stort och tydligt, med länken under för den som skriver av den.
// Därifrån skriver de boende till styrelsen och läser nyheter och dokument. Gamla anslag med formulärlänken fungerar som förut.
export async function skrivUtAnslag(flik: Window | null, foreningNamn: string, lank: string, foreningId: string) {
  if (!flik) return false
  const jour = await hamtaForeningsuppgifter(foreningId).then((u) => u.jourTelefon, () => '')
  const { toString } = await import('qrcode')
  const qr = await toString(lank, { type: 'svg', errorCorrectionLevel: 'M', margin: 1 })
  flik.document.write(`<!doctype html><html lang="sv"><head><meta charset="utf-8"><title>Styrelsen i ${skydda(foreningNamn)}</title>
<style>body{font:16pt/1.45 Georgia,serif;max-width:34em;margin:2.5em auto;padding:0 1em;color:#111;text-align:center}h1{font-size:30pt;margin:0 0 .3em}
.qr{width:9cm;height:9cm;margin:1.2em auto}.qr svg{width:100%;height:100%}.liten{font-size:12pt;color:#333;word-break:break-all}ul{text-align:left;display:inline-block}</style></head>
<body><h1>Skriv till styrelsen</h1><p>${skydda(foreningNamn)}</p><div class="qr">${qr}</div>
<p>Rikta mobilens kamera mot koden. Du behöver inte logga in.</p>
<ul><li>Felanmälan och frågor till styrelsen</li><li>Nyheter från styrelsen</li><li>Stadgar, ordningsregler och andra dokument</li></ul>
<p>Är det akut, som en vattenläcka eller ett stopp i hissen, ring jouren direkt${jour ? `: <strong>${skydda(jour)}</strong>` : ''}.</p>
<p class="liten">${skydda(lank)}</p></body></html>`)
  flik.document.close()
  flik.focus()
  flik.print()
  return true
}
