import { Ikon, Knapp, Kort, useApp } from '../ui'
import { arLasLage, iRespit, type Abonnemang } from './data'
import { dagIhop as dag, dagarText, dagarTill, datumIhop as datumMedAr, kr } from './text'

// Det som abonnemanget visar på andra sidor än sin egen: rutan vid läsläge och kortet på Idag.

/* ---------------------------------------------------------------- läsläge */

// Vem som får beställa: ordföranden och firmatecknarna direkt, andra ordinarie ledamöter med ett styrelsebeslut.
export type BestallRatt = 'fri' | 'beslut' | 'nej'

// Visas överst på varje sida när Styrsam är i läsläge. Säger vad som gäller och hur föreningen kommer ur det.
export function LasRuta({ ab, bestallRatt }: { ab: Abonnemang; bestallRatt: BestallRatt }) {
  const farBestalla = bestallRatt !== 'nej'
  const { ga, sida } = useApp()
  // En begäran om att allt raderas ska alla i styrelsen se, på varje sida, tills den är genomförd eller tillbakatagen.
  if (ab.raderingBegard) return (
    <Kort ton="varning" className="mb-8">
      <p className="flex items-center gap-2 font-bold text-err"><Ikon namn="varning" className="size-5" />Allt om föreningen ska raderas</p>
      <p className="mt-2">{ab.raderingBegardAv ?? 'Någon i styrelsen'} har begärt att allt raderas ur Styrsam. Det sker tidigast {datumMedAr(ab.raderas ?? '')}, och sedan går inget att få tillbaka.</p>
      <p className="mt-2 text-muted">Ladda ner det ni vill spara under Meny, Föreningen. {farBestalla ? 'Ska uppgifterna vara kvar tar du tillbaka begäran.' : 'Ska uppgifterna vara kvar tar en ordinarie ledamot tillbaka begäran.'}</p>
      {sida !== 'abonnemang' && farBestalla && <div className="mt-4"><Knapp onClick={() => ga('abonnemang')}>Se begäran</Knapp></div>}
    </Kort>
  )
  if (!arLasLage(ab.lage)) return null
  const fakturan = ab.lage === 'last'
  return (
    <Kort ton="varning" className="mb-8">
      <p className="flex items-center gap-2 font-bold text-err"><Ikon namn="varning" className="size-5" />Styrsam är i läsläge</p>
      <p className="mt-2">
        {fakturan
          ? `Fakturan på ${kr(ab.fakturaBelopp ?? 0)} förföll ${dag(ab.fakturaForfaller ?? ab.provTill)} och är inte betald. `
          : ab.slutar ? `Föreningen sade upp Styrsam, och abonnemanget tog slut ${dag(ab.slutar)}. ` : `Provperioden slutade ${dag(ab.provTill)}. `}
        Ni kan läsa och ta ut allt som finns här, men inte lägga till något nytt. {ab.raderas ? `Uppgifterna finns kvar till ${datumMedAr(ab.raderas)}.` : 'Ingenting har raderats.'}
      </p>
      {iRespit(ab) && ab.respitTill && (
        <p className="mt-2">Fakturor som väntar kan attesteras, och medlemmar kan få svar, till och med {dag(ab.respitTill)}.</p>
      )}
      <p className="mt-2 text-muted">
        {fakturan
          ? 'När betalningen har kommit fram öppnas Styrsam igen, oftast inom två arbetsdagar.'
          : farBestalla ? 'När föreningen har beställt öppnas Styrsam igen direkt.' : 'En ordinarie ledamot i styrelsen beställer Styrsam under Meny, Föreningen.'}
        {' '}Medlemmarnas formulär fungerar som vanligt.
      </p>
      {sida !== 'abonnemang' && (fakturan || farBestalla) && (
        <div className="mt-4"><Knapp onClick={() => ga('abonnemang')}>{fakturan ? 'Se fakturan' : 'Beställ Styrsam'}</Knapp></div>
      )}
    </Kort>
  )
}

/* ---------------------------------------------------------------- på Idag */

// Provperioden och en obetald faktura syns på Idag. Allt annat om abonnemanget finns på sin egen sida.
export function ProvKort({ ab }: { ab: Abonnemang }) {
  const { ga } = useApp()
  if (ab.lage === 'prov') {
    const n = Math.max(0, dagarTill(ab.provTill))
    const snart = n <= 14
    return (
      <Kort>
        <p className="font-bold">{n === 0 ? 'Provperioden slutar i dag.' : `Ni provar Styrsam till ${dag(ab.provTill)}, ${dagarText(n)} kvar.`}</p>
        <p className="mt-1 text-muted">{snart
          ? 'Vill ni fortsätta beställer en ordinarie ledamot Styrsam i appen. Det tar fem minuter. Gör ni inget kan ni fortfarande läsa och ta ut allt efteråt.'
          : 'Det kostar ingenting att prova. Inget betalas om ni inte beställer.'}</p>
        <div className="mt-4"><Knapp onClick={() => ga('abonnemang')}>{snart ? 'Beställ Styrsam' : 'Läs om abonnemanget'}</Knapp></div>
      </Kort>
    )
  }
  if (ab.lage === 'obetald' && ab.fakturaForfaller) {
    const kvar = Math.max(0, 60 + dagarTill(ab.fakturaForfaller))
    return (
      <Kort ton="varning">
        <p className="flex items-center gap-2 font-bold text-err"><Ikon namn="varning" className="size-5" />Fakturan för Styrsam är inte betald</p>
        <p className="mt-1">Fakturan på {kr(ab.fakturaBelopp ?? 0)} förföll {dag(ab.fakturaForfaller)}. {kvar > 0 ? <>Är den inte betald om {dagarText(kvar)} går Styrsam över till läsläge.</> : 'Är den inte betald i dag går Styrsam över till läsläge.'} Ingenting raderas.</p>
        <div className="mt-4"><Knapp onClick={() => ga('abonnemang')}>Se fakturan</Knapp></div>
      </Kort>
    )
  }
  return null
}
