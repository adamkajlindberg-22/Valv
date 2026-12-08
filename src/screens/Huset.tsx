import { motion } from 'motion/react'
import { forening, IDAG, underhall } from '../data'
import { Etikett, Ikon, Markning, Raknare, Sidhuvud } from '../ui'
import { kort, lista } from '../motion'

const mkr = (n: number) => n.toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' mkr'

// Underhållsplanen år för år som en lugn tidslinje.
export function Huset() {
  const ar = IDAG.getFullYear()
  const kommande = underhall.filter((u) => !u.klart)
  const tioAr = kommande.filter((u) => u.ar <= ar + 10).reduce((s, u) => s + u.kostnad, 0)
  const storst = Math.max(...underhall.map((u) => u.kostnad))
  return (
    <div>
      <Sidhuvud titel="Huset" ingress={`${forening.adress}. Byggt ${forening.byggar}, ${forening.lagenheter} lägenheter. Underhållsplanen läses in från PDF och visas år för år.`} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-[12px] border border-line bg-card p-6">
          <Etikett>Planerat de kommande tio åren</Etikett>
          <p className="mt-1 font-serif text-h1 font-semibold"><Raknare varde={tioAr} format={(n) => mkr(n)} /></p>
        </div>
        <div className="rounded-[12px] border border-line bg-card p-6">
          <Etikett>Största posten</Etikett>
          <p className="mt-1 font-serif text-h3 font-semibold">Stambyte 2029</p>
          <p className="mt-1 text-muted">14,2 mkr. Inget beslut ännu.</p>
        </div>
      </div>

      <motion.ol variants={lista} initial="dold" animate="synlig" className="relative mt-10 space-y-0 pl-10">
        <span className="absolute bottom-2 left-[15px] top-2 w-px bg-line" aria-hidden="true" />
        {underhall.map((u) => {
          const nu = !u.klart && u.ar === Math.min(...kommande.map((k) => k.ar))
          return (
            <motion.li key={u.namn} variants={kort} className="relative pb-8">
              <span className={`absolute -left-10 top-1 flex size-8 items-center justify-center rounded-full border ${u.klart ? 'border-ok bg-ok-soft text-ok' : nu ? 'border-brass bg-brass-soft' : 'border-line bg-card'}`} aria-hidden="true">
                {u.klart ? <Ikon namn="klar" className="size-4" /> : <span className="size-2 rounded-full bg-brass" />}
              </span>
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <span className="w-14 font-serif text-h4 font-semibold tabular-nums">{u.ar}</span>
                <span className="flex-1">{u.namn}</span>
                <span className="tabular-nums text-muted">{mkr(u.kostnad)}</span>
              </div>
              <div className="ml-[4.5rem] mt-2 h-1.5 rounded-full bg-line" aria-hidden="true">
                <div className={`h-full rounded-full ${u.klart ? 'bg-ok' : 'bg-brass'}`} style={{ width: `${Math.max(2, (u.kostnad / storst) * 100)}%` }} />
              </div>
              <div className="ml-[4.5rem] mt-2">
                {u.klart ? <Markning ton="klar">Genomfört</Markning> : nu ? <Markning ton="mässing">Nästa åtgärd</Markning> : <Markning>Planerat</Markning>}
              </div>
            </motion.li>
          )
        })}
      </motion.ol>
      <Etikett>Belopp i miljoner kronor enligt underhållsplanen 2024–2073. I version 2 blir planen levande med komponentlista för K3.</Etikett>
    </div>
  )
}
