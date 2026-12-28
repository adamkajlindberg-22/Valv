import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { datumText, IDAG, stamma, tid, veckodag } from '../data'
import { angraTid, Etikett, Ikon, Knapp, Kort, Markning, Sidhuvud, useApp } from '../ui'
import { Kallor } from '../prototypdelar'
import { kort, lista, t } from '../motion'
import { Lage, Planerat } from '../Shell'

const stor = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

type Val = 'Ja' | 'Nej' | 'Avstår'

// Så ser det ut för en medlem som är med hemifrån, när ordföranden har öppnat en omröstning under stämman.
// Tre val, stora knappar, inget mer. Röster före stämman tas aldrig emot: poströstning är inte tillåten i en bostadsrättsförening.
function Rostkort() {
  const { meddela } = useApp()
  const [val, setVal] = useState<Val | null>(null)
  const rosta = (v: Val) => {
    setVal(v)
    meddela(`Rösten ${v.toLowerCase()} räknas om ${angraTid()}. Till dess kan du ångra.`, () => setVal(null))
  }
  return (
    <div className="mx-auto max-w-sm rounded-[24px] border-2 border-line bg-bg p-5 shadow-sm">
      <p className="text-help text-muted">Omröstning under stämman, punkt 14</p>
      <p className="mt-1 font-serif text-h4 font-semibold">Ska stämman bifalla motionen om ett cykelrum i källaren?</p>
      <AnimatePresence mode="wait" initial={false}>
        {val ? (
          <motion.div key="klar" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={t('normal')} className="mt-4">
            <p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Du har röstat {val.toLowerCase()}</p>
            <p className="mt-1 text-help">Resultatet visas när ordföranden stänger omröstningen.</p>
          </motion.div>
        ) : (
          <motion.div key="val" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={t('snabb')} className="mt-4 grid gap-2" role="group" aria-label="Din röst">
            {(['Ja', 'Nej', 'Avstår'] as Val[]).map((v) => <Knapp key={v} full onClick={() => rosta(v)}>{v}</Knapp>)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function Stamman() {
  const { ga, meddela } = useApp()
  const [godkand, setGodkand] = useState(false)
  const [oppen, setOppen] = useState<string | null>(null)

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('moten')} titel="Stämman 2027"
        ingress={`${stor(veckodag(stamma.datum))} ${datumText(stamma.datum)} kl. ${tid(stamma.datum)}. ${stamma.plats}. Styrsam håller ordning på datumen och motionerna.`} />
      <div className="-mt-4 mb-8"><Lage /></div>

      <Kort>
        <Markning ton="klar">{stamma.form}stämma</Markning>
        <p className="mt-3">{stamma.formText}</p>
      </Kort>

      <section aria-labelledby="tidsplan" className="mt-10">
        <h2 id="tidsplan" className="text-h3">Tidsplanen</h2>
        <p className="mt-1 text-muted">Räknad ur stadgarna och lagen. Styrsam säger till i god tid före varje steg.</p>
        <ol className="mt-4 border-t border-line">
          {stamma.steg.map((s, i) => {
            const nu = i === 0
            return (
              <li key={s.namn} className="flex flex-col gap-1 border-b border-line py-4 sm:flex-row sm:gap-4">
                <span className="shrink-0 font-serif font-semibold tabular-nums sm:w-36">{+s.datum === +IDAG ? 'I dag' : datumText(s.datum)}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">{s.namn}</span>
                    {nu && <Markning ton={godkand ? 'klar' : 'mässing'}>{godkand ? 'Godkänd' : 'Väntar på styrelsen'}</Markning>}
                  </span>
                  <span className="mt-1 block text-muted">{s.text}</span>
                </span>
              </li>
            )
          })}
        </ol>
        <div className="mt-5">
          <AnimatePresence mode="wait" initial={false}>
            {godkand ? (
              <motion.div key="klar" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={t('normal')}>
                <Kort ton="klar">
                  <p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Tidsplanen är godkänd</p>
                  <p className="mt-1">Datumen står i årshjulet. Nästa steg är påminnelsen om motioner 10 januari.</p>
                </Kort>
              </motion.div>
            ) : (
              <motion.div key="knapp" exit={{ opacity: 0 }} transition={t('snabb')}>
                <Knapp variant="primar" onClick={() => { setGodkand(true); meddela('Tidsplanen är godkänd och datumen står i årshjulet.', () => setGodkand(false)) }}>Godkänn tidsplanen</Knapp>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      <section aria-labelledby="motioner" className="mt-12">
        <h2 id="motioner" className="text-h3">Motioner</h2>
        <p className="mt-1 text-muted">{stamma.motioner.length} motioner har kommit in. Sista dagen är 31 januari.</p>
        <motion.ul variants={lista} initial="dold" animate="synlig" className="mt-4 space-y-3">
          {stamma.motioner.map((m) => {
            const visas = oppen === m.id
            return (
              <motion.li key={m.id} variants={kort} className="rounded-card border border-line bg-card">
                <button onClick={() => setOppen(visas ? null : m.id)} aria-expanded={visas} className="flex min-h-16 w-full items-start gap-3 p-5 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block font-serif text-h4 font-semibold">{m.rubrik}</span>
                    <span className="mt-1 block text-help text-muted">{m.fran}. Kom in {m.inkom}.</span>
                  </span>
                  <Ikon namn="pil" className={`mt-1 size-5 shrink-0 text-muted transition-transform duration-[220ms] ${visas ? 'rotate-90' : ''}`} />
                </button>
                <AnimatePresence initial={false}>
                  {visas && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={t('normal')} className="overflow-hidden">
                      <div className="px-5 pb-5">
                        <p className="font-serif text-h4">”{m.text}”</p>
                        <div data-ai-genererat="true" className="mt-4 rounded-card border border-brass/50 bg-brass-soft p-5">
                          <Markning ton="mässing">Förslag till svar skrivet av AI. Granska innan styrelsen beslutar</Markning>
                          <p className="mt-3">{m.forslag}</p>
                          <div className="mt-4 border-t border-brass/30 pt-4"><Kallor kallor={m.kallor} rubrik="Det här bygger förslaget på" /></div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.li>
            )
          })}
        </motion.ul>
      </section>

      <section aria-labelledby="rosta" className="mt-12">
        <h2 id="rosta" className="text-h3">Så är en medlem med hemifrån</h2>
        <Planerat>Att följa stämman och rösta hemifrån finns inte än.</Planerat>
        <p className="mt-3 text-muted">Medlemmen följer stämman på telefonen eller datorn. När ordföranden öppnar en omröstning visas frågan, och rösterna från lokalen och hemifrån räknas ihop. Ingen kan rösta före stämman. Att rösta i förväg, poströstning, är inte tillåtet i en bostadsrättsförening.</p>
        <div className="mt-5"><Rostkort /></div>
        <ul className="mt-6 space-y-2">
          <li className="flex items-start gap-2"><Ikon namn="klar" className="mt-0.5 size-5 shrink-0 text-ok" /><span>Röstlängden görs ur medlemsregistret dagen före stämman. I en bostadsrättsförening har varje medlem en röst, oavsett hur många lägenheter medlemmen har. Äger flera en lägenhet tillsammans har de en röst gemensamt. Föreningen har {stamma.rostlangd.lagenheter} lägenheter.</span></li>
          <li className="flex items-start gap-2"><Ikon namn="klar" className="mt-0.5 size-5 shrink-0 text-ok" /><span>I en samfällighetsförening gäller också en röst per medlem. Men om någon begär det röstar man i stället efter andelstal, enligt lagen om förvaltning av samfälligheter 48 §.</span></li>
          <li className="flex items-start gap-2"><Ikon namn="klar" className="mt-0.5 size-5 shrink-0 text-ok" /><span>Fullmakter lämnas skriftligt och gäller högst ett år. Ett ombud kan företräda en medlem, om inte stadgarna säger annat.</span></li>
          <li className="flex items-start gap-2"><Ikon namn="klar" className="mt-0.5 size-5 shrink-0 text-ok" /><span>En helt digital stämma kräver stöd i stadgarna. Läs stadgarna innan ni bestämmer hur stämman ska hållas.</span></li>
        </ul>
        <div className="mt-4"><Etikett>I prototypen räknas inga röster.</Etikett></div>
      </section>
    </div>
  )
}
