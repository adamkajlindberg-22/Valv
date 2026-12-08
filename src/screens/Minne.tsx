import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { dokTyper, dokument, forslagFragor, kunskap, type Svar } from '../data'
import { Etikett, Ikon, Knapp, Markning, Sidhuvud, Skelett, inmatning } from '../ui'
import { kort, lista, t } from '../motion'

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
  useEffect(() => { if (fokus) falt.current?.focus() }, [fokus])

  const fraga_ = (q: string) => {
    if (!q.trim()) return
    setFraga(q)
    setStalld(q)
    setLaddar(true)
    setTimeout(() => setLaddar(false), 700)
    setTimeout(() => svarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50)
  }
  const svar = stalld ? hittaSvar(stalld) : null
  const visade = typ ? dokument.filter((d) => d.typ === typ) : dokument

  return (
    <div>
      <Sidhuvud titel="Föreningens minne" ingress="Allt föreningen har bestämt, skrivit under och fått, samlat och sökbart. Fråga Valv svarar bara utifrån föreningens egna dokument och visar alltid var svaret kommer ifrån." />

      <form onSubmit={(e) => { e.preventDefault(); fraga_(fraga) }} role="search" className="rounded-[12px] border border-line bg-card p-6">
        <label htmlFor="fraga" className="font-serif text-h3 font-semibold">Fråga Valv</label>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input id="fraga" ref={falt} value={fraga} onChange={(e) => setFraga(e.target.value)} className={inmatning} placeholder="Skriv din fråga, till exempel om stadgarna" autoComplete="off" />
          <Knapp type="submit" variant="primar" ikon="fraga">Fråga</Knapp>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {forslagFragor.map((q) => (
            <button key={q} type="button" onClick={() => fraga_(q)} className="min-h-12 rounded-full border border-line px-4 text-left text-help hover:border-ink">{q}</button>
          ))}
        </div>
      </form>

      <div aria-live="polite" ref={svarRef} className="scroll-mb-28">
        <AnimatePresence mode="wait">
          {stalld && laddar && <motion.div key="laddar" className="mt-4" exit={{ opacity: 0 }} transition={t('snabb')}><Skelett rader={3} /></motion.div>}
          {stalld && !laddar && (
            <motion.div key={stalld} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={t('normal')}
              className="mt-4 rounded-[12px] border border-line bg-card p-6">
              <Etikett>Du frågade: {stalld}</Etikett>
              {svar ? (
                <>
                  <p className="mt-3 text-body">{svar.svar}</p>
                  <div className="mt-5 border-t border-line pt-4">
                    <p className="mb-2 font-bold">Källor</p>
                    <ul className="space-y-2">
                      {svar.kallor.map((k) => <li key={k} className="flex items-start gap-2"><Ikon namn="dokument" className="mt-0.5 size-5 shrink-0 text-brass" />{k}</li>)}
                    </ul>
                  </div>
                  <p className="mt-4 text-help text-muted">Valv ger information, inte juridisk rådgivning. Kontrollera alltid källan innan ni beslutar.</p>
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
        <h2 id="arkivet" className="text-h3">Arkivet</h2>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Visa dokument av typ">
          <button onClick={() => setTyp(null)} aria-pressed={typ === null} className={`min-h-12 rounded-full border px-4 ${typ === null ? 'border-ink bg-primary text-on-primary' : 'border-line bg-card'}`}>Alla</button>
          {dokTyper.map((d) => (
            <button key={d} onClick={() => setTyp(d)} aria-pressed={typ === d} className={`min-h-12 rounded-full border px-4 ${typ === d ? 'border-ink bg-primary text-on-primary' : 'border-line bg-card'}`}>{d}</button>
          ))}
        </div>
        <motion.ul key={typ ?? 'alla'} variants={lista} initial="dold" animate="synlig" className="mt-4 border-t border-line">
          {visade.map((d) => (
            <motion.li key={d.namn} variants={kort} className="flex items-center gap-4 border-b border-line py-4">
              <Ikon namn="dokument" className="size-6 shrink-0 text-brass" />
              <span className="flex-1">{d.namn}</span>
              <Markning>{d.typ}</Markning>
              <span className="w-12 text-right tabular-nums text-muted">{d.ar}</span>
            </motion.li>
          ))}
        </motion.ul>
        <div className="mt-6 rounded-[12px] border border-dashed border-line p-6">
          <p className="font-bold">Har ni gamla pärmar?</p>
          <p className="mt-1 text-muted">Fotografera, ladda upp eller vidarebefordra mejl till föreningens Valv-adress. Importhjälpen sorterar allt och gör en gratis Föreningsrapport.</p>
        </div>
      </section>
    </div>
  )
}
