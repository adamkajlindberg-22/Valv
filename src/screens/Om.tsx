import { forening, kr } from '../data'
import { inklMoms, PRISER, prisniva, SAMF_PRISER } from '../pris'
import { Etikett, Ikon, Knapp, Kort, Sidhuvud, useApp } from '../ui'
import { Lage } from '../Shell'

// Vilka som står bakom Styrsam, var uppgifterna finns och vad det kostar. Lugnt och utan säljprat.
export function Om() {
  const { ga, ringOss } = useApp()
  const niva = prisniva(forening.typ, forening.lagenheter)
  const perAr = inklMoms(niva.exklMoms)
  const perHushallOchManad = Math.round(perAr / forening.lagenheter / 12)

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Om Styrsam"
        ingress="Styrsam hjälper styrelsen i en bostadsrättsförening eller samfällighet att hålla ordning. Styrsam förbereder. Ni beslutar och skickar. Styrsam flyttar aldrig pengar." />

      <section aria-labelledby="vilka">
        <h2 id="vilka" className="text-h3">Vilka vi är</h2>
        <p className="mt-2">Bolaget bakom Styrsam, med organisationsnummer, adress och telefonnummer, står här före lansering. En människa svarar i telefon vardagar.</p>
        <div className="mt-4"><Knapp ikon="telefon" onClick={ringOss}>Ring oss</Knapp></div>
      </section>

      <section aria-labelledby="uppgifter" className="mt-12">
        <h2 id="uppgifter" className="text-h3">Era uppgifter</h2>
        <ul className="mt-3 space-y-3">
          <li className="flex items-start gap-3"><Ikon namn="klar" className="mt-0.5 size-5 shrink-0 text-ok" /><span>Uppgifterna sparas i en datahall i Stockholm.</span></li>
          <li className="flex items-start gap-3"><Ikon namn="klar" className="mt-0.5 size-5 shrink-0 text-ok" /><span>Föreningen äger sina uppgifter. Det är inte våra.</span></li>
          <li className="flex items-start gap-3"><Ikon namn="klar" className="mt-0.5 size-5 shrink-0 text-ok" /><span>Ni kan ladda ner allt som en zip-fil, när ni vill.</span></li>
        </ul>
        <div className="mt-3"><Lage finns /></div>
      </section>

      <section aria-labelledby="prova" className="mt-12">
        <h2 id="prova" className="text-h3">Prova och säga upp</h2>
        <p className="mt-2">Ni provar gratis till efter ert nästa styrelsemöte, högst 90 dagar.</p>
        <p className="mt-2">Säger ni upp kan ni inte längre lägga till något. Men ni kan fortfarande logga in, läsa och ladda ner allt. Inget raderas.</p>
        <div className="mt-3"><Lage finns /></div>
      </section>

      <section aria-labelledby="planerat" className="mt-12">
        <h2 id="planerat" className="text-h3">Det som är planerat</h2>
        <p className="mt-2">Delarna med AI är planerade. Det gäller till exempel förslag till svar och Fråga Styrsam. De ska bara köras hos en leverantör inom EU. Leverantören får inte träna på era uppgifter.</p>
        <p className="mt-2">Inloggning med BankID är planerad. I dag loggar ni in med en kod som kommer med e-post.</p>
        <div className="mt-3"><Lage /></div>
      </section>

      <section aria-labelledby="pris" className="mt-12">
        <h2 id="pris" className="text-h3">Vad det kostar</h2>
        <Kort className="mt-4">
          <Etikett>{forening.namn}, {forening.lagenheter} lägenheter</Etikett>
          <p className="mt-1 font-serif text-h2 font-semibold tabular-nums">{kr(perAr)} om året</p>
          <p className="mt-1">Det blir ungefär {kr(perHushallOchManad)} per hushåll och månad.</p>
          <p className="mt-3 text-help text-muted">Priset är med moms. Utan moms är det {kr(niva.exklMoms)} om året.</p>
        </Kort>
        <p className="mt-4">Vi visar priset med moms, eftersom de flesta föreningar inte kan dra av momsen.</p>
        <dl className="mt-4 border-t border-line">
          {[...PRISER, ...SAMF_PRISER].map((p) => (
            <div key={p.text} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line py-3">
              <dt>{p.text}</dt>
              <dd className="text-right">
                <span className="block font-bold tabular-nums">{kr(inklMoms(p.exklMoms))} om året</span>
                <span className="block text-help text-muted tabular-nums">{kr(p.exklMoms)} utan moms</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}
