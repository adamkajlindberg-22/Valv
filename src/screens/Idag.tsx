import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { anvandare, arenden, arshjul, attGora, datumText, IDAG, nastaMote, senasteBeslut, tid, veckodag, type Att } from '../data'
import { Etikett, Ikon, Knapp, Lankkort, Markning, useApp, useFokusfalla } from '../ui'
import { kort, lista, t } from '../motion'
import { Lage } from '../Shell'
import { Hjul } from './Arshjulet'

function halsning() {
  const h = new Date().getHours()
  return h < 10 ? 'God morgon' : h < 18 ? 'Hej' : 'God kväll'
}

// Ett kort som trycks på växer till hela sidan. Tillbaka krymper det igen.
function Detalj({ a, stang }: { a: Att; stang: () => void }) {
  const { ga } = useApp()
  const ruta = useRef<HTMLDivElement>(null)
  useFokusfalla(ruta, true, stang)
  return (
    <motion.div ref={ruta} layoutId={`kort-${a.id}`} transition={t('lugn')} role="dialog" aria-modal="true" aria-labelledby={`detalj-${a.id}`}
      className="fixed inset-0 z-50 overflow-y-auto bg-card md:inset-y-6 md:left-auto md:right-6 md:w-[min(40rem,calc(100%-20rem))] md:rounded-[12px] md:border md:border-line">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={t('normal', { delay: 0.12 })} className="p-6 pb-32 md:p-10">
        <button onClick={stang} className="-ml-2 mb-6 inline-flex min-h-12 items-center gap-1 rounded-full px-2 font-bold">
          <Ikon namn="tillbaka" className="size-5" /> Tillbaka
        </button>
        <div className="flex flex-wrap gap-2"><Markning ton={a.ton === 'varning' ? 'varning' : 'mässing'}>{a.fran}</Markning><Lage finns={a.finns} /></div>
        <h2 id={`detalj-${a.id}`} className="mt-4 text-h2">{a.rubrik}</h2>
        <p className="mt-4 max-w-[60ch]">{a.text}</p>
        <div className="mt-8 space-y-3 border-t border-line pt-6">
          <h3 className="text-h4">Så här gör du</h3>
          <ol className="list-decimal space-y-2 pl-6">
            {a.id === 'a1' && <><li>Läs sammanfattningen av protokollet.</li><li>Justera med BankID.</li><li>Protokollet sparas i arkivet och styrelsen ser att det är klart.</li></>}
            {a.id === 'a2' && <><li>Se vilket bankgiro som har ändrats.</li><li>Ring Lyftkraft Hiss AB på numret i avtalet, inte numret på fakturan.</li><li>Markera vad de svarade. Först då går det att attestera fakturan.</li></>}
            {a.id === 'a3' && <><li>Läs vad avtalet säger om uppsägning.</li><li>Ta upp frågan på mötet 15 december.</li><li>Beslutar styrelsen att säga upp avtalet skickar ni uppsägningen i tid.</li></>}
          </ol>
        </div>
        <div className="mt-8"><Knapp variant="primar" onClick={() => ga(a.mal)}>{a.knapp}</Knapp></div>
      </motion.div>
    </motion.div>
  )
}

