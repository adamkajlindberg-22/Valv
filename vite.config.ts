import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { copyFileSync, createReadStream, existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { hamtaForst } from './scripts/hamta-forst.ts'
import { WEBBLASARE } from './scripts/webblasare.ts'

// Säkerhetspolicy för sidan (CSP). Skript får bara komma från Styrsams egen adress, och appen får bara
// prata med den egna databasen. Stilar tillåts inline eftersom animationerna sätter dem direkt på elementen.
// Policyn skrivs bara in i bygget, inte i utvecklingsservern, som själv lägger in skript i sidan.
function sakerhetspolicy(mode: string): Plugin {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  let databas = ''
  try { databas = env.VITE_SUPABASE_URL ? new URL(env.VITE_SUPABASE_URL).origin : '' } catch { databas = '' }
  const ws = databas.replace(/^https:/, 'wss:')
  const regler = [
    "default-src 'self'",
    // 'wasm-unsafe-eval' behövs för att läsa av fakturor i webbläsaren (Tesseract är WebAssembly). Det tillåter
    // inte eval eller skript från andra adresser.
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${databas ? ' ' + databas : ''}`,
    "font-src 'self'",
    `connect-src 'self'${databas ? ` ${databas} ${ws}` : ''}`,
    "worker-src 'self' blob:",
    // Längden på en uppladdad inspelning läses i webbläsaren, från filen på den egna datorn.
    "media-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
  return {
    name: 'styrsam-sakerhetspolicy',
    apply: 'build',
    transformIndexHtml: (html) => html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${regler}" />`),
  }
}

// Filerna som läser text ur foton (Tesseract) ligger under avlas/ på Styrsams egen adress, så att inget hämtas
// från någon annan. De kopieras ur node_modules vid bygget och hämtas av webbläsaren först när en faktura läses av.
const AVLAS_FILER: [string, string][] = [
  ['worker.min.js', 'tesseract.js/dist/worker.min.js'],
  ['karna/tesseract-core-lstm.wasm.js', 'tesseract.js-core/tesseract-core-lstm.wasm.js'],
  ['karna/tesseract-core-simd-lstm.wasm.js', 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js'],
  ['karna/tesseract-core-relaxedsimd-lstm.wasm.js', 'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js'],
  ['sprak/swe.traineddata.gz', '@tesseract.js-data/swe/4.0.0_best_int/swe.traineddata.gz'],
]
function avlasFiler(mode: string): Plugin {
  const kalla = (vag: string) => resolve('node_modules', vag)
  let ut = ''
  return {
    name: 'styrsam-avlas-filer',
    configResolved(c) { ut = resolve(c.root, c.build.outDir) },
    // I utvecklingsservern lämnas filerna direkt ur node_modules.
    configureServer(server) {
      server.middlewares.use((req, res, nasta) => {
        const traff = AVLAS_FILER.find(([namn]) => req.url?.split('?')[0].endsWith('/avlas/' + namn))
        if (!traff || !existsSync(kalla(traff[1]))) return nasta()
        res.setHeader('Content-Type', traff[0].endsWith('.js') ? 'text/javascript' : 'application/octet-stream')
        createReadStream(kalla(traff[1])).pipe(res)
      })
    },
    writeBundle() {
      if (mode !== 'live') return
      for (const [namn, vag] of AVLAS_FILER) {
        const mal = join(ut, 'avlas', namn)
        mkdirSync(dirname(mal), { recursive: true })
        copyFileSync(kalla(vag), mal)
      }
    },
  }
}

// base './' så att bygget fungerar från vilken sökväg som helst (även som artifact)
export default defineConfig(({ mode }) => ({
  base: './',
  build: { target: WEBBLASARE },
  // Appen lyssnar inte i realtid. Den delen av Supabase byts mot en tom, så att mindre behöver hämtas.
  resolve: { alias: { '@supabase/realtime-js': resolve('src/live/utan-realtid.ts') } },
  plugins: [react(), tailwindcss(), sakerhetspolicy(mode), avlasFiler(mode), hamtaForst(!!loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL)],
}))
