// Gör läsbara sidor av villkoren, avtalet, integritetspolicyn och de texter de hänvisar till. Källan är alltid
// markdown-filerna i docs/, så en ändring där syns på sidan vid nästa publicering utan något mer steg.
// Används av lagg-till.sh: node scripts/sajt/juridik.mjs <sajtens mapp> <hela adressen>
// Länkarna är relativa, så sidorna fungerar på vilken adress som helst.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const [ut, adress] = process.argv.slice(2)
if (!ut || !adress) { console.error('Användning: juridik.mjs <mapp> <adress>'); process.exit(1) }
const har = dirname(fileURLToPath(import.meta.url)), docs = join(har, '../../docs')

export const SIDOR = [
  { mapp: 'villkor', fil: 'lansering/allmanna-villkor.md', namn: 'Allmänna villkor', om: 'Vad som gäller mellan föreningen och Styrsam: pris, uppsägning, föreningens uppgifter och vad som händer om Styrsam slutar.' },
  { mapp: 'bitradesavtal', fil: 'fortroende/personuppgiftsbitradesavtal.md', namn: 'Personuppgiftsbiträdesavtal', om: 'Hur Styrsam behandlar personuppgifter för föreningens räkning.' },
  { mapp: 'integritet', fil: 'fortroende/integritetspolicy.md', namn: 'Integritetspolicy', om: 'Vilka uppgifter Styrsam har om dig, varför och hur länge, och vad du kan begära.' },
  { mapp: 'underbitraden', fil: 'fortroende/underbitraden.md', namn: 'Underbiträden', om: 'De företag som hjälper Styrsam, vad de gör och var uppgifterna finns.' },
  { mapp: 'sakerhet', fil: 'fortroende/sakerhet.md', namn: 'Säkerhet', om: 'Hur Styrsam skyddar föreningens uppgifter, fakturor och dokument.' },
  { mapp: 'export', fil: 'fortroende/export-och-kontinuitet.md', namn: 'Export och kontinuitet', om: 'Hur föreningen tar ut sina uppgifter, och vad som händer om Styrsam upphör.' },
  { mapp: 'incidentrutin', fil: 'fortroende/incidentrutin.md', namn: 'Incidentrutin', om: 'Vad Styrsam gör, och hur snabbt föreningen får veta, om något har hänt med personuppgifter.' },
]

const sakra = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
function rad(text) {
  return sakra(text)
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, mal) => {
      const s = SIDOR.find((x) => x.fil.endsWith(`/${mal.split('/').pop()}`))
      return s ? `<a href="../${s.mapp}/">${t}</a>` : /^https:/.test(mal) ? `<a href="${mal}">${t}</a>` : t
    })
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '$1')
}
const celler = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim())

function lista(rader) {
  // Punkter i en eller två nivåer. En numrerad lista fortsätter på det nummer som står i texten.
  let html = '', oppen = false
  const ordnad = /^\d+\. /.test(rader[0])
  for (const r of rader) {
    const [, indrag, , text] = r.match(/^( *)(-|\d+\.) (.*)$/)
    if (indrag.length > 0) { if (!oppen) { html = html.replace(/<\/li>$/, '<ul>'); oppen = true } html += `<li>${rad(text)}</li>`; continue }
    if (oppen) { html += '</ul></li>'; oppen = false }
    html += `<li>${rad(text)}</li>`
  }
  if (oppen) html += '</ul></li>'
  return ordnad ? `<ol>${html}</ol>` : `<ul>${html}</ul>`
}

export function tillHtml(md) {
  const rader = md.replace(/\r/g, '').split('\n')
  const ut = []; let rubrik = ''
  for (let i = 0; i < rader.length;) {
    const r = rader[i]
    if (!r.trim()) { i++; continue }
    if (r.startsWith('# ')) { rubrik = r.slice(2); i++; continue }
    if (/^#{2,3} /.test(r)) { const n = r.indexOf(' '); ut.push(`<h${n}>${rad(r.slice(n + 1))}</h${n}>`); i++; continue }
    if (r.startsWith('|')) {
      const t = []; while (rader[i]?.startsWith('|')) t.push(celler(rader[i++]))
      const [huvud, , ...kropp] = t
      if (kropp.some((k) => k.length !== huvud.length)) throw new Error(`Tabellen har olika många celler: ${kropp.find((k) => k.length !== huvud.length)[0]}`)
      // Rollerna står med, eftersom tabellen blir block efter block på en telefon och då annars slutar läsas som tabell.
      ut.push(`<table role="table"><thead role="rowgroup"><tr role="row">${huvud.map((h) => `<th role="columnheader" scope="col">${rad(h)}</th>`).join('')}</tr></thead><tbody role="rowgroup">${kropp.map((k) =>
        `<tr role="row">${k.map((c, n) => `<td role="cell" data-rubrik="${sakra(huvud[n])}">${rad(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`)
      continue
    }
    if (/^ *(-|\d+\.) /.test(r)) { const l = []; while (/^ *(-|\d+\.) /.test(rader[i] ?? '')) l.push(rader[i++]); ut.push(lista(l)); continue }
    const p = []; while (rader[i]?.trim() && !/^(#|\|| *(-|\d+\.) )/.test(rader[i])) p.push(rader[i++])
    // Allt som börjar med Utkast i fet stil är beskedet om att texten inte är färdig. Det får en egen ruta.
    ut.push(/^\*\*Utkast/.test(p[0]) ? `<p class="utkast">${rad(p.join(' ').replace(/\*\*/g, ''))}</p>` : `<p>${rad(p.join(' '))}</p>`)
  }
  return { rubrik, html: ut.join('\n      ') }
}

const mall = readFileSync(join(har, 'juridik.html'), 'utf8')
for (const s of SIDOR) {
  const md = readFileSync(join(docs, s.fil), 'utf8'), { rubrik, html } = tillHtml(md)
  // Ett utkast ska inte hittas i en sökmotor. När ordet Utkast tas bort ur texten syns sidan där av sig själv.
  const sok = md.includes('**Utkast') ? '<meta name="robots" content="noindex" />\n  ' : ''
  const lankar = SIDOR.filter((x) => x !== s).map((x) => `<li><a href="../${x.mapp}/">${x.namn}</a></li>`).join('')
  const sida = mall.replaceAll('%TITEL%', sakra(s.namn)).replaceAll('%OM%', sakra(s.om)).replaceAll('%MAPP%', s.mapp)
    .replace('%SOK%', sok).replace('%RUBRIK%', () => sakra(rubrik)).replace('%INNEHALL%', () => html).replace('%LANKAR%', () => lankar)
    .replaceAll('%ADRESS%', adress)
  mkdirSync(join(ut, s.mapp), { recursive: true })
  writeFileSync(join(ut, s.mapp, 'index.html'), sida)
}
