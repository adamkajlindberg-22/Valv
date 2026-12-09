import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { datumText, nastaMote, protokollUtkast, styrelse, tid, veckodag } from '../data'
import { Etikett, Ikon, Knapp, Kort, Lankkort, Markning, Sidhuvud, rulla, useApp } from '../ui'
import { t } from '../motion'
import { Lage, Planerat } from '../Shell'

// Protokollet skrivs fram stycke för stycke med en tunn mässingsmarkör.
function Utkast({ klart }: { klart: () => void }) {
  const lugn = useReducedMotion()
  const allText = protokollUtkast.map((s) => s.text)
  const [stycke, setStycke] = useState(lugn ? protokollUtkast.length : 0)
  const [tecken, setTecken] = useState(0)

  useEffect(() => {
    if (stycke >= protokollUtkast.length) { klart(); return }
    const text = allText[stycke]
    if (tecken < text.length) {
      const id = setTimeout(() => setTecken((n) => Math.min(text.length, n + 3)), 16)
      return () => clearTimeout(id)
    }
    const id = setTimeout(() => { setStycke((s) => s + 1); setTecken(0) }, 220)
    return () => clearTimeout(id)
  }, [stycke, tecken]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="rounded-[12px] border border-line bg-card p-5 sm:p-6 md:p-8" data-ai-genererat="true">
      <Markning ton="mässing">Skrivet av AI. Granska innan du godkänner</Markning>
      <h3 className="mt-4 text-h3">Protokoll, styrelsemöte {datumText(nastaMote.datum)}</h3>
      <p className="mt-1 text-help text-muted">Brf Linden, {nastaMote.plats}. Skrivet från ljudinspelningen.</p>
      <p className="sr-only" role="status">{stycke >= protokollUtkast.length ? 'Utkastet till protokoll är klart att läsa.' : 'Styrsam skriver utkastet till protokoll.'}</p>
      <div className="mt-6 space-y-5">
        {protokollUtkast.slice(0, Math.min(stycke + 1, protokollUtkast.length)).map((s, i) => {
          const pagar = i === stycke
          const text = pagar ? s.text.slice(0, tecken) : s.text
          return (
            <motion.div key={s.p} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t('normal')}>
              <p className="font-bold">{s.p} {s.rubrik}</p>
              <p className="mt-1">{text}{pagar && <span className="markor" aria-hidden="true" />}</p>
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}

export function Moten() {
  const { ga, meddela } = useApp()
  const [lage, setLage] = useState<'fore' | 'spelar' | 'skriver' | 'utkast' | 'skickat'>('fore')
  const [sek, setSek] = useState(0)
  const utkastRef = useRef<HTMLDivElement>(null)
  const lugn = useReducedMotion()
  useEffect(() => { if (lage === 'skriver') rulla(utkastRef.current, 'start') }, [lage])
  const ledamoter = styrelse.filter((p) => p.roll !== 'Suppleant')

  useEffect(() => {
    if (lage !== 'spelar') return
    const id = setInterval(() => setSek((s) => s + 1), 1000)
    return () => clearInterval(id)
  }, [lage])
  const mmss = `${String(Math.floor(sek / 60)).padStart(2, '0')}:${String(sek % 60).padStart(2, '0')}`

  return (
    <div>
      <Sidhuvud titel="Möten" ingress="Kallelse, dagordning, protokoll och justering på ett ställe." />
      <div className="-mt-4 mb-8"><Lage /></div>

      <section aria-labelledby="nasta" className="space-y-4">
        <Kort>
          <Etikett>Nästa möte</Etikett>
          <h2 id="nasta" className="mt-1 text-h3 first-letter:uppercase">{nastaMote.rubrik}, {veckodag(nastaMote.datum)} {datumText(nastaMote.datum)} kl. {tid(nastaMote.datum)}</h2>
          <p className="mt-1 text-muted">{nastaMote.plats}. Kallelsen skickades 1 december.</p>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-[12px] border border-ok/40 bg-ok-soft p-4">
              <p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Styrelsen är beslutsför</p>
              <p className="mt-1 text-help">{nastaMote.svar.kommer} av {nastaMote.svar.ledamoter} ledamöter kommer. Minst {nastaMote.svar.kravs} behövs enligt stadgarna.</p>
            </div>
            <div className="rounded-[12px] border border-brass/50 bg-brass-soft p-4">
              <p className="flex items-center gap-2 font-bold"><Ikon namn="varning" className="size-5 text-brass" />Jäv i punkt {nastaMote.jav.punkt}</p>
              <p className="mt-1 text-help">{nastaMote.jav.person} deltar inte i beslutet. {nastaMote.jav.skal} Det antecknas i protokollet.</p>
            </div>
          </div>

          <h3 className="mt-8 text-h4">Dagordning</h3>
          <ol className="mt-3 border-t border-line">
            {nastaMote.dagordning.map((d, i) => (
              <li key={d} className="flex gap-4 border-b border-line py-3">
                <span className="w-8 shrink-0 font-serif font-semibold tabular-nums text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1">{d}</span>
                {i + 1 === nastaMote.jav.punkt && <Markning>Jäv</Markning>}
              </li>
            ))}
          </ol>

          <h3 className="mt-8 text-h4">Kallade</h3>
          <ul className="mt-3 flex flex-wrap gap-2">
            {ledamoter.map((p) => <li key={p.id}><Markning ton="klar">{p.namn}, {p.roll.toLowerCase()}</Markning></li>)}
          </ul>
        </Kort>

        <AnimatePresence mode="wait">
          {lage === 'fore' && (
            <motion.div key="fore" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={t('normal')}
              className="flex flex-col gap-3 rounded-[12px] border border-line bg-card p-5 sm:p-6 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="text-muted">Lägg telefonen på bordet och tryck. Styrsam skriver ett utkast till protokoll när mötet är slut. Alla på mötet ska veta att det spelas in.</p>
                <Planerat>Inspelning och protokoll med AI finns inte än.</Planerat>
              </div>
              <Knapp variant="primar" ikon="mic" onClick={() => { setSek(0); setLage('spelar') }}>Spela in mötet</Knapp>
            </motion.div>
          )}
          {lage === 'spelar' && (
            <motion.div key="spelar" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={t('normal')}
              className="flex flex-col gap-4 rounded-[12px] border border-line bg-card p-5 sm:p-6 sm:flex-row sm:items-center">
              <span className="flex items-center gap-3">
                <motion.span className="size-3 rounded-full bg-err" animate={lugn ? { opacity: 1 } : { opacity: [1, 0.35, 1] }} transition={lugn ? { duration: 0 } : { duration: 2, repeat: Infinity }} />
                <span className="font-serif text-h3 tabular-nums" role="timer" aria-label={`Inspelningen har pågått ${mmss}`}>{mmss}</span>
              </span>
              <p className="flex-1 text-muted">Inspelning pågår. Prototypen spelar inte in något på riktigt.</p>
              <Knapp variant="primar" onClick={() => setLage('skriver')}>Avsluta och skriv protokollet</Knapp>
            </motion.div>
          )}
        </AnimatePresence>

        {(lage === 'skriver' || lage === 'utkast' || lage === 'skickat') && (
          <motion.div ref={utkastRef} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={t('lugn')} className="scroll-mt-6 space-y-4">
            <Utkast klart={() => setLage((l) => (l === 'skriver' ? 'utkast' : l))} />
            {lage === 'utkast' && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t('normal')}
                className="flex flex-col gap-3 rounded-[12px] border border-line bg-card p-5 sm:p-6 sm:flex-row sm:items-center">
                <p className="flex-1 text-muted">Läs igenom och ändra det som inte stämmer. När du skickar går det till Anna Ek och dig för justering med BankID.</p>
                <Knapp variant="primar" onClick={() => { setLage('skickat'); meddela('Protokollet är skickat till Anna och dig för justering. Styrsam påminner Anna om två dagar.', () => setLage('utkast')) }}>Skicka för justering</Knapp>
              </motion.div>
            )}
            {lage === 'skickat' && (
              <Kort ton="klar">
                <p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Skickat för justering</p>
                <p className="mt-1">Nästa steg är att justerarna signerar. Det äldre protokollet från 17 november väntar också på dig.</p>
                <div className="mt-4"><Knapp onClick={() => ga('justering')}>Justera protokollet från 17 november</Knapp></div>
              </Kort>
            )}
          </motion.div>
        )}
      </section>

      <Lankkort className="mt-8" ikon="medlemmar" titel="Stämman 2027" text="Hybridstämma 20 maj. Två motioner har kommit in. Tidsplanen väntar på styrelsen." onClick={() => ga('stamman')} />

      <section className="mt-12" aria-labelledby="tidigare">
        <h2 id="tidigare" className="text-h3">Tidigare möten</h2>
        <ul className="mt-4 border-t border-line">
          {[
            { namn: 'Styrelsemöte 17 november', status: 'Väntar på din justering', ton: 'mässing' as const, mal: 'justering' },
            { namn: 'Styrelsemöte 13 oktober', status: 'Justerat', ton: 'klar' as const, mal: 'minne' },
            { namn: 'Styrelsemöte 15 september', status: 'Justerat', ton: 'klar' as const, mal: 'minne' },
          ].map((m) => (
            <li key={m.namn} className="border-b border-line">
              <button onClick={() => ga(m.mal)} className="flex min-h-16 w-full items-center gap-3 py-3 text-left">
                <span className="min-w-0 flex-1">{m.namn}</span>
                <Markning ton={m.ton}>{m.status}</Markning>
                <Ikon namn="pil" className="size-5 text-muted" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
