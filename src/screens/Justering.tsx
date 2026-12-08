import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { forening, justering } from '../data'
import { Bagar, Ikon, Knapp, Kort, Markning, Sidhuvud, useApp } from '../ui'
import { ease, t } from '../motion'

// När sista person justerat landar föreningens monogram som ett lacksigill i mässing.
function Sigill() {
  const lugn = useReducedMotion()
  return (
    <motion.div className="flex flex-col items-center py-6 text-center" role="status"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t('lugn')}>
      <motion.svg viewBox="0 0 120 120" className="size-40"
        initial={lugn ? { opacity: 0 } : { scale: 1.6, opacity: 0, rotate: -12 }}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ duration: 0.36, ease }}>
        <path d="M60 6c9 0 12 6 20 8s15 0 20 8 2 13 6 20 7 11 4 19-9 9-11 17 2 14-5 20-13 3-20 7-9 10-14 10-9-6-14-10-13-1-20-7-3-12-5-20-8-9-11-17 0-12 4-19 1-12 6-20 12-6 20-8 11-8 20-8Z" fill="var(--c-brass)" />
        <circle cx="60" cy="60" r="38" fill="none" stroke="var(--c-card)" strokeOpacity="0.55" strokeWidth="1.2" />
        <circle cx="60" cy="60" r="33" fill="none" stroke="var(--c-card)" strokeOpacity="0.35" strokeWidth="0.8" />
        <text x="60" y="61" textAnchor="middle" dominantBaseline="central" fontFamily="Source Serif 4, serif" fontWeight="600" fontSize="30" fill="#FFFFFF">{forening.monogram}</text>
      </motion.svg>
      <motion.p className="mt-6 font-serif text-h3 font-semibold" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={t('normal', { delay: 0.4 })}>
        Klart, protokollet är justerat
      </motion.p>
      <motion.p className="mt-2 max-w-[44ch] text-muted" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t('normal', { delay: 0.55 })}>
        Det ligger nu i Föreningens minne. Styrelsen har fått veta, och de tre besluten följs upp i Beslutsspåret.
      </motion.p>
    </motion.div>
  )
}

export function Justering() {
  const { ga } = useApp()
  const [lage, setLage] = useState<'las' | 'bankid' | 'klar'>('las')
  const signerare = justering.signerare.map((s) => (s.klar || lage !== 'klar' ? s : { ...s, klar: 'idag' }))

  return (
    <div>
      <Sidhuvud titel="Justera protokollet" tillbaka={() => ga('moten')} ingress={justering.mote} />

      <AnimatePresence mode="wait">
        {lage === 'klar' ? (
          <motion.div key="klar"><Kort ton="klar"><Sigill /></Kort></motion.div>
        ) : (
          <motion.div key="las" exit={{ opacity: 0 }} transition={t('normal')} className="space-y-4">
            <Kort>
              <h2 className="text-h4">Sammanfattning</h2>
              <p className="mt-2 text-muted">{justering.paragrafer} paragrafer. Styrelsen fattade tre beslut:</p>
              <ol className="mt-4 list-decimal space-y-2 pl-6">
                {justering.beslut.map((b) => <li key={b}>{b}</li>)}
              </ol>
              <div className="mt-4"><Knapp variant="lank" onClick={() => ga('minne')}>Läs hela protokollet</Knapp></div>
            </Kort>
            <Kort>
              <h2 className="text-h4">Signeringar</h2>
              <ul className="mt-3 border-t border-line">
                {signerare.map((s) => (
                  <li key={s.namn} className="flex flex-wrap items-center gap-3 border-b border-line py-3">
                    <span className="flex-1"><span className="font-bold">{s.namn}</span> <span className="text-muted">{s.roll.toLowerCase()}</span></span>
                    {s.klar ? <Markning ton="klar"><Ikon namn="klar" className="size-4" />Signerat {s.klar}</Markning> : <Markning ton="mässing">Väntar på dig</Markning>}
                  </li>
                ))}
              </ul>
            </Kort>
            <div className="rounded-[12px] border border-line bg-card p-6">
              <p className="text-muted">När du justerar går protokollet inte att ändra. Det signeras med BankID och sparas i arkivet.</p>
              <div className="mt-4"><Knapp variant="primar" onClick={() => setLage('bankid')}>Justera med BankID</Knapp></div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {lage === 'bankid' && (
          <motion.div className="fixed inset-0 z-50 flex items-end justify-center p-4 md:items-center" style={{ background: 'color-mix(in srgb, #1F2A2E 45%, transparent)' }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={t('normal')}>
            <motion.div role="dialog" aria-modal="true" aria-labelledby="bankid-titel" className="w-full max-w-md rounded-[12px] border border-line bg-card p-8 text-center"
              initial={{ y: 16 }} animate={{ y: 0 }} exit={{ y: 16 }} transition={t('lugn')}>
              <div className="flex justify-center"><Bagar className="size-20" rita /></div>
              <h2 id="bankid-titel" className="mt-4 text-h3">Öppna BankID-appen</h2>
              <p className="mt-2 text-muted">Du skriver under: "Jag justerar protokollet från styrelsemötet 17 november 2026 i Brf Linden."</p>
              <p className="mt-6 text-help text-muted">Prototyp: signeringen simuleras.</p>
              <div className="mt-3 flex flex-col gap-3">
                <Knapp variant="primar" full onClick={() => setLage('klar')}>Godkänn i BankID</Knapp>
                <Knapp variant="lank" onClick={() => setLage('las')}>Avbryt</Knapp>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
