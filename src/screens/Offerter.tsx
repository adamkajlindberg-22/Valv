import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { datumText, kr, nastaMote, offertBedomning, offertforfragan, offertKallor, offertKostnad, offerter, type Offert } from '../data'
import { Etikett, Ikon, Kallor, Knapp, Kort, Markning, Sidhuvud, useApp, Senare } from '../ui'
import { kort, lista, t } from '../motion'

const q = offertforfragan
const uppfyller = (o: Offert) => o.takskottning !== 'ingen' && o.forsakringRacker
// De som uppfyller underlaget först, billigast en normal vinter överst.
const ordning = [...offerter].sort((a, b) => Number(uppfyller(b)) - Number(uppfyller(a)) || offertKostnad(a) - offertKostnad(b))
const basta = ordning[0]
const forsta = (namn: string) => namn.split(' ')[0]
const punkt = nastaMote.dagordning.indexOf('Övriga frågor') + 1

const takText = (o: Offert) =>
  o.takskottning === 'ingår' ? 'Ingår i priset' : o.takskottning === 'ingen' ? 'Ingår inte i offerten' : `${kr(o.takskottning)} i timmen`

// Samma underlag till alla, offerterna öppnade samtidigt, jämförda på vad en vanlig vinter kostar.
export function Offerter() {
  const { ga, meddela } = useApp()
  const [foreslaget, setForeslaget] = useState(false)

  const foresla = () => {
    setForeslaget(true)
    meddela(`${forsta(basta.firma)} ligger nu som förslag på dagordningen till mötet ${datumText(nastaMote.datum)}.`, () => setForeslaget(false))
  }

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('avtal')} titel={`Offerter på ${q.rubrik.toLowerCase()}`}
        ingress={`Styrsam skickade samma underlag till ${q.tillfragade} firmor ${datumText(q.skickad)}, enligt ${q.beslut}. ${offerter.length} svarade. Offerterna öppnades samtidigt ${datumText(q.oppnad)}, dagen efter sista svarsdagen.`} />
      <div className="-mt-4 mb-8"><Senare>I första versionen skickar Styrsam förfrågan med en sista svarsdag. Att offerterna hålls förseglade till sista dagen kommer senare.</Senare></div>

      <section aria-labelledby="underlag">
        <h2 id="underlag" className="text-h3">Det här bad ni om</h2>
        <ul className="mt-3 space-y-2">
          {q.underlag.map((u) => (
            <li key={u} className="flex items-start gap-3"><Ikon namn="klar" className="mt-0.5 size-5 shrink-0 text-muted" /><span>{u}</span></li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="bredvid" className="mt-12">
        <h2 id="bredvid" className="text-h3">Offerterna bredvid varandra</h2>
        <p className="mt-1 text-muted">Räknat på en vanlig vinter med {q.normalVinter} timmar takskottning. Det är snittet för de tre senaste vintrarna.</p>
        <motion.ul variants={lista} initial="dold" animate="synlig" className="mt-4 space-y-4">
          {ordning.map((o) => (
            <motion.li key={o.id} variants={kort}
              className={`rounded-[12px] border bg-card p-5 sm:p-6 ${o === basta ? 'border-2 border-ink' : 'border-line'}`}>
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <h3 className="min-w-0 flex-[1_1_12rem] font-serif text-h4 font-semibold">{o.firma}</h3>
                {o === basta && <Markning ton="klar"><Ikon namn="klar" className="size-4" />Lägst kostnad en vanlig vinter</Markning>}
                {!uppfyller(o) && <Markning ton="varning"><Ikon namn="varning" className="size-4" />Uppfyller inte underlaget</Markning>}
              </div>
              <p className="mt-3">
                <span className="block text-help text-muted">{uppfyller(o) ? 'En vanlig vinter' : 'Utan takskottning'}</span>
                <span className="font-serif text-h3 font-semibold tabular-nums">{kr(offertKostnad(o))}</span>
              </p>
              <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2 border-t border-line pt-4 sm:grid-cols-[auto_minmax(0,1fr)]">
                <dt className="text-muted">Fast pris för säsongen</dt><dd className="tabular-nums">{kr(o.pris)}</dd>
                <dt className="text-muted">Takskottning</dt><dd className={o.takskottning === 'ingen' ? 'font-bold text-err' : ''}>{takText(o)}</dd>
                <dt className="text-muted">Jour</dt><dd className={o.jour !== 'Alla dagar' ? 'font-bold text-err' : ''}>{o.jour}</dd>
                <dt className="text-muted">Ansvarsförsäkring</dt><dd className={o.forsakringRacker ? '' : 'font-bold text-err'}>{o.forsakring}{o.forsakringRacker ? '' : ', räcker inte för arbete på tak'}</dd>
              </dl>
              {o.anmarkning && <p className="mt-3 text-muted">{o.anmarkning}</p>}
            </motion.li>
          ))}
        </motion.ul>
      </section>

      <section aria-labelledby="kontroll" className="mt-12">
        <h2 id="kontroll" className="text-h3">Det här har Styrsam kontrollerat</h2>
        <ul className="mt-3 space-y-3">
          <li className="flex items-start gap-3"><Ikon namn="klar" className="mt-0.5 size-5 shrink-0 text-ok" /><span>Alla tre har F-skatt. <span className="text-help text-muted">(Skatteverket, 5 december)</span></span></li>
          <li className="flex items-start gap-3"><Ikon namn="klar" className="mt-0.5 size-5 shrink-0 text-ok" /><span>Alla tre bolagen är aktiva och har inga skulder hos Kronofogden. <span className="text-help text-muted">(Bolagsverket och Kronofogden, 5 december)</span></span></li>
          <li className="flex items-start gap-3"><Ikon namn="klar" className="mt-0.5 size-5 shrink-0 text-ok" /><span>Ingen i styrelsen sitter i styrelsen för eller är firmatecknare i någon av firmorna. Ingen behöver lämna rummet när ni beslutar. <span className="text-help text-muted">(Bolagsverket, 5 december)</span></span></li>
        </ul>
      </section>

      <section aria-labelledby="forslag" className="mt-12">
        <h2 id="forslag" className="sr-only">Förslag till beslut</h2>
        <div data-ai-genererat="true" className="rounded-[12px] border border-brass/50 bg-brass-soft p-4 sm:p-5">
          <Markning ton="mässing">Jämförelse skriven av AI. Styrelsen beslutar</Markning>
          <p className="mt-3">{offertBedomning}</p>
          <div className="mt-4 border-t border-brass/30 pt-4"><Kallor kallor={offertKallor} rubrik="Det här bygger jämförelsen på" /></div>
        </div>

        <div className="mt-6">
          <AnimatePresence mode="wait" initial={false}>
            {!foreslaget ? (
              <motion.div key="val" exit={{ opacity: 0 }} transition={t('snabb')}>
                <Knapp variant="primar" onClick={foresla}>Föreslå {forsta(basta.firma)} på mötet {datumText(nastaMote.datum)}</Knapp>
              </motion.div>
            ) : (
              <motion.div key="klar" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={t('normal')}>
                <Kort ton="klar">
                  <p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Förslaget är punkt {punkt} på dagordningen</p>
                  <p className="mt-1">Offerterna och jämförelsen följer med kallelsen. När styrelsen har beslutat skickar Styrsam avtalet till {basta.firma} för underskrift, och ett tack till de andra.</p>
                </Kort>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="mt-4"><Etikett>Styrsam skickar inget till firmorna förrän styrelsen har beslutat.</Etikett></div>
      </section>

      <Kort className="mt-12">
        <p className="flex items-center gap-2 font-bold"><Ikon namn="nyckel" className="size-5 text-brass" />Därför var offerterna förseglade</p>
        <p className="mt-1">Ingen i styrelsen kunde läsa en offert före sista svarsdagen, och ingen kan flytta den dagen. Då kan ingen tipsa en bekant firma om vad de andra har lämnat. En offert som kommer för sent tas inte emot.</p>
      </Kort>

      <div className="mt-8"><Etikett>Firmorna och priserna i prototypen är påhittade.</Etikett></div>
    </div>
  )
}