export function Idag() {
  const { ga } = useApp()
  const [oppen, setOppen] = useState<Att | null>(null)
  const nasta = arshjul.filter((h) => h.datum >= IDAG).sort((a, b) => +a.datum - +b.datum).slice(0, 3)
  const dagarKvar = Math.round((+nastaMote.datum - +IDAG) / 86400000)

  return (
    <div>
      <header className="mb-8">
        <p className="text-muted">Exemplet visar {veckodag(IDAG)} {datumText(IDAG)} {IDAG.getFullYear()}</p>
        <h1 className="mt-1 text-h2 md:text-h1">{halsning()}, {anvandare.fornamn}</h1>
        <p className="mt-3 text-muted">Tre saker behöver dig i dag.</p>
      </header>

      <motion.ul variants={lista} initial="dold" animate="synlig" className="space-y-4" aria-label="Att göra nu">
        {attGora.map((a, i) => (
          <motion.li key={a.id} variants={kort}>
            <motion.button layoutId={`kort-${a.id}`} transition={t('lugn')} onClick={() => setOppen(a)}
              className={`w-full rounded-[12px] border bg-card p-5 sm:p-6 text-left ${a.ton === 'varning' ? 'border-err/60' : 'border-line'} hover:border-ink/40`}>
              <div className="flex items-start gap-4">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full border border-brass/60 font-serif font-semibold">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="mb-2 flex flex-wrap gap-2"><Markning ton={a.ton === 'varning' ? 'varning' : 'neutral'}>{a.ton === 'varning' && <Ikon namn="varning" className="size-4" />}{a.fran}</Markning><Lage finns={a.finns} /></span>
                  <span className="block font-serif text-h4 font-semibold">{a.rubrik}</span>
                  <span className="mt-1 block text-muted">{a.text}</span>
                </span>
                <Ikon namn="pil" className="mt-2 size-5 shrink-0 text-muted" />
              </div>
            </motion.button>
          </motion.li>
        ))}

        <motion.li variants={kort}>
          <button onClick={() => ga('arenden')} className="flex w-full items-center gap-4 rounded-[12px] border border-line bg-card p-5 sm:p-6 text-left hover:border-ink/40">
            <Ikon namn="inkorg" className="size-7 shrink-0 text-brass" />
            <span className="min-w-0 flex-1">
              <span className="mb-2 block"><Lage finns /></span>
              <span className="block font-serif text-h4 font-semibold">Från medlemmarna</span>
              <span className="block text-muted">{arenden.length} nya ärenden väntar på styrelsen. Ni svarar med e-post, brev eller telefon.</span>
            </span>
            <Ikon namn="pil" className="size-5 shrink-0 text-muted" />
          </button>
        </motion.li>

        <motion.li variants={kort} className="grid gap-4 md:grid-cols-2">
          <div className="rounded-[12px] border border-line bg-card p-5 sm:p-6">
            <div className="mb-2"><Lage /></div>
            <Etikett>Nästa möte, om {dagarKvar} dagar</Etikett>
            <p className="mt-1 font-serif text-h4 font-semibold first-letter:uppercase">{veckodag(nastaMote.datum)} {datumText(nastaMote.datum)} kl. {tid(nastaMote.datum)}</p>
            <p className="mt-1 text-muted">{nastaMote.plats}</p>
            <p className="mt-3"><Markning ton="klar"><Ikon namn="klar" className="size-4" />{nastaMote.svar.kommer} av {nastaMote.svar.ledamoter} kommer</Markning></p>
            <div className="mt-4"><Knapp variant="lank" onClick={() => ga('moten')}>Se dagordningen</Knapp></div>
          </div>
          <div className="rounded-[12px] border border-line bg-card p-5 sm:p-6">
            <div className="mb-2"><Lage finns /></div>
            <Etikett>Senaste beslut, {senasteBeslut.datum} {senasteBeslut.paragraf}</Etikett>
            <p className="mt-1">{senasteBeslut.text}</p>
            <p className="mt-3 text-help text-muted">Ansvarig: {senasteBeslut.ansvarig}. Styrsam frågar {senasteBeslut.uppfoljning} om det blev gjort.</p>
          </div>
        </motion.li>

        <motion.li variants={kort}>
          <button onClick={() => ga('arshjulet')} className="grid w-full items-center gap-6 rounded-[12px] border border-line bg-card p-5 sm:p-6 text-left hover:border-ink/40 sm:grid-cols-[auto_minmax(0,1fr)]">
            <span className="flex justify-center"><Hjul storlek={168} etiketter={false} /></span>
            <span>
              <span className="mb-2 block"><Lage /></span>
              <span className="block font-serif text-h4 font-semibold">Årshjulet</span>
              <ul className="mt-2 space-y-3 sm:space-y-1">
                {nasta.map((h) => <li key={h.namn} className="flex flex-col sm:flex-row sm:gap-3"><span className="shrink-0 tabular-nums text-muted sm:w-28">{datumText(h.datum)}</span><span className="min-w-0">{h.namn}</span></li>)}
              </ul>
              <span className="mt-3 inline-flex items-center gap-1 font-bold underline decoration-brass underline-offset-4">Hela året <Ikon namn="pil" className="size-4" /></span>
            </span>
          </button>
        </motion.li>

        <motion.li variants={kort}>
          <Lankkort ikon="brev" titel="Måndagsbrevet" text={<>Samma sak varje måndag, med e-post eller på papper. <span className="mt-2 block"><Lage /></span></>} onClick={() => ga('brevet')} />
        </motion.li>
      </motion.ul>

      <AnimatePresence>
        {oppen && (
          <>
            <motion.div key="slöja" className="fixed inset-0 z-40 hidden md:block" style={{ background: 'var(--c-sloja)' }}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={t('normal')} onClick={() => setOppen(null)} />
            <Detalj key={oppen.id} a={oppen} stang={() => setOppen(null)} />
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
