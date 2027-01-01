import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { Ikon, Knapp, Kort, Sidhuvud, Skelett, useApp, useFler } from '../ui'
import { platsText } from './motesplats'
import {
  hamtaAnsokningar, hamtaPlatser, hamtaAret, hamtaAvtal, hamtaBeslut, hamtaBesiktningar, hamtaFakturor, hamtaForslag, hamtaLan, hamtaArbeten, hamtaMoten, hamtaStammor, hamtaVemBetalar, lokalIdag, senasteBesiktningar,
  type Mig,
} from './data'
import { grupper, kalenderfil, kommande, manadsnamn, plusDagar, type Handelse, type Kallor, type Slag } from './kommande'
import { dagarText, dagarTill, ihopBelopp, klockan } from './text'
import { visaAnsokan, visaPlats } from './nyhetforslag'
import { useVersion } from './nat'

const IKON: Record<Slag, string> = { faktura: 'faktura', beslut: 'klocka', avtal: 'dokument', aret: 'hjul', mote: 'moten', stamma: 'rostkort', besiktning: 'besiktning', forslag: 'rost', lan: 'ekonomi', offert: 'offerter', ansokan: 'dorr', plats: 'parkering' }
const SLAG: Record<Slag, string> = { faktura: 'Fakturor', beslut: 'Beslut', avtal: 'Avtal', aret: 'Årets uppgifter', mote: 'Möten', stamma: 'Möten', besiktning: 'Besiktningar', forslag: 'Beslut', lan: 'Lån', offert: 'Offerter', ansokan: 'Ansökningar', plats: 'Platser' }
const nar = (d: string) => { const n = dagarTill(d); return n === 0 ? 'I dag' : n === 1 ? 'I morgon' : n > 0 ? `Om ${dagarText(n)}` : `För ${dagarText(-n)} sedan` }

export function Kalenderblad({ datum }: { datum: string }) {
  return (
    <span className={`kalblad ${dagarTill(datum) < 0 ? 'kalblad-sen' : ''}`} aria-hidden="true">
      <b>{Number(datum.slice(8, 10))}</b><span>{manadsnamn(datum).slice(0, 3)}</span>
    </span>
  )
}
const talat = (d: string) => `${Number(d.slice(8, 10))} ${manadsnamn(d)} ${d.slice(0, 4)}`

function Rad({ h, mig }: { h: Handelse; mig: Mig }) {
  const { ga } = useApp(), sen = h.datum < lokalIdag()
  return (
    <li className="!p-0" data-test="kommande-rad">
      <button onClick={() => { if (h.oppna) (h.slag === 'plats' ? visaPlats : visaAnsokan)(h.oppna); ga(h.sida) }} className="flex w-full items-start gap-4 px-4 py-4 text-left hover:bg-bg/60 sm:px-6">
        <Kalenderblad datum={h.datum} />
        <span className="min-w-0 flex-1">
          <span className="sr-only">{talat(h.datum)}. </span>
          <span className="block font-bold [overflow-wrap:anywhere]">{ihopBelopp(h.titel)}</span>
          <span className="block text-muted">{h.tid ? `Klockan ${klockan(h.tid)}${h.plats ? `, ${platsText(h.plats)}` : ''}. ` : ''}{h.text}{h.ansvarigId === mig.personId ? ' Du ansvarar.' : ''}<span className={`sm:hidden ${sen ? 'font-bold text-err' : ''}`}> {nar(h.datum).replace(/ /g, '\u00a0')}.</span></span>
        </span>
        <span className={`mt-0.5 hidden shrink-0 text-help sm:block ${sen ? 'font-bold text-err' : 'text-muted'}`}>{nar(h.datum)}</span>
        <Ikon namn={IKON[h.slag]} className="mt-0.5 hidden size-6 shrink-0 text-brass sm:block" />
      </button>
    </li>
  )
}

// En lång grupp visar de första raderna. Det som har passerat visas med det senaste först.
function Ark({ rader, mig }: { rader: Handelse[]; mig: Mig }) {
  const { visas, knapp } = useFler(rader.length, 20)
  return <><ul className="ark mt-3">{rader.slice(0, visas).map((h) => <Rad key={h.slag + h.id} h={h} mig={mig} />)}</ul>{knapp}</>
}

