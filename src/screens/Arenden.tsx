import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { arenden, type Arende } from '../data'
import { Etikett, Ikon, Knapp, Kort, Markning, Sidhuvud, useApp } from '../ui'
import { Kallor } from '../prototypdelar'
import { kort, lista, t } from '../motion'
import { Lage } from '../Shell'

const kanalText: Record<Arende['kanal'], string> = {
  'E-post': 'kom med e-post',
  SMS: 'kom som sms',
  Brev: 'kom som brev och skannades in',
  Formulär: 'kom via föreningens formulär',
}

const kanalMening = (a: Arende) => `Kom ${kanalText[a.kanal].slice(4)} ${a.mottaget}.`

// Allt som medlemmarna skickar hamnar på ett ställe. Styrsam förbereder, styrelsen bestämmer och skickar.
export function Arenden() {
  const { ga, meddela } = useApp()
  const [vald, setVald] = useState<string | null>(null)
  const [klara, setKlara] = useState<string[]>([])
  const arende = arenden.find((a) => a.id === vald)
  const vantar = arenden.filter((a) => !klara.includes(a.id))

  if (arende) {
    const klar = klara.includes(arende.id)
    return (
      <motion.div key={arende.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={t('normal')}>
        <Sidhuvud tillbaka={() => setVald(null)} titel={`${arende.typ} från lägenhet ${arende.lgh}`}
          ingress={`${arende.fran}. ${kanalMening(arende)}`} />

        <blockquote className="rounded-card border border-line bg-card p-5 sm:p-6">
          <Etikett>Det här skrev {arende.fran.split(' ')[0]}</Etikett>
          <p className="mt-2 font-serif text-h4">”{arende.meddelande}”</p>
        </blockquote>

        <section aria-labelledby="forslag" data-ai-genererat="true" className="mt-4 rounded-card border border-brass/50 bg-brass-soft p-6">
          <div className="flex flex-wrap gap-2"><Markning ton="mässing">Förslag skrivet av AI. Granska innan du skickar</Markning><Lage /></div>
          <h2 id="forslag" className="sr-only">Styrsams förslag</h2>
          <p className="mt-3">{arende.bedomning}</p>
          <div className="mt-5 border-t border-brass/30 pt-4">
            <Kallor kallor={arende.kallor} rubrik="Det här bygger förslaget på" />
          </div>
        </section>

        <div className="mt-6">
          {klar ? (
            <Kort ton="klar">
              <p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />{arende.atgard.sedan}</p>
              <p className="mt-1">{arende.atgard.klart}</p>
              <div className="mt-4"><Knapp onClick={() => setVald(null)}>Till alla ärenden</Knapp></div>
            </Kort>
          ) : (
            <Knapp variant="primar" onClick={() => {
              const id = arende.id
              setKlara((k) => [...k, id])
              meddela(arende.atgard.klart, () => setKlara((k) => k.filter((x) => x !== id)))
            }}>{arende.atgard.knapp}</Knapp>
          )}
        </div>
        <p className="mt-6 text-help text-muted">Bara styrelsen ser ärendet. Det raderas två år efter att det har avslutats, enligt föreningens regler för personuppgifter.</p>
      </motion.div>
    )
  }

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('medlemmar')} titel="Ärenden"
        ingress="Allt medlemmarna skickar hamnar här. Ni läser, bestämmer och svarar med e-post, brev eller telefon." />
      <div className="-mt-4 mb-6"><Lage finns /></div>

      <p className="mb-4 font-bold" aria-live="polite">
        {vantar.length === 0 ? 'Inget väntar på styrelsen just nu.' : `${vantar.length} ${vantar.length === 1 ? 'ärende väntar' : 'ärenden väntar'} på styrelsen.`}
      </p>

      <motion.ul variants={lista} initial="dold" animate="synlig" className="space-y-3">
        {arenden.map((a) => {
          const klar = klara.includes(a.id)
          return (
            <motion.li key={a.id} variants={kort}>
              <button onClick={() => setVald(a.id)} className="flex w-full items-start gap-4 rounded-card border border-line bg-card p-5 text-left hover:border-ink/40">
                <Ikon namn={a.typ === 'Felanmälan' ? 'huset' : a.typ === 'Fråga' ? 'fraga' : a.typ === 'Renovering' ? 'nyckel' : 'medlemmar'} className="mt-1 size-6 shrink-0 text-brass" />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-serif text-h4 font-semibold">{a.typ}</span>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span key={klar ? 'klar' : 'vantar'} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={t('snabb')}>
                        {klar ? <Markning ton="klar">{a.atgard.sedan}</Markning>
                          : <Markning ton="mässing">Väntar på styrelsen</Markning>}
                      </motion.span>
                    </AnimatePresence>
                  </span>
                  <span className="mt-1 block text-help text-muted">{a.fran}, lägenhet {a.lgh}. {kanalMening(a)}</span>
                  <span className="mt-2 block truncate">{a.meddelande}</span>
                </span>
                <Ikon namn="pil" className="mt-2 size-5 shrink-0 text-muted" />
              </button>
            </motion.li>
          )
        })}
      </motion.ul>

      <div className="mt-8 rounded-card border border-dashed border-line p-6">
        <p className="font-bold">Så kommer ärendena in</p>
        <p className="mt-1 text-muted">Medlemmarna fyller i formuläret på föreningens sida.</p>
        <div className="mt-2"><Lage finns /></div>
        <p className="mt-4 text-muted">Att ta emot mejl och sms direkt, och att skanna in brev med telefonen, är planerat.</p>
        <div className="mt-2"><Lage /></div>
        <div className="mt-4"><Knapp ikon="pil" onClick={() => ga('lamna')}>Se formuläret som medlemmarna ser</Knapp></div>
      </div>
    </div>
  )
}
