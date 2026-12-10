import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { PRISER, inklMoms } from './src/pris'

// Hemsidan på roten: en stilla sida utan egen kod, byggd med samma färger och typsnitt som appen.
// Priserna hämtas ur src/pris.ts och kontaktuppgifterna ur samma variabler som appen, så att de aldrig skiljer sig.

const kr = (n: number) => n.toLocaleString('sv-SE').replace(/ | /g, ' ') + ' kr'
const ren = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function innehall(mode: string): Plugin {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const tel = (env.VITE_KONTAKT_TELEFON ?? '').trim()
  const epost = (env.VITE_KONTAKT_EPOST ?? '').trim()
  const tider = (env.VITE_KONTAKT_TIDER ?? '').trim()
  const priser = PRISER.map((p) => `
            <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line py-3">
              <dt>${ren(p.text)}</dt>
              <dd class="m-0 text-right">
                <span class="block font-bold tabular-nums">${kr(inklMoms(p.exklMoms))} om året</span>
                <span class="block text-help text-muted tabular-nums">${kr(p.exklMoms)} utan moms</span>
              </dd>
            </div>`).join('')
  const rader = [
    tel && `<p class="mt-3">Telefon: <a class="hs-lank" href="tel:${ren(tel.replace(/[^0-9+]/g, ''))}">${ren(tel)}</a>${tider ? `, ${ren(tider)}` : ''}</p>`,
    epost && `<p class="mt-3">E-post: <a class="hs-lank" href="mailto:${ren(epost)}">${ren(epost)}</a></p>`,
  ].filter(Boolean).join('\n          ')
  const kontakt = rader || '<p class="mt-3">Telefonnummer och e-postadress står här före lansering.</p>'
  return {
    name: 'styrsam-hemsida',
    transformIndexHtml: (html) => html.replace('<!--PRISER-->', priser).replace('<!--KONTAKT-->', kontakt),
  }
}

// Samma säkerhetspolicy som appen, men hemsidan pratar inte med någon databas.
function sakerhetspolicy(): Plugin {
  const regler = ["default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:", "font-src 'self'",
    "connect-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'"].join('; ')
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
  build: { outDir: '../dist-hemsida', emptyOutDir: true },
  plugins: [tailwindcss(), innehall(mode), sakerhetspolicy()],
}))