export async function hamtaKallor(f: string): Promise<{ k: Kallor; saknas: boolean }> {
  let saknas = false
  const tom = <T,>(p: Promise<T[]>) => p.catch(() => { saknas = true; return [] as T[] })
  const [fakt, b, av, ar, mo, st, bes, fs, lan, of, ans, pl, sjalv] = await Promise.all([
    tom(hamtaFakturor(f)), tom(hamtaBeslut(f)), tom(hamtaAvtal(f)), tom(hamtaAret(f)), tom(hamtaMoten(f)), tom(hamtaStammor(f)),
    tom(hamtaBesiktningar(f)), tom(hamtaForslag(f)), tom(hamtaLan(f)), tom(hamtaArbeten(f)), tom(hamtaAnsokningar(f)), hamtaPlatser(f).catch(() => { saknas = true; return null }),
    hamtaVemBetalar(f).catch(() => null),
  ])
  return { k: { f: fakt, b, av, ar, mo, st, bes: senasteBesiktningar(bes), fs, lan, of, ans, pl, sjalv }, saknas }
}

// Allt som har ett datum, på ett ställe. Sidan läser bara: raden ändras på sin egen sida.
export function KommandeSida({ mig, foreningId, foreningNamn, farSkriva }: { mig: Mig; foreningId: string; foreningNamn: string; farSkriva: boolean }) {
  const { ga, meddela } = useApp()
  const [data, setData] = useState<{ k: Kallor; saknas: boolean } | null>(null)
  const [version, setVersion] = useVersion()
  const [val, setVal] = useState('Allt')
  const [langreOppen, setLangreOppen] = useState(false)
  useEffect(() => { let borta = false; hamtaKallor(foreningId).then((d) => { if (!borta) setData(d) }); return () => { borta = true } }, [foreningId, version])
  const idag = lokalIdag()
  const alla = data ? kommande(data.k, idag) : []
  const slag = ['Allt', ...new Set(alla.map((h) => SLAG[h.slag]))]
  const visa = alla.filter((h) => val === 'Allt' || SLAG[h.slag] === val)
  const framat = visa.filter((h) => h.datum >= idag)
  // Det närmaste kvartalet står öppet. Resten viks ihop, så att listan inte blir sju skärmar lång på telefonen.
  const grans = plusDagar(idag, 90)
  const nara = visa.filter((h) => h.datum <= grans), langre = visa.filter((h) => h.datum > grans)
  const vik = nara.length > 0 && langre.length > 2
  const Lista = ({ rader }: { rader: Handelse[] }) => (
    <div className="space-y-10">
      {grupper(rader, idag).map((g) => (
        <section key={g.namn} aria-label={g.namn} data-test="kommande-grupp">
          <h2 className={`text-h3 ${g.sen ? 'text-err' : ''}`}>{g.namn}</h2>
          <Ark rader={g.sen ? [...g.rader].reverse() : g.rader} mig={mig} />
        </section>
      ))}
    </div>
  )
  const hamtaFil = () => {
    const url = URL.createObjectURL(new Blob([kalenderfil(framat, foreningNamn, new Date())], { type: 'text/calendar;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url; a.download = `styrsam-kommande-${idag}.ics`
    document.body.append(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
    meddela(`Kalenderfilen med ${framat.length === 1 ? 'en händelse' : `${framat.length} händelser`} är nedladdad. Öppna den, så frågar din kalender om du vill lägga till dem.`)
  }
  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Kommande" ingress={`Allt i ${foreningNamn} som har ett datum, i den ordning det kommer.`}
        forklaring={<>
          <p>Här samlas fakturor som förfaller, beslut som ska följas upp, sista dagen att säga upp ett avtal, årets uppgifter, möten, stämman, besiktningar, frågor som väntar på svar och lån som ska bindas om.</p>
          <p>Inget skrivs in på den här sidan. Tryck på en rad så kommer du till sidan där den hör hemma, och ändra den där.</p>
          <p>Kalenderfilen är en kopia av hur det ser ut i dag. Ändras ett datum i Styrsam ändras det inte i din kalender. Hämta då filen igen. De flesta kalendrar byter ut den gamla händelsen i stället för att lägga till en ny.</p>
        </>} />
      {!data && <Skelett rader={4} />}
      {data?.saknas && <Kort ton="varning" className="mb-6"><p className="font-bold">Allt gick inte att hämta, så listan kan sakna något.</p><div className="mt-4"><Knapp onClick={() => { setData(null); setVersion((v) => v + 1) }}>Försök igen</Knapp></div></Kort>}
      {data && alla.length === 0 && !data.saknas && (
        <Kort><p className="font-bold">Inget med ett datum är inlagt</p><p className="mt-1 max-w-prose text-muted">Lägg in årets uppgifter, avtalens uppsägningstider eller nästa styrelsemöte, så samlas de här.</p>{farSkriva && <div className="mt-4"><Knapp variant="primar" onClick={() => ga('aret')}>Lägg in årets uppgifter</Knapp></div>}</Kort>
      )}
      {alla.length > 0 && (
        <>
          <div className="utskrift-dold mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
            {slag.length > 2 && (
              <label className="block w-full sm:w-64">
                <span className="mb-2 block font-bold">Visa</span>
                <select className="min-h-[3.25rem] w-full rounded-card border border-kontroll bg-card px-4 text-ink" value={val} onChange={(e) => setVal(e.target.value)} data-test="kommande-val">
                  {slag.map((x) => <option key={x}>{x}</option>)}
                </select>
              </label>
            )}
            {framat.length > 0 && <Knapp ikon="kalender" onClick={hamtaFil}>Lägg i min kalender</Knapp>}
          </div>
          {Lista({ rader: vik ? nara : visa })}
          {vik && (
            <details className="mt-10 border-y border-line" data-test="kommande-langre" open={langreOppen} onToggle={(e) => setLangreOppen(e.currentTarget.open)}>
              <summary className="min-h-14 cursor-pointer py-3"><span><span className="block font-serif text-h4">Längre fram</span><span className="block text-muted">{langre.length} saker, efter {talat(grans)}</span></span></summary>
              <div className="pb-8 pt-4">{Lista({ rader: langre })}</div>
            </details>
          )}
          <div className="utskrift-dold mt-8"><Knapp variant="lank" onClick={() => { flushSync(() => setLangreOppen(true)); window.print() }}>Skriv ut listan</Knapp></div>
        </>
      )}
    </div>
  )
}

// De närmaste datumen, i spalten bredvid det som väntar på Idag. Mötet står redan i en egen ruta.
export function Framover({ mig, kallor }: { mig: Mig; kallor: Kallor }) {
  const { ga } = useApp()
  const idag = lokalIdag()
  const nara = kommande({ ...kallor, bes: senasteBesiktningar(kallor.bes) }, idag).filter((h) => h.datum >= idag).slice(0, 4)
  return (
    <section aria-labelledby="idag-framover" className="ark-ruta" data-test="idag-framover">
      <h2 id="idag-framover" className="text-h4">Framöver</h2>
      {nara.length === 0 && <p className="mt-1 text-muted">Inget annat med ett datum är inlagt.</p>}
      <ul className="mt-3 space-y-3">
        {nara.map((h) => (
          <li key={h.slag + h.id} className="flex items-start gap-3">
            <Kalenderblad datum={h.datum} />
            <span className="min-w-0">
              <span className="sr-only">{talat(h.datum)}. </span>
              <span className={`font-bold leading-snug ${h.slag === 'faktura' ? 'block' : 'line-clamp-2'}`}>{ihopBelopp(h.titel)}</span>
              <span className="block text-help text-muted">{h.text}{h.ansvarigId === mig.personId ? ' Du ansvarar.' : ''}</span>
            </span>
          </li>
        ))}
      </ul>
      <button className="mt-1 min-h-12 font-bold underline decoration-brass decoration-2 underline-offset-4" onClick={() => ga('kommande')}>Se allt som kommer</button>
    </section>
  )
}
