import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { dokTyper, dokument, forslagFragor, kunskap, type Svar } from '../data'
import { Etikett, Falt, Ikon, Knapp, Markning, Sidhuvud, Skelett, inmatning, rulla } from '../ui'
import { Kallor } from '../prototypdelar'
import { kort, lista, t } from '../motion'
import { Lage, Planerat } from '../Shell'

function hittaSvar(fraga: string): Svar | null {
  const f = fraga.toLowerCase()
  let bast: Svar | null = null
  let poang = 0
  for (const k of kunskap) {
    const p = k.fragor.filter((ord) => f.includes(ord)).length
    if (p > poang) { bast = k; poang = p }
  }
  return bast
}

export function Minne({ fokus = false }: { fokus?: boolean }) {
  const [fraga, setFraga] = useState('')
  const [stalld, setStalld] = useState<string | null>(null)
  const [laddar, setLaddar] = useState(false)
  const [typ, setTyp] = useState<string | null>(null)
  const falt = useRef<HTMLInputElement>(null)
  const svarRef = useRef<HTMLDivElement>(null)
  const timer = useRef<number[]>([])
  useEffect(() => { if (fokus) falt.current?.focus() }, [fokus])
  useEffect(() => () => timer.current.forEach(clearTimeout), [])

  const fraga_ = (q: string) => {
    if (!q.trim()) return
    setFraga(q)
    setStalld(q)
    setLaddar(true)
    timer.current.forEach(clearTimeout)
    timer.current = [
      window.setTimeout(() => setLaddar(false), 700),
      window.setTimeout(() => rulla(svarRef.current), 50),
    ]
  }
  const svar = stalld ? hittaSvar(stalld) : null
  const visade = typ ? dokument.filter((d) => d.typ === typ) : dokument

  return (
    <div>
      <Sidhuvud titel="Föreningens minne" ingress="Allt föreningen har bestämt, skrivit under och fått, samlat och sökbart. Fråga Styrsam svarar bara utifrån föreningens egna dokument och visar alltid var svaret kommer ifrån." />

      <form onSubmit={(e) => { e.preventDefault(); fraga_(fraga) }} role="search" className="rounded-card border border-line bg-card p-5 sm:p-6">
        <label htmlFor="fraga" className="font-serif text-h3 font-semibold">Fråga Styrsam</label>
        <Planerat>Fråga Styrsam bygger på AI och finns inte än.</Planerat>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input id="fraga" ref={falt} value={fraga} onChange={(e) => setFraga(e.target.value)} className={inmatning} placeholder="Skriv din fråga, till exempel om stadgarna" autoComplete="off" />
          <Knapp type="submit" variant="primar" ikon="fraga">Fråga</Knapp>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {forslagFragor.map((q) => (
            <button key={q} type="button" onClick={() => fraga_(q)} className="min-h-12 rounded-knapp border border-line px-4 text-left text-help hover:border-ink">{q}</button>
          ))}
        </div>
      </form>

      <div aria-live="polite" ref={svarRef} className="scroll-mb-28">
        <AnimatePresence mode="wait">
          {stalld && laddar && <motion.div key="laddar" className="mt-4" exit={{ opacity: 0 }} transition={t('snabb')}><Skelett rader={3} /></motion.div>}
          {stalld && !laddar && (
            <motion.div key={stalld} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={t('normal')}
              className="mt-4 rounded-card border border-line bg-card p-5 sm:p-6" data-ai-genererat={svar ? 'true' : undefined}>
              <Etikett>Du frågade: {stalld}</Etikett>
              {svar ? (
                <>
                  <p className="mt-3 text-body">{svar.svar}</p>
                  <div className="mt-5 border-t border-line pt-4">
                    <Kallor kallor={svar.kallor} />
                  </div>
                  <p className="mt-4 text-help text-muted">Svaret är skrivet av AI utifrån föreningens egna dokument. Styrsam ger information, inte juridisk rådgivning. Kontrollera alltid källan innan ni beslutar.</p>
                </>
              ) : (
                <>
                  <p className="mt-3">Jag hittar inget säkert svar i föreningens dokument. Jag gissar hellre inte.</p>
                  <p className="mt-2 text-muted">Pröva att fråga med andra ord, eller ring oss så hjälper en människa dig.</p>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <section className="mt-12" aria-labelledby="arkivet">
        <div className="flex flex-wrap items-center gap-3"><h2 id="arkivet" className="text-h3">Arkivet</h2><Lage finns /></div>
        <p className="mt-1 text-muted">Dokument och avtal. Det som läggs i papperskorgen kan tas tillbaka. För att radera för gott krävs två i styrelsen.</p>
        <div className="mt-4 max-w-sm">
          <Falt etikett="Visa">
            <select className={inmatning} value={typ ?? ''} onChange={(e) => setTyp(e.target.value || null)}>
              <option value="">Alla dokument</option>
              {dokTyper.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </Falt>
        </div>
        <motion.ul key={typ ?? 'alla'} variants={lista} initial="dold" animate="synlig" className="mt-4 border-t border-line">
          {visade.map((d) => (
            <motion.li key={d.namn} variants={kort} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line py-4">
              <Ikon namn="dokument" className="size-6 shrink-0 text-brass" />
              <span className="min-w-0 flex-1 basis-40">{d.namn}</span>
              <span className="ml-10 flex items-center gap-3 sm:ml-0"><Markning>{d.typ}</Markning><span className="tabular-nums text-muted">{d.ar}</span></span>
            </motion.li>
          ))}
        </motion.ul>
        <div className="mt-6 rounded-card border border-dashed border-line p-6">
          <p className="font-bold">Har ni gamla pärmar?</p>
          <p className="mt-1 text-muted">Fotografera eller ladda upp dem. Importhjälpen ska kunna föreslå var varje dokument hör hemma.</p>
          <div className="mt-2"><Lage /></div>
        </div>
        <div className="mt-4"><Etikett>Bokföringen ska sparas i sju år. Tiden räknas till slutet av det sjunde året efter det kalenderår då räkenskapsåret slutade.</Etikett></div>
      </section>
    </div>
  )
}
