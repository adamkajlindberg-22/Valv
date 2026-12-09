import { useState } from 'react'
import { motion } from 'motion/react'
import { kopplingar, type Koppling } from '../data'
import { Etikett, Knapp, Markning, Sidhuvud, useApp } from '../ui'
import { kort, lista } from '../motion'

const statusText: Record<Koppling['status'], { text: string; ton: 'klar' | 'neutral' | 'mässing' }> = {
  pa: { text: 'På', ton: 'klar' },
  kan: { text: 'Kan slås på', ton: 'neutral' },
  snart: { text: 'Kommer 2027', ton: 'mässing' },
}

// Var Styrsam hämtar uppgifter ifrån. Styrsam läser, men flyttar aldrig pengar och ändrar inget hos någon annan.
export function Kopplingar() {
  const { ga, meddela } = useApp()
  const [pa, setPa] = useState<string[]>([])
  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Kopplingar"
        ingress="Det Styrsam hämtar från andra, så att ni slipper skriva in det. Styrsam läser uppgifter men flyttar aldrig pengar och ändrar inget hos banken eller förvaltaren." />
      <motion.ul variants={lista} initial="dold" animate="synlig" className="border-t border-line">
        {kopplingar.map((k) => {
          const status = pa.includes(k.id) ? statusText.pa : statusText[k.status]
          return (
            <motion.li key={k.id} variants={kort} className="border-b border-line py-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-serif text-h4 font-semibold">{k.namn}</span>
                <Markning ton={status.ton}>{status.text}</Markning>
              </div>
              <p className="mt-1">{k.ger}</p>
              <p className="mt-1 text-help text-muted">{k.detalj}</p>
              {k.id === 'kivra' && !pa.includes(k.id) && (
                <div className="mt-3">
                  <Knapp onClick={() => { setPa((p) => [...p, k.id]); meddela('Digital brevlåda är på. Medlemmar som har en får nästa brev där, övriga får papper som vanligt.', () => setPa((p) => p.filter((x) => x !== k.id))) }}>Slå på</Knapp>
                </div>
              )}
            </motion.li>
          )
        })}
      </motion.ul>
      <div className="mt-6"><Etikett>Lösenord och nycklar till kopplingarna sparas krypterat och visas aldrig för någon.</Etikett></div>
    </div>
  )
}
