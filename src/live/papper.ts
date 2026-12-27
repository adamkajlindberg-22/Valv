// Det som skrivs ut på papper: protokoll, kallelser, brev och anslag. Alla har samma form, med föreningens namn överst.
// Pappret är föreningens, så Styrsams namn står bara på anslaget och där texten själv säger det.

export const skydda = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

const STIL = `
@page{size:A4;margin:18mm 20mm 20mm;@bottom-right{content:"Sida " counter(page) " av " counter(pages);font:9pt "Jost Variable",Jost,sans-serif;color:#555}}
*{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:11.5pt/1.5 "Styrsam Siffror","Atkinson Hyperlegible Next Variable","Atkinson Hyperlegible Next",Verdana,sans-serif;color:#161B24;max-width:170mm;margin:0 auto;font-weight:400}
@media screen{body{padding:12mm 6mm}}
h1,h2,.huvud{font-family:"Jost Variable",Jost,Futura,"Century Gothic",sans-serif}
.huvud{display:flex;justify-content:space-between;align-items:baseline;gap:8mm;border-bottom:1.2pt solid #A8853F;padding-bottom:3mm;margin-bottom:11mm;font-size:12.5pt}
.huvud b{font-weight:500}.huvud span{font-size:10.5pt;color:#444;white-space:nowrap}
h1{font-size:25pt;font-weight:300;line-height:1.12;letter-spacing:-.008em;margin:0 0 5mm;text-wrap:balance}
h2{font-size:13.5pt;font-weight:500;line-height:1.25;margin:6mm 0 1.2mm;break-after:avoid}
p{margin:0 0 2.6mm;orphans:3;widows:3}strong{font-weight:620}
ol,ul{margin:0 0 3mm;padding-left:6mm}li{margin:.9mm 0;break-inside:avoid}
.liten{font-size:9.5pt;color:#444}.ihop{break-inside:avoid}.rader{white-space:pre-line}`

// Hela sidan som text. extra är det som bara gäller just den utskriften.
export const pappersark = (d: { titel: string; forening: string; hoger?: string; kropp: string; extra?: string }) =>
  `<!doctype html><html lang="sv"><head><meta charset="utf-8"><title>${skydda(d.titel)}</title><style>${STIL}${d.extra ?? ''}</style></head>
<body><div class="huvud"><b>${skydda(d.forening)}</b>${d.hoger ? `<span>${skydda(d.hoger)}</span>` : ''}</div>
${d.kropp}</body></html>`

// Appens egna typsnitt, med hela adresser så att de går att hämta från den nya fliken.
function typsnitt(): string {
  const ut: string[] = []
  for (const blad of document.styleSheets) {
    try {
      for (const r of blad.cssRules) if (r instanceof CSSFontFaceRule && /Jost|Atkinson|Styrsam/.test(r.cssText))
        ut.push(r.cssText.replace(/url\("?([^")]+)"?\)/g, (_, u: string) => `url("${new URL(u, blad.href ?? location.href).href}")`))
    } catch { /* ett blad från en annan adress går inte att läsa, och har inte våra typsnitt */ }
  }
  return ut.join('')
}

const TYPSNITT = ['300 25pt "Jost Variable"', '500 13pt "Jost Variable"', '400 12pt "Atkinson Hyperlegible Next Variable"', '620 12pt "Atkinson Hyperlegible Next Variable"', '400 12pt "Styrsam Siffror"']

// Skriver sidan i fliken och öppnar utskriften när typsnitten är på plats. Svarar false om webbläsaren stoppade fliken.
export function skrivUtPapper(flik: Window | null, html: string): boolean {
  if (!flik) return false
  flik.document.write(html.replace('<style>', () => `<style>${typsnitt()}`))
  flik.document.close()
  flik.focus()
  const klara = Promise.all(TYPSNITT.map((t) => flik.document.fonts.load(t, 'Åa1').catch(() => [])))
  // Dröjer typsnitten skrivs pappret ut ändå.
  Promise.race([klara, new Promise((r) => setTimeout(r, 2500))]).then(() => { if (!flik.closed) flik.print() })
  return true
}
