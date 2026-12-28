import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  dagarTill, datumText, forsaljning, kr, medlemmar, overlatelseavgift, pantsattaLagenheter, pantsattningar,
  pantsattningsavgift, prisbasbelopp,
} from '../data'
import { Etikett, Ikon, Knapp, Kort, Markning, Sidhuvud, useApp } from '../ui'
import { Kallor } from '../prototypdelar'
import { Lage, Planerat } from '../Shell'
import { kort, lista, t } from '../motion'

const f = forsaljning
const kopareText = `${f.kopare[0].split(' ')[0]} och ${f.kopare[1]}`

// När en lägenhet säljs: medlemsprövningen, pantsättningarna och avgifterna, på ett ställe.
export function Forsaljning() {
  const { ga, meddela } = useApp()
  const [beslut, setBeslut] = useState<'inget' | 'signeras'>('inget')
  const dagar = dagarTill(f.beskedSenast)

  const bevilja = () => {
    setBeslut('signeras')
    meddela('Beslutet går till Erik för den andra underskriften. Du kan ångra en kort stund.', () => setBeslut('inget'))
  }

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('medlemmar')} titel="Köp och försäljning"
        ingress="När en lägenhet säljs prövar styrelsen köparna som medlemmar. Styrsam går igenom underlaget och skriver ett utkast till beskedet. Styrelsen beslutar och skickar." />
      <div className="-mt-4 mb-8"><Lage /></div>

      <section aria-labelledby="salt" className="rounded-card border border-brass/60 bg-card p-5 sm:p-6">
        <Markning ton="mässing"><Ikon namn="hjul" className="size-4" />Besked senast {datumText(f.beskedSenast)}, om {dagar} dagar</Markning>
        <h2 id="salt" className="mt-3 text-h3">Lägenhet {f.lgh} är såld</h2>
        <p className="mt-2">{f.saljare} säljer till {kopareText} för {kr(f.pris)}. Tillträdet är {datumText(f.tilltrade)}. Mäklaren, {f.maklare}, vill ha styrelsens besked senast {datumText(f.beskedSenast)}.</p>

        <h3 className="mt-6 font-bold">Det här har Styrsam gått igenom</h3>
        <ul className="mt-3 space-y-3">
          {f.kontroller.map((k) => (
            <li key={k.text} className="flex items-start gap-3">
              <Ikon namn="klar" className="mt-0.5 size-5 shrink-0 text-ok" />
              <span className="min-w-0 flex-1">{k.text} <span className="text-help text-muted">({k.kalla})</span></span>
            </li>
          ))}
        </ul>

        <div data-ai-genererat="true" className="mt-6 rounded-card border border-brass/50 bg-brass-soft p-4 sm:p-5">
          <Markning ton="mässing">Bedömning skriven av AI. Styrelsen beslutar</Markning>
          <p className="mt-3">{f.bedomning}</p>
          <div className="mt-4 border-t border-brass/30 pt-4"><Kallor kallor={f.kallor} rubrik="Det här bygger bedömningen på" /></div>
        </div>

        <p className="mt-5 text-muted">Från 1 januari 2027 får föreningen också säga nej om köparen, eller någon som ska bo i lägenheten, har begått brott som skulle göra boendet sämre för grannarna på ett sätt som de inte ska behöva tåla (2 kap. 3 §). Styrsam söker inte i några register. Vet styrelsen något sådant tas frågan upp på ett möte.</p>

        <div className="mt-6">
          <AnimatePresence mode="wait" initial={false}>
            {beslut === 'inget' ? (
              <motion.div key="val" exit={{ opacity: 0 }} transition={t('snabb')} className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <Knapp variant="primar" onClick={bevilja}>Bevilja medlemskap</Knapp>
                <Knapp variant="lank" onClick={() => meddela(`Ett utkast till mejl till ${f.maklare.split(',')[0]} ligger klart. Du skickar det när du har läst det.`)}>Be mäklaren om mer underlag</Knapp>
              </motion.div>
            ) : (
              <motion.div key="klar" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={t('normal')}>
                <Kort ton="klar">
                  <p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Du har skrivit under. Väntar på Erik</p>
                  <p className="mt-1">När Erik har skrivit under är beskedet klart att skicka till mäklaren och köparna. Den {datumText(f.tilltrade)} påminner Styrsam er om att föra in {kopareText} i medlemsförteckningen och be förvaltaren avisera överlåtelseavgiften på {kr(overlatelseavgift)}.</p>
                </Kort>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="mt-4"><Etikett>Vill styrelsen säga nej tas frågan upp på ett möte, och beslutet ska ha ett skäl. Köparna kan då vända sig till hyresnämnden inom en månad.</Etikett></div>
      </section>

      <section aria-labelledby="pant" className="mt-12">
        <h2 id="pant" className="text-h3">Pantsättningar</h2>
        <p className="mt-1 text-muted">{pantsattaLagenheter} av {medlemmar.length} lägenheter är pantsatta. När en bank skickar en underrättelse till föreningen antecknas pantsättningen i lägenhetsförteckningen, som förvaltaren för.</p>
        <Planerat>Styrsam visar pantsättningarna men för inte lägenhetsförteckningen. Ett fel i den kan föreningen bli skadeståndsskyldig för.</Planerat>
        <motion.ul variants={lista} initial="dold" animate="synlig" className="mt-4 border-t border-line">
          {pantsattningar.map((p) => (
            <motion.li key={p.lgh + p.panthavare} variants={kort} className="flex flex-col gap-1 border-b border-line py-4 sm:flex-row sm:items-baseline sm:gap-4">
              <span className="shrink-0 font-serif font-semibold tabular-nums sm:w-36">Lägenhet {p.lgh}</span>
              <span className="min-w-0 flex-1">
                <span className="block">{p.panthavare}</span>
                <span className="block text-help text-muted">Underrättelsen kom {datumText(p.underrattad)}. Antecknad av förvaltaren {datumText(p.antecknad)}.</span>
              </span>
              {p.ny && <span><Markning ton="klar">Ny i dag</Markning></span>}
            </motion.li>
          ))}
        </motion.ul>
        <p className="mt-3 text-help text-muted">Pantsättningsavgiften, {kr(pantsattningsavgift)}, kommer med nästa avi.</p>
        <Kort className="mt-5">
          <p className="font-bold">Om bostadsrättsregistret</p>
          <p className="mt-1">Lantmäteriets nya bostadsrättsregister ska med tiden ta över pantsättningarna. Det är planerat till någon gång runt 2028–2030. Till dess gäller föreningens egen lägenhetsförteckning. Banken underrättar föreningen precis som i dag.</p>
          <div className="mt-3"><Knapp variant="lank" onClick={() => ga('registret')}>Se hur registret förbereds</Knapp></div>
        </Kort>
      </section>

      <section aria-labelledby="bevakning" className="mt-12">
        <h2 id="bevakning" className="text-h3">Bevakning av avgifter</h2>
        <Kort ton="klar" className="mt-4">
          <p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Ingen bank behöver varnas i dag</p>
          <p className="mt-1">Har en pantsatt lägenhet mer än en månads avgift obetald i över två veckor ska föreningen säga till banken. Annars kan föreningen förlora rätten att få betalt före banken om lägenheten måste säljas. Styrsam kontrollerar det varje morgon. Behövs en varning skriver Styrsam ett utkast, och styrelsen skickar det till banken.</p>
          <div className="mt-4 border-t border-line pt-4">
            <Kallor rubrik="Det här säger lagen" kallor={[{ namn: 'Bostadsrättslagen 7 kap. 31 §', utdrag: 'Har föreningen underrättats om att en bostadsrätt är pantsatt, skall föreningen utan dröjsmål underrätta panthavaren om bostadsrättshavaren har obetalda avgifter till föreningen till ett belopp som överstiger vad som av årsavgiften belöper på en månad och bostadsrättshavaren dröjer med betalningen mer än två veckor från förfallodagen.' }]} />
          </div>
        </Kort>
      </section>

      <section aria-labelledby="avgifter" className="mt-12">
        <h2 id="avgifter" className="text-h3">Avgifterna 2027</h2>
        <dl className="mt-4 border-t border-line">
          <div className="flex flex-wrap justify-between gap-x-4 border-b border-line py-4">
            <dt><span className="block font-bold">Överlåtelseavgift</span><span className="block text-help text-muted">Betalas av köparen.</span></dt>
            <dd className="font-serif text-h4 font-semibold tabular-nums">{kr(overlatelseavgift)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-4 border-b border-line py-4">
            <dt><span className="block font-bold">Pantsättningsavgift</span><span className="block text-help text-muted">Betalas av den som pantsätter.</span></dt>
            <dd className="font-serif text-h4 font-semibold tabular-nums">{kr(pantsattningsavgift)}</dd>
          </div>
        </dl>
        <p className="mt-3 text-help text-muted">2,5 och 1 procent av prisbasbeloppet 2027, {kr(prisbasbelopp)}, enligt stadgarna § 9. Styrsam räknar om när prisbasbeloppet ändras.</p>
      </section>

      <div className="mt-8"><Etikett>Köpare, mäklare och banker i prototypen är påhittade.</Etikett></div>
    </div>
  )
}
