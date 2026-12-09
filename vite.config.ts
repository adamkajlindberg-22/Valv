import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'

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
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${databas ? ' ' + databas : ''}`,
    "font-src 'self'",
    `connect-src 'self'${databas ? ` ${databas} ${ws}` : ''}`,
    "worker-src 'self' blob:",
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

// base './' så att bygget fungerar från vilken sökväg som helst (även som artifact)
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), tailwindcss(), sakerhetspolicy(mode)],
}))
