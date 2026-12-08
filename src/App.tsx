import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { AppProvider, useApp } from './ui'
import { Meny, Skal } from './Shell'
import { t } from './motion'
import { LoggaIn } from './screens/LoggaIn'
import { Idag } from './screens/Idag'
import { Moten } from './screens/Moten'
import { Justering } from './screens/Justering'
import { Minne } from './screens/Minne'
import { Huset } from './screens/Huset'
import { Ekonomi } from './screens/Ekonomi'
import { Medlemmar } from './screens/Medlemmar'
import { Arshjulet } from './screens/Arshjulet'
import { Designsystem } from './screens/Designsystem'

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
    default: return <Idag />
  }
}

function Innehall() {
  const { sida } = useApp()
  if (sida === 'logga-in') return <LoggaIn />
  return (
    <Skal>
      <AnimatePresence mode="wait">
        <motion.div key={sida} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={t('lugn')}>
          <Sida id={sida} />
        </motion.div>
      </AnimatePresence>
    </Skal>
  )
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <a href="#innehall" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-card focus:p-3">Hoppa till innehållet</a>
        <Innehall />
      </AppProvider>
    </MotionConfig>
  )
}
