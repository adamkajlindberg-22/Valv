import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { forening, styrelse } from '../data'
import { Etikett, Ikon, Knapp, Kort, Markning, Sidhuvud, useApp } from '../ui'
import { kort, lista, t } from '../motion'
import { Lage } from '../Shell'

const sorter = [
  { namn: 'Protokoll', antal: 38 },
  { namn: 'Avtal', antal: 6 },
  { namn: 'Årsredovisningar', antal: 5 },
  { namn: 'Stadgar', antal: 1 },
  { namn: 'Underhållsplan', antal: 1 },
  { namn: 'Okända', antal: 4 },
]
const alla = sorter.reduce((s, x) => s + x.antal, 0)

const fynd = [
  { ikon: 'dokument', text: '6 avtal. Städavtalet måste sägas upp senast 31 december.', mal: 'avtal' },
  { ikon: 'hjul', text: '17 datum i årshjulet, från stadgarna, avtalen och lagen.', mal: 'arshjulet' },
  { ikon: 'minne', text: '214 beslut ur protokollen 2019–2026. Alla går att söka i Föreningens minne.', mal: 'minne' },
  { ikon: 'medlemmar', text: 'Andrahandsuthyrningen i lägenhet 1104 går ut 31 december 2027. Styrsam påminner er i oktober.', mal: 'medlemmar' },
  { ikon: 'varning', text: '4 dokument som Styrsam inte kände igen. De ligger under Övrigt tills någon av er tittar på dem.', mal: 'minne' },
]

