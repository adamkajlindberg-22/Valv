// Delar som bara prototypen använder. De rör sig med biblioteket motion, som den riktiga appen klarar sig utan.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, animate, motion, useInView, useReducedMotion } from 'motion/react'
import { t, tempo, ease } from './motion'
import { Ikon, Knapp, useApp, useFokusfalla } from './ui'

/* ---------- Bågarna i loggan, när de ritas fram eller öppnas ---------- */
export function Bagar({ className = 'size-10', rita = false, oppna = false, linje = 1.6 }: { className?: string; rita?: boolean; oppna?: boolean; linje?: number }) {
  const lugn = useReducedMotion()
  const bage = (d: string, fordrojning: number, riktning: number) => (
    <motion.path
      d={d}
      fill="none"
      stroke="var(--c-brass)"
      strokeWidth={linje}
      strokeLinecap="round"
      initial={rita && !lugn ? { pathLength: 0 } : false}
      animate={{ pathLength: 1, y: oppna && !lugn ? riktning * 10 : 0, opacity: oppna ? 0 : 1 }}
      transition={oppna ? t('lugn') : { duration: tempo.lugn, ease, delay: fordrojning }}
    />
  )
  return (
    <svg viewBox="6 6 36 36" className={className} aria-hidden="true">
      {bage('M30.13 10.86A8 8 0 1 0 24 24', 0, -1)}
      {bage('M24 24A8 8 0 1 1 17.87 37.14', 0.35, 1)}
    </svg>
  )
}

/* ---------- Siffror räknar upp på en halv sekund första gången de visas ---------- */
export function Raknare({ varde, format = (n: number) => Math.round(n).toLocaleString('sv-SE') }: { varde: number; format?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const synlig = useInView(ref, { once: true })
  const lugn = useReducedMotion()
  const [n, setN] = useState(lugn ? varde : 0)
  useEffect(() => {
    if (!synlig || lugn) { setN(varde); return }
    const c = animate(0, varde, { duration: tempo.lugn, ease, onUpdate: setN })
    return () => c.stop()
  }, [synlig, varde, lugn])
  return <span ref={ref} className="tabular-nums">{format(n)}</span>
}

/* ---------- Dialog: fokus flyttas in, stannar inne, Escape stänger, fokus går tillbaka ---------- */
export function Dialog({ oppen, stang, titelId, children, bred = false }: { oppen: boolean; stang: () => void; titelId: string; children: ReactNode; bred?: boolean }) {
  const ruta = useRef<HTMLDivElement>(null)
  useFokusfalla(ruta, oppen, stang)
  return (
    <AnimatePresence>
      {oppen && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center p-4 md:items-center" style={{ background: 'var(--c-sloja)' }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={t('normal')} onClick={stang}>
          <motion.div ref={ruta} role="dialog" aria-modal="true" aria-labelledby={titelId} tabIndex={-1} onClick={(e) => e.stopPropagation()}
            initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 16, opacity: 0 }} transition={t('lugn')}
            className={`max-h-[calc(100dvh-2rem)] w-full overflow-y-auto rounded-card border border-line bg-card p-5 sm:p-6 md:p-8 ${bred ? 'max-w-xl' : 'max-w-md'}`}>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ---------- Källor: varje svar visar var det kommer ifrån, och vad som faktiskt står där ---------- */
export function Kallor({ kallor, rubrik = 'Källor' }: { kallor: { namn: string; utdrag?: string }[]; rubrik?: string }) {
  const [oppen, setOppen] = useState<string | null>(null)
  return (
    <div>
      <p className="mb-2 font-bold">{rubrik}</p>
      <ul className="space-y-2">
        {kallor.map((k) => (
          <li key={k.namn}>
            {k.utdrag ? (
              <>
                <button onClick={() => setOppen(oppen === k.namn ? null : k.namn)} aria-expanded={oppen === k.namn}
                  className="flex min-h-12 w-full flex-wrap items-start gap-x-2 gap-y-1 py-2 text-left">
                  <span className="flex min-w-0 flex-[1_1_10rem] items-start gap-2">
                    <Ikon namn="dokument" className="mt-0.5 size-5 shrink-0 text-brass" />
                    <span className="min-w-0 underline decoration-brass decoration-1 underline-offset-4">{k.namn}</span>
                  </span>
                  <span className="ml-7 shrink-0 text-help text-muted">{oppen === k.namn ? 'Dölj stycket' : 'Visa stycket'}</span>
                </button>
                <AnimatePresence initial={false}>
                  {oppen === k.namn && (
                    <motion.blockquote initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={t('normal')}
                      className="overflow-hidden">
                      <p className="mb-2 ml-7 border-l-2 border-brass bg-brass-soft px-4 py-3 font-serif">”{k.utdrag}”</p>
                    </motion.blockquote>
                  )}
                </AnimatePresence>
              </>
            ) : (
              <span className="flex items-start gap-2 py-2"><Ikon namn="dokument" className="mt-0.5 size-5 shrink-0 text-brass" />{k.namn}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function RingOss({ oppen, stang }: { oppen: boolean; stang: () => void }) {
  const { meddela } = useApp()
  return (
    <Dialog oppen={oppen} stang={stang} titelId="ring-titel">
      <h2 id="ring-titel" className="text-h3">Ring oss</h2>
      <p className="mt-3">En människa på Styrsam svarar vardagar 8–18. Vi hjälper dig med allt i appen och med frågor om styrelsearbetet.</p>
      <p className="mt-6 font-serif text-h3 tabular-nums">Numret läggs in före lansering</p>
      <p className="mt-2 text-help text-muted">I prototypen finns inget riktigt nummer. Du kan också be oss ringa upp dig.</p>
      <div className="mt-8 flex flex-col gap-3">
        <Knapp variant="primar" full onClick={() => { stang(); meddela('Tack. Vi ringer upp dig inom en timme på numret i din profil. I prototypen ringer ingen.') }}>Be oss ringa upp mig</Knapp>
        <Knapp variant="lank" onClick={stang}>Stäng</Knapp>
      </div>
    </Dialog>
  )
}
