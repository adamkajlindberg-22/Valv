import { Suspense, lazy, useEffect } from 'react'
import { MotionConfig } from 'motion/react'
import { AppProvider, useApp } from './ui'
import { arLive } from './live/lage'
import { glomMissade, useOmgang } from './live/nat'
import { startKlar } from './start'
const LiveApp = lazy(() => import('./live/LiveApp').then((m) => ({ default: m.LiveApp })))
const Prototyp = lazy(() => import('./Prototyp'))
// Visningsläget hämtas samtidigt med appen, inte efter den.
if (arLive && new URLSearchParams(location.search).has('visning')) { void import('./live/visning/Visning').catch(() => {}); void import('./live/visning/server').catch(() => {}) }

// Den riktiga appen öppnas aldrig inuti en annan sida. Då kan ingen lägga en osynlig sida ovanpå
// knapparna och lura någon att attestera. Prototypen får visas i en ram.
const iRam = (() => { try { return window.top !== window.self } catch { return true } })()

function IRam() {
  useEffect(() => { startKlar() }, [])
  return (
    <main className="mx-auto max-w-prose p-8">
      <h1 className="font-serif text-2xl">Styrsam öppnas i ett eget fönster</h1>
      <p className="mt-4">Av säkerhetsskäl går Styrsam inte att använda inuti en annan sida.</p>
      <p className="mt-6"><a className="underline" href={window.location.href} target="_top" rel="noopener">Öppna Styrsam</a></p>
    </main>
  )
}

function Innehall() {
  const { sida } = useApp()
  const omgang = useOmgang()
  useEffect(glomMissade, [sida])
  // Med ett Supabase-projekt kopplat visas den riktiga appen i stället för prototypen.
  if (arLive && iRam) return <IRam />
  if (arLive) return <Suspense fallback={null}><LiveApp key={omgang} /></Suspense>
  return <Suspense fallback={null}><Prototyp /></Suspense>
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <button onClick={() => { const m = document.getElementById('innehall'); m?.focus(); m?.scrollIntoView() }}
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-knapp focus:bg-card focus:p-3">Hoppa till innehållet</button>
        <Innehall />
      </AppProvider>
    </MotionConfig>
  )
}
