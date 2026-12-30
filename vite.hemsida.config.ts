import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { PRISER, inklMoms } from './src/pris'
import { hamtaForst } from './scripts/hamta-forst.ts'
import { WEBBLASARE } from './scripts/webblasare.ts'

// Hemsidan på roten, med samma färger och typsnitt som appen. Huset ritas av hemsida/resa.ts
// och filmerna sköts av hemsida/film.ts. Utan skript eller med minskade rörelser står allt stilla och går att läsa.
// Priserna hämtas ur src/pris.ts och kontaktuppgifterna ur samma variabler som appen, så att de aldrig skiljer sig.

const kr = (n: number) => n.toLocaleString('sv-SE').replace(/ | /g, ' ') + ' kr'
const ren = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function innehall(mode: string): Plugin {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const tel = (env.VITE_KONTAKT_TELEFON ?? '').trim()
  const epost = (env.VITE_KONTAKT_EPOST ?? '').trim()
  const tider = (env.VITE_KONTAKT_TIDER ?? '').trim()
  // Hemsidans fulla adress, för förhandsbilden när länken delas. Byts till styrsam.se när domänen är kopplad.
  const adress = ((env.VITE_SIDANS_ADRESS ?? '').trim() || 'https://adamkajlindberg-22.github.io/Valv/').replace(/\/?$/, '/')
  const priser = PRISER.map((p) => `
            <div>
              <dt>${ren(p.text)}</dt>
              <dd>
                <span class="hs-pris">${kr(inklMoms(p.exklMoms))}<small> om året</small></span>
                <span class="block text-help text-muted tabular-nums">${kr(p.exklMoms)} utan moms</span>
              </dd>
            </div>`).join('')
  const rader = [
    tel && `<p class="mt-3">Telefon: <a class="hs-lank-ljus" href="tel:${ren(tel.replace(/[^0-9+]/g, ''))}">${ren(tel)}</a>${tider ? `, ${ren(tider)}` : ''}</p>`,
    epost && `<p class="mt-3">E-post: <a class="hs-lank-ljus" href="mailto:${ren(epost)}">${ren(epost)}</a></p>`,
  ].filter(Boolean).join('\n          ')
  const kontakt = rader
  // Fakta för sökmotorerna: vad Styrsam är och vad det kostar. Samma priser som på sidan, och inget som inte står där.
  const inkl = PRISER.map((p) => inklMoms(p.exklMoms))
  const fakta = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Styrsam', url: adress, image: `${adress}delning.jpg`, inLanguage: 'sv',
    description: 'Fakturor, möten, protokoll, ärenden och dokument på ett ställe, för styrelsen i bostadsrättsföreningen.',
    applicationCategory: 'BusinessApplication', operatingSystem: 'Alla, i webbläsaren', audience: { '@type': 'Audience', audienceType: 'Styrelser i bostadsrättsföreningar' },
    offers: { '@type': 'AggregateOffer', priceCurrency: 'SEK', lowPrice: Math.min(...inkl), highPrice: Math.max(...inkl), offerCount: inkl.length },
  }).replace(/</g, '\\u003c')
  return {
    name: 'styrsam-hemsida',
    transformIndexHtml: (html) => html.replace('<!--FAKTA-->', `<script type="application/ld+json">${fakta}</script>`).replace('<!--PRISER-->', priser).replace('<!--FRANPRIS-->', kr(inklMoms(PRISER[0].exklMoms))).replace('<!--KONTAKT-->', kontakt).replaceAll('%ADRESS%', ren(adress)),
  }
}

// Samma säkerhetspolicy som appen. Hemsidan pratar bara med databasen för anmälan från Kom igång.
function sakerhetspolicy(mode: string): Plugin {
  const db = (loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL ?? '').trim().replace(/\/$/, '')
  const regler = ["default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:", "font-src 'self'",
    `connect-src 'self'${db ? ' ' + db : ''}`, "object-src 'none'", "base-uri 'self'", "form-action 'self'"].join('; ')
  return {
    name: 'styrsam-hemsida-sakerhetspolicy',
    apply: 'build',
    transformIndexHtml: (html) => html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${regler}" />`),
  }
}

export default defineConfig(({ mode }) => ({
  root: 'hemsida',
  base: './',
  publicDir: '../public',
  envDir: '..',
  // Samma webbläsare som appen, se vite.config.ts.
  build: { outDir: '../dist-hemsida', emptyOutDir: true, target: WEBBLASARE },
  plugins: [tailwindcss(), innehall(mode), sakerhetspolicy(mode), hamtaForst()],
}))
