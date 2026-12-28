import { hamtaForeningsuppgifter, hamtaPlatskoer } from './data'
import { pappersark, skrivUtPapper } from './papper.ts'

// Länkarna de boende använder, utan inloggning. Samma nyckel öppnar formuläret och sidan Från styrelsen.
export const formularLank = (nyckel: string) => `${location.origin}${location.pathname}?formular=${nyckel}`
export const boendeLank = (nyckel: string) => `${location.origin}${location.pathname}?boende=${nyckel}`

export const POPUP_STOPP_ANSLAG = 'Webbläsaren stoppade fönstret med anslaget. Tillåt fönster från Styrsam och försök igen.'

const skydda = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

// Husets gavel ovanför QR-koden: taket, det runda fönstret och skorstenarna, i en enda linje som även en gammal skrivare klarar.
const GAVEL = `<svg class="gavel" viewBox="0 0 220 62" fill="none" stroke="#161B24" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">
<path d="M42 40V17h13v17M165 34V17h13v23M39 17h19M162 17h19"/><path d="M3 60 110 5l107 55Z" fill="#fff"/><path d="M19 56 110 9.5 201 56" stroke-width=".8"/>
<circle cx="110" cy="37" r="10.5" stroke="#A8853F"/><path d="M110 26.500v21M99.500 37h21" stroke="#A8853F" stroke-width="1"/></svg>`

const EXTRA = `
@page{margin:14mm 16mm;@bottom-right{content:none}}
body{text-align:center;max-width:178mm}.huvud{display:block;border:0;margin:0 0 4mm;padding:0;font-size:17pt}
h1{font-size:46pt;margin:0 0 7mm}
.hus{width:108mm;margin:0 auto}.gavel{display:block;width:100%}
.vagg{margin:0 4mm;border:solid #161B24;border-width:0 .55mm;padding:5mm 6mm 6mm}.vagg svg{display:block;width:100%;height:auto}
.sockel{height:2mm;border:.55mm solid #161B24;border-bottom-width:1mm}
.sa{font-size:17pt;margin:8mm 0 7mm}
.vad{display:grid;grid-template-columns:repeat(auto-fit,minmax(38mm,1fr));list-style:none;padding:0;margin:0 0 7mm;border-top:.8pt solid #A8853F;border-bottom:.8pt solid #A8853F}
.vad li{padding:3.5mm 4mm;margin:0;font-size:12.5pt;line-height:1.35}.vad li+li{border-left:.8pt solid #ddd}
.akut{font-size:13pt;margin:0 0 1mm}.jour{font:300 30pt/1.15 "Jost Variable",Jost,sans-serif;white-space:nowrap;margin:0 0 5mm}
.adress{font-size:9pt;color:#444;word-break:break-all;margin:0}`

// Ett anslag för trapphuset: QR-koden till sidan för de boende, stort och tydligt, med länken under för den som skriver av den.
// Därifrån skriver de boende till styrelsen och läser nyheter och dokument. Gamla anslag med formulärlänken fungerar som förut.
export async function skrivUtAnslag(flik: Window | null, foreningNamn: string, lank: string, foreningId: string) {
  if (!flik) return false
  const { jour, samf } = await hamtaForeningsuppgifter(foreningId).then((u) => ({ jour: u.jourTelefon, samf: !!u.samfallighet }), () => ({ jour: '', samf: true }))
  // Finns det platser att stå i kö till står det också på anslaget.
  const ko = await hamtaPlatskoer(new URL(lank).searchParams.get('boende') ?? '').then((x) => x.koer.length > 0, () => false)
  const { toString } = await import('qrcode')
  const qr = await toString(lank, { type: 'svg', errorCorrectionLevel: 'M', margin: 2, color: { dark: '#161B24', light: '#ffffff' } })
  return skrivUtPapper(flik, pappersark({
    titel: `Styrelsen i ${foreningNamn}`, forening: foreningNamn, extra: EXTRA,
    kropp: `<h1>Skriv till styrelsen</h1>
<div class="hus">${GAVEL}<div class="vagg">${qr}</div><div class="sockel"></div></div>
<p class="sa">Rikta mobilens kamera mot koden. Du behöver inte logga in.</p>
<ul class="vad"><li>Felanmälan och frågor till styrelsen</li>${samf ? '' : '<li>Ansökan om andrahand eller ombyggnad</li>'}${ko ? `<li>Kö till ${samf ? 'platser' : 'p-plats och förråd'}</li>` : ''}<li>Nyheter från styrelsen</li><li>Stadgar, ordningsregler och andra dokument</li></ul>
<p class="akut">Är det akut, som en vattenläcka eller ett stopp i hissen, ring jouren direkt${jour ? ':' : '.'}</p>${jour ? `<p class="jour">${skydda(jour)}</p>` : ''}
<p class="adress">${skydda(lank)}</p>`,
  }))
}
