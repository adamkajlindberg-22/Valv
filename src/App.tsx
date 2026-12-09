import { Suspense, lazy, useEffect, useRef } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { AppProvider, useApp } from './ui'
import { Meny, Skal } from './Shell'
import { t } from './motion'
import { Skelett } from './ui'
import { LoggaIn } from './screens/LoggaIn'
import { Idag } from './screens/Idag'
import { Arshjulet } from './screens/Arshjulet' // hjulet visas redan på Idag
import { arLive } from './live/lage'
import { forening } from './data'
import { startKlar } from './start'
const LiveApp = lazy(() => import('./live/LiveApp').then((m) => ({ default: m.LiveApp })))
const Moten = lazy(() => import('./screens/Moten').then((m) => ({ default: m.Moten })))
const Justering = lazy(() => import('./screens/Justering').then((m) => ({ default: m.Justering })))
const Minne = lazy(() => import('./screens/Minne').then((m) => ({ default: m.Minne })))
const Huset = lazy(() => import('./screens/Huset').then((m) => ({ default: m.Huset })))
const Ekonomi = lazy(() => import('./screens/Ekonomi').then((m) => ({ default: m.Ekonomi })))
const Medlemmar = lazy(() => import('./screens/Medlemmar').then((m) => ({ default: m.Medlemmar })))
const Designsystem = lazy(() => import('./screens/Designsystem').then((m) => ({ default: m.Designsystem })))
const Arenden = lazy(() => import('./screens/Arenden').then((m) => ({ default: m.Arenden })))
const Registret = lazy(() => import('./screens/Registret').then((m) => ({ default: m.Registret })))
const Kopplingar = lazy(() => import('./screens/Kopplingar').then((m) => ({ default: m.Kopplingar })))
const Stamman = lazy(() => import('./screens/Stamman').then((m) => ({ default: m.Stamman })))
const Arsredovisning = lazy(() => import('./screens/Arsredovisning').then((m) => ({ default: m.Arsredovisning })))
const Lamna = lazy(() => import('./screens/Lamna').then((m) => ({ default: m.Lamna })))
const AvtalSida = lazy(() => import('./screens/Avtal').then((m) => ({ default: m.AvtalSida })))
const KomIgang = lazy(() => import('./screens/KomIgang').then((m) => ({ default: m.KomIgang })))
const Brevet = lazy(() => import('./screens/Brevet').then((m) => ({ default: m.Brevet })))
const Forsaljning = lazy(() => import('./screens/Forsaljning').then((m) => ({ default: m.Forsaljning })))
const Offerter = lazy(() => import('./screens/Offerter').then((m) => ({ default: m.Offerter })))
const Profil = lazy(() => import('./screens/Profil').then((m) => ({ default: m.Profil })))

function Sida({ id }: { id: string }) {
  switch (id) {
    case 'idag': return <Idag />
    case 'moten': return <Moten />
    case 'justering': return <Justering />
    case 'minne': return <Minne />
    case 'fraga': return <Minne fokus />
    case 'huset': return <Huset />
    case 'ekonomi': return <Ekonomi />
    case 'medlemmar': return <Medlemmar />
    case 'arshjulet': return <Arshjulet />
    case 'meny': return <Meny />
    case 'designsystem': return <Designsystem />
    case 'arenden': return <Arenden />
    case 'profil': return <Profil />
    case 'registret': return <Registret />
    case 'kopplingar': return <Kopplingar />
    case 'stamman': return <Stamman />
    case 'arsredovisning': return <Arsredovisning />
    case 'avtal': return <AvtalSida />
    case 'kom-igang': return <KomIgang />
    case 'brevet': return <Brevet />
    case 'forsaljning': return <Forsaljning />
    case 'offerter': return <Offerter />
    default: return <Idag />
  }
}

// Vid sidbyte flyttas fokus till sidans rubrik, så att skärmläsare säger var man hamnat.
function FokusVidSidbyte({ sida }: { sida: string }) {
  const forsta = useRef(true)
  useEffect(() => {
    if (forsta.current) { forsta.current = false; return }
    const id = setTimeout(() => {
      const h1 = document.querySelector<HTMLElement>('#innehall h1')
      if (!h1) return
      h1.setAttribute('tabindex', '-1')
      h1.focus({ preventScroll: true })
    }, 400)
    return () => clearTimeout(id)
  }, [sida])
  return null
}

function Innehall() {
  const { sida } = useApp()
  // Med ett Supabase-projekt kopplat visas den riktiga appen i stället för prototypen.
  if (arLive) return <Suspense fallback={null}><LiveApp /></Suspense>
  if (sida === 'logga-in') return <LoggaIn />
  // Medlemmarnas formulär står för sig, utan styrelsens meny.
  if (sida === 'lamna') return <Suspense fallback={null}><Lamna foreningNamn={forening.namn} jour={{ visas: '021-12 34 56', tel: '+4621123456' }} /></Suspense>
  return (
    <Skal>
      <AnimatePresence mode="wait">
        <motion.div key={sida} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: t('normal') }} exit={{ opacity: 0, transition: t('snabb') }}>
          <Suspense fallback={<Skelett rader={4} />}><Sida id={sida} /></Suspense>
        </motion.div>
      </AnimatePresence>
      <FokusVidSidbyte sida={sida} />
    </Skal>
  )
}

export default function App() {
  // Den riktiga appen tar bort startbilden själv, när den vet om någon är inloggad.
  useEffect(() => { if (!arLive) startKlar() }, [])
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <button onClick={() => { const m = document.getElementById('innehall'); m?.focus(); m?.scrollIntoView() }}
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-card focus:p-3">Hoppa till innehållet</button>
        <Innehall />
      </AppProvider>
    </MotionConfig>
  )
}