// En ny förening ska kunna börja på en kväll. Styrsam föreslår, styrelsen kontrollerar.
export function KomIgang() {
  const { ga, meddela } = useApp()
  const lugn = useReducedMotion()
  const [steg, setSteg] = useState(1)
  const [last, setLast] = useState(-1) // -1 = inte börjat, annars antal lästa dokument
  const filer = useRef<HTMLInputElement>(null)
  // Rubriken får fokus när ett nytt steg har kommit fram, efter övergången.
  const rubrik = useCallback((el: HTMLHeadingElement | null) => { if (el && steg > 1) el.focus() }, [steg])

  // Läsningen visas som en räknare som går upp. Utan rörelse visas resultatet direkt.
  useEffect(() => {
    if (last < 0 || last >= alla) return
    const id = setTimeout(() => setLast((n) => Math.min(alla, n + 3)), 60)
    return () => clearTimeout(id)
  }, [last, lugn])

  // Dokumenten fyller korgarna i tur och ordning, så att summan alltid stämmer med räknaren.
  const fordelning = sorter.map((s, i) => {
    const fore = sorter.slice(0, i).reduce((a, x) => a + x.antal, 0)
    return { ...s, n: Math.max(0, Math.min(s.antal, last - fore)) }
  })
  const klar = last >= alla
  const rubriker = ['Föreningen och styrelsen', 'Dokumenten', 'Det här hittade Styrsam']

  return (
    <div>
      <Sidhuvud tillbaka={() => (steg > 1 ? setSteg(steg - 1) : ga('meny'))} titel="Kom igång på en kväll"
        ingress="Ni lägger in det ni har. Styrsam sorterar och föreslår var det hör hemma. Ni kontrollerar att det blev rätt." />
      <div className="-mt-4 mb-8"><Lage /></div>

      <ol className="mb-8 flex gap-2" aria-label="Steg">
        {rubriker.map((r, i) => (
          <li key={r} aria-current={steg === i + 1 ? 'step' : undefined} className="min-w-0 flex-1">
            <span className={`block h-1.5 rounded-full ${i + 1 <= steg ? 'bg-ink' : 'bg-line'}`} />
            <span className={`mt-2 hidden text-help sm:block ${i + 1 === steg ? 'font-bold' : 'text-muted'}`}>{r}</span>
          </li>
        ))}
      </ol>

      <AnimatePresence mode="wait">
        <motion.section key={steg} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={t('normal')} aria-labelledby="steg-rubrik">
          <p className="text-help text-muted">Steg {steg} av 3</p>
          <h2 id="steg-rubrik" ref={rubrik} tabIndex={-1} className="mt-1 text-h3 focus:outline-none">{rubriker[steg - 1]}</h2>

          {steg === 1 && (
            <>
              <p className="mt-2 text-muted">Så här kan uppgifterna från Bolagsverket se ut. Stämmer det?</p>
              <Kort className="mt-4">
                <p className="font-serif text-h4 font-semibold">{forening.namn}</p>
                <p className="text-muted">Org.nr {forening.orgnr}. {forening.adress}.</p>
                <ul className="mt-4 border-t border-line">
                  {styrelse.map((p) => (
                    <li key={p.id} className="flex flex-wrap justify-between gap-x-4 border-b border-line py-2">
                      <span>{p.namn}</span>
                      <span className="text-muted">{p.roll}{p.firmatecknare ? ', tecknar firman' : ''}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4">Firman tecknas av {forening.firmateckning.toLowerCase()}.</p>
              </Kort>
              <div className="mt-6"><Knapp variant="primar" onClick={() => setSteg(2)}>Det stämmer</Knapp></div>
              <div className="mt-4"><Etikett>Stämmer något inte? Ring oss, så rättar vi det tillsammans med er.</Etikett></div>
            </>
          )}

          {steg === 2 && (
            <>
              <p className="mt-2 text-muted">Lägg in allt ni har: stadgar, protokoll, avtal, årsredovisningar och underhållsplanen. Papper fotograferar ni med telefonen. Styrsam föreslår var varje dokument hör hemma.</p>
              <input ref={filer} type="file" multiple className="sr-only" tabIndex={-1} aria-hidden="true" onChange={() => setLast(lugn ? alla : 0)} />
              {last < 0 ? (
                <div className="mt-5 rounded-[12px] border-2 border-dashed border-kontroll p-8 text-center">
                  <Ikon namn="dokument" className="mx-auto size-10 text-brass" />
                  <p className="mt-3">Välj filerna, eller dra hit dem.</p>
                  <div className="mt-5"><Knapp variant="primar" onClick={() => filer.current?.click()}>Välj filer</Knapp></div>
                  <p className="mt-4 text-help text-muted">I prototypen läses inga filer. Styrsam visar ett exempel.</p>
                </div>
              ) : (
                <div className="mt-5">
                  <p className="font-bold" role="status">{klar ? `Styrsam har läst ${alla} dokument` : `Styrsam läser ${last} av ${alla} dokument`}</p>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-ok transition-[width] duration-[120ms]" style={{ width: `${(last / alla) * 100}%` }} /></div>
                  <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                    {fordelning.map((s) => (
                      <li key={s.namn} className="flex items-center justify-between rounded-[12px] border border-line bg-card px-5 py-4">
                        <span>{s.namn}</span>
                        <span className="font-serif text-h4 font-semibold tabular-nums">{s.n}</span>
                      </li>
                    ))}
                  </ul>
                  {klar && <div className="mt-6"><Knapp variant="primar" onClick={() => setSteg(3)}>Visa vad Styrsam hittade</Knapp></div>}
                </div>
              )}
            </>
          )}

          {steg === 3 && (
            <>
              <p className="mt-2 text-muted">Allt finns nu på sin plats. Det här är det viktigaste.</p>
              <div className="mt-3"><Markning ton="mässing">Sammanfattat av AI. Kontrollera mot dokumenten</Markning></div>
              <motion.ul variants={lista} initial="dold" animate="synlig" className="mt-4 space-y-3" data-ai-genererat="true">
                {fynd.map((f) => (
                  <motion.li key={f.text} variants={kort}>
                    <button onClick={() => ga(f.mal)} className="flex min-h-16 w-full items-start gap-4 rounded-[12px] border border-line bg-card p-5 text-left hover:border-ink/40">
                      <Ikon namn={f.ikon} className="mt-0.5 size-6 shrink-0 text-brass" />
                      <span className="min-w-0 flex-1">{f.text}</span>
                      <Ikon namn="pil" className="mt-1 size-5 shrink-0 text-muted" />
                    </button>
                  </motion.li>
                ))}
              </motion.ul>
              <div className="mt-6">
                <Knapp variant="primar" onClick={() => { ga('idag'); meddela('Styrsam är klart att använda. Det som behöver er finns under Idag.') }}>Börja använda Styrsam</Knapp>
              </div>
            </>
          )}
        </motion.section>
      </AnimatePresence>
    </div>
  )
}
