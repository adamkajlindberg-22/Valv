import { motion } from 'motion/react'
import { avtalLista, dagarTill, forening, IDAG, underhall } from '../data'
import { Etikett, Ikon, Lankkort, Markning, Sidhuvud, useApp } from '../ui'
import { Raknare } from '../prototypdelar'
import { kort, lista } from '../motion'
import { Lage } from '../Shell'

const mkr = (n: number) => n.toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' mkr'

// Underhållsplanen år för år som en lugn tidslinje.
export function Huset() {
  const { ga } = useApp()
  const forst = avtalLista.filter((a) => a.sagUppSenast).sort((a, b) => +a.sagUppSenast! - +b.sagUppSenast!)[0]
  const ar = IDAG.getFullYear()
  const kommande = underhall.filter((u) => !u.klart)
  const tioAr = kommande.filter((u) => u.ar <= ar + 10).reduce((s, u) => s + u.kostnad, 0)
  const storst = Math.max(...underhall.map((u) => u.kostnad))
  return (
    <div>
      <Sidhuvud titel="Huset" ingress={`${forening.adress}. Byggt ${forening.byggar}, ${forening.lagenheter} lägenheter. Underhållsplanen läses in från PDF och visas år för år.`} />
      <div className="-mt-4 mb-8"><Lage /></div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-card border border-line bg-card p-5 sm:p-6">
          <Etikett>Planerat de kommande tio åren</Etikett>
          <p className="mt-1 font-serif text-h1 font-semibold"><Raknare varde={tioAr} format={(n) => mkr(n)} /></p>
        </div>
        <div className="rounded-card border border-line bg-card p-5 sm:p-6">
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
                <span className="min-w-0 flex-1">{u.namn}</span>
                <span className="tabular-nums text-muted">{mkr(u.kostnad)}</span>
              </div>
              <div className="ml-[4.5rem] mt-2 h-1.5 rounded-full bg-line" aria-hidden="true">
                <div className={`h-full rounded-knapp ${u.klart ? 'bg-ok' : 'bg-brass'}`} style={{ width: `${Math.max(2, (u.kostnad / storst) * 100)}%` }} />
              </div>
              <div className="ml-[4.5rem] mt-2">
                {u.klart ? <Markning ton="klar">Genomfört</Markning> : nu ? <Markning ton="mässing">Nästa åtgärd</Markning> : <Markning>Planerat</Markning>}
              </div>
            </motion.li>
          )
        })}
      </motion.ol>
      <Etikett>Belopp i miljoner kronor enligt underhållsplanen 2024–2073. Husets delar och deras avskrivning finns under Årsredovisningen.</Etikett>

      <div className="mt-10 grid gap-3 sm:grid-cols-2">
        <Lankkort ikon="dokument" titel="Avtalen" text={`${avtalLista.length} avtal. Nästa sista dag att säga upp ett avtal är om ${dagarTill(forst.sagUppSenast!)} dagar.`} onClick={() => ga('avtal')} />
        <Lankkort ikon="procent" titel="Husets delar" text="Komponenterna för K3 och vad de skrivs av med varje år." onClick={() => ga('arsredovisning')} />
      </div>
    </div>
  )
}
