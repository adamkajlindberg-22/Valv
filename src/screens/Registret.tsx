import { useState } from 'react'
import { motion } from 'motion/react'
import { registerkontroller } from '../data'
import { Etikett, Ikon, Knapp, Kort, Sidhuvud, useApp, angraTid } from '../ui'
import { kort, lista, t } from '../motion'
import { Lage } from '../Shell'

// Bostadsrättsregistret: varje förening ska lämna sina uppgifter till Lantmäteriet. Styrsam förbereder, styrelsen lämnar in.
export function Registret() {
  const { ga, meddela } = useApp()
  const [skickat, setSkickat] = useState(false)
  const klara = registerkontroller.reduce((s, k) => s + k.klara, 0)
  const alla = registerkontroller.reduce((s, k) => s + k.av, 0)
  const andel = Math.round((klara / alla) * 100)

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('medlemmar')} titel="Bostadsrättsregistret"
        ingress="Varje bostadsrättsförening ska lämna uppgifter om lägenheter och ägare till Lantmäteriets nya register. Styrsam har gått igenom ert register och hittat det som behöver rättas innan dess." />
      <div className="-mt-4 mb-8"><Lage /></div>

      <Kort>
        <div className="flex items-center gap-6">
          <svg viewBox="0 0 48 48" className="size-20 shrink-0 -rotate-90" aria-hidden="true">
            <circle cx="24" cy="24" r="20" fill="none" stroke="var(--c-line)" strokeWidth="4" />
            <motion.circle cx="24" cy="24" r="20" fill="none" stroke="var(--c-ok)" strokeWidth="4" strokeLinecap="round"
              initial={{ pathLength: 0 }} animate={{ pathLength: andel / 100 }} transition={t('lugn', { delay: 0.1 })} />
          </svg>
          <div>
            <p className="font-serif text-h2 font-semibold tabular-nums">{andel} % klart</p>
            <p className="text-muted">{alla - klara} uppgifter behöver rättas. {skickat ? 'Frågorna är skickade. Svaren samlas här.' : 'Styrsam har skrivit frågorna till dem som berörs. De går iväg när du skickar dem.'}</p>
          </div>
        </div>
      </Kort>

      <motion.ul variants={lista} initial="dold" animate="synlig" className="mt-6 space-y-3">
        {registerkontroller.map((k) => (
          <motion.li key={k.id} variants={kort} className="rounded-[12px] border border-line bg-card p-5">
            <p className="flex items-start gap-3">
              <Ikon namn={k.klara === k.av ? 'klar' : 'varning'} className={`mt-0.5 size-5 shrink-0 ${k.klara === k.av ? 'text-ok' : 'text-brass'}`} />
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{k.namn}</span>
                <span className="block text-help text-muted tabular-nums">{k.klara} av {k.av} stämmer</span>
              </span>
            </p>
            <p className="mt-3 pl-8">{k.avvikelse}</p>
            <p className="mt-1 pl-8 text-muted">{k.atgard}</p>
          </motion.li>
        ))}
      </motion.ul>

      <div className="mt-6">
        {skickat ? (
          <Kort ton="klar">
            <p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Frågorna är skickade</p>
            <p className="mt-1">Svaren samlas här, och Styrsam säger till när allt stämmer. Då har ni allt klart att lämna in själva i Lantmäteriets e-tjänst, eller via förvaltaren.</p>
          </Kort>
        ) : (
          <Knapp variant="primar" onClick={() => { setSkickat(true); meddela(`Mejlet till kommunen och breven till ägarna går iväg om ${angraTid()}. Till dess kan du ångra.`, () => setSkickat(false)) }}>
            Skicka frågorna till de berörda
          </Knapp>
        )}
      </div>
      <div className="mt-6"><Etikett>Lantmäteriet bestämmer när registret öppnar och när uppgifterna senast ska vara inne. Styrsam kontrollerar och förbereder. Själva inlämningen gör styrelsen i Lantmäteriets e-tjänst, eller förvaltaren.</Etikett></div>
    </div>
  )
}
