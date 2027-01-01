import { useEffect, useState, type ReactNode } from 'react'
import { lgh } from './lgh'
import { Knapp, Kort, Punktlista, Sidhuvud, Sigill, Skelett, useApp } from '../ui'
import {
  hamtaAnsokningar, hamtaPlatser, hamtaArenden, hamtaAret, hamtaAttestgrans, hamtaAvtal, hamtaBeslut, hamtaDokument, hamtaFakturor, hamtaLeverantorer, hamtaStyrelsen, hamtaVemBetalar, lokalIdag,
  type Arsuppgift, type Dok, type Ledamot, type Leverantor, type LiveArende, type LiveAvtal, type LiveBeslut, type LiveFaktura,
} from './data'
import { kolla, underlagsrad, vantar, type Ansokan } from './ansokan'
import { platsnamn, vantarPaStyrelsen, type Vantar } from './platser'
import { dagIhop as dag, dagarText, dagarTill, datumIhop as datumMedAr, felText, gemen, kr } from './text'
import { avtalsdag, uppsagningText } from './hjalp'
import { useVersion } from './nat'

// Hur långt fram underlaget ser: det som ska vara gjort före mötet efter nästa.
const FRAMAT_DAGAR = 60

type Data = {
  f: LiveFaktura[]; a: LiveArende[]; b: LiveBeslut[]; av: LiveAvtal[]; ar: Arsuppgift[]
  lev: Leverantor[]; ans: Ansokan[]; pl: Vantar[]; d: Dok[]; styrelsen: Ledamot[]; grans: number; sjalv: boolean | null
}

function Punkt({ rubrik, antal, children }: { rubrik: string; antal: number; children: ReactNode }) {
  // En tom rubrik säger inget. De tomma samlas i en mening längst ner i stället.
  if (antal === 0) return null
  return (
    <section>
      <h2 className="flex items-baseline gap-3 text-h3">{rubrik}<span className="font-serif text-h4 font-semibold text-muted">{antal}</span></h2>
      <ul className="ark mt-3">{children}</ul>
    </section>
  )
}

/* Underlag till nästa styrelsemöte: allt som väntar på ett beslut eller en uppföljning, samlat på en sida att
   skriva ut eller visa på mötet. Sidan säger bara det som står i Styrsam i dag och föreslår inga beslut. */
export function Underlag({ foreningId, foreningNamn }: { foreningId: string; foreningNamn: string }) {
  const { ga } = useApp()
  const [d, setD] = useState<Data | null>(null)
  const [fel, setFel] = useState('')
  const [version] = useVersion()
  useEffect(() => {
    let borta = false
    Promise.all([hamtaFakturor(foreningId), hamtaArenden(foreningId), hamtaBeslut(foreningId), hamtaAvtal(foreningId), hamtaAret(foreningId),
      hamtaLeverantorer(foreningId).catch(() => []), hamtaDokument(foreningId).catch(() => []), hamtaStyrelsen(foreningId).catch(() => []),
      hamtaAttestgrans(foreningId), hamtaVemBetalar(foreningId).catch(() => null), hamtaAnsokningar(foreningId).catch(() => [] as Ansokan[]), hamtaPlatser(foreningId).catch(() => null)])
      .then(([f, a, b, av, ar, lev, dok, styrelsen, grans, sjalv, ans, pl]) => { if (!borta) setD({ f, a, b, av, ar, lev, ans: ans.filter(vantar), pl: pl ? vantarPaStyrelsen(pl, lokalIdag()) : [], d: dok, styrelsen, grans, sjalv }) },
        (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const namn = (id: string | null) => d?.styrelsen.find((l) => l.personId === id)?.namn ?? null
  const sparrade = d?.f.filter((f) => f.status === 'sparrad') ?? []
  const attAttestera = d?.f.filter((f) => f.status === 'att_attestera') ?? []
  const attBetala = d?.sjalv === true ? d.f.filter((f) => f.status === 'attesterad' && !f.betald && !f.blockerad) : []
  const fakturor = [...sparrade, ...attAttestera, ...attBetala]
  const summa = (l: LiveFaktura[]) => kr(l.reduce((s, f) => s + f.belopp, 0))
  const ansokningar = d?.ans ?? [], platser = d?.pl ?? []
  // En ansökan står en gång, under Ansökningar, och inte också som ärende.
  const arenden = (d?.a ?? []).filter((a) => !ansokningar.some((x) => x.arendeId === a.id)).sort((x, y) => x.skapad.localeCompare(y.skapad))
  const beslut = d?.b ?? []
  const avtal = d?.av.filter((a) => { const n = avtalsdag(a); return !!n && dagarTill(n) <= FRAMAT_DAGAR + 30 && dagarTill(n) >= -30 }) ?? []
  const aret = d?.ar.filter((u) => dagarTill(u.datum) <= FRAMAT_DAGAR) ?? []
  const bankgiron = d?.lev.filter((l) => l.foreslagetBankgiro) ?? []
  const radering = d?.d.filter((x) => x.borttagen && x.raderingBegardAv) ?? []
  const ovrigt = bankgiron.length + radering.length
  // Det som inget har, i en mening i stället för en rubrik med en nolla var.
  const tomma = [
    fakturor.length === 0 && 'fakturor', ansokningar.length === 0 && 'ansökningar', arenden.length === 0 && 'ärenden från medlemmarna', beslut.length === 0 && 'beslut att följa upp',
    avtal.length === 0 && 'avtal att säga upp', aret.length === 0 && 'årets uppgifter',
  ].filter((x): x is string => !!x)
  const inget = !!d && ovrigt + fakturor.length + ansokningar.length + platser.length + arenden.length + beslut.length + avtal.length + aret.length === 0
  const lista = (l: string[]) => l.length === 1 ? l[0] : `${l.slice(0, -1).join(', ')} eller ${l[l.length - 1]}`

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('moten')} titel="Underlag till nästa möte"
        ingress={`${foreningNamn}, ${datumMedAr(lokalIdag())}. Det som väntar på styrelsen just nu.`}
        forklaring={<p>Sidan samlar det som står i Styrsam i dag: fakturor, ansökningar, ärenden, beslut, avtal och årets uppgifter. Den föreslår inga beslut. Skriv ut den eller visa den på mötet, och skriv in besluten under Beslut att följa upp efteråt.</p>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {!d && !fel && <Skelett rader={4} />}
      {d && (
        <>
          {!inget && <div className="mb-10"><Knapp variant="primar" onClick={() => window.print()}>Skriv ut underlaget</Knapp></div>}
          <div className="space-y-10">
            <Punkt rubrik="Fakturor" antal={fakturor.length}>
              {sparrade.map((f) => (
                <li key={f.id}>
                  <p className="font-bold text-err">{f.leverantor}, {kr(f.belopp)}. Spärrad.</p>
                  <p className="text-muted">{f.sparrSkal} Förfaller {dag(f.forfaller)}.</p>
                </li>
              ))}
              {attAttestera.length > 0 && (
                <li>
                  <p className="font-bold">{attAttestera.length === 1 ? 'En faktura väntar på attest' : `${attAttestera.length} fakturor väntar på attest`}, {summa(attAttestera)}</p>
                  <Punktlista className="mt-1 text-muted" rader={attAttestera} resten="Fakturor" rad={(f) => <>{f.leverantor}, {kr(f.belopp)}, förfaller {dag(f.forfaller)}{f.belopp > d.grans ? '. Över attestgränsen, kräver två ledamöter' : ''}</>} />
                </li>
              )}
              {attBetala.length > 0 && (
                <li>
                  <p className="font-bold">{attBetala.length === 1 ? 'En attesterad faktura är inte markerad som betald' : `${attBetala.length} attesterade fakturor är inte markerade som betalda`}, {summa(attBetala)}</p>
                  <Punktlista className="mt-1 text-muted" rader={attBetala} resten="Fakturor, Att betala" rad={(f) => <>{f.leverantor}, {kr(f.belopp)}, {dagarTill(f.forfaller) < 0 ? 'förföll' : 'förfaller'} {dag(f.forfaller)}</>} />
                </li>
              )}
            </Punkt>

            <Punkt rubrik="Ansökningar att besluta om" antal={ansokningar.length}>
              {ansokningar.map((a) => {
                const kvar = kolla(a).filter((p) => !a.kollat.includes(p.id))
                return (
                  <li key={a.id} data-test="underlag-ansokan">
                    <p className="font-bold">{underlagsrad(a)}</p>
                    {a.beskrivning && <p className="max-w-prose whitespace-pre-line">{a.beskrivning}</p>}
                    <p className="text-muted">Kom in {dag(a.skapad)}{a.svarSenast ? `. Ska besvaras senast ${dag(a.svarSenast)}` : ''}.{a.status === 'kompletteras' ? ' Medlemmen har blivit ombedd att komplettera.' : ''}</p>
                    <p className="text-muted">{kvar.length === 0 ? 'Allt som brukar behöva kollas är avbockat.' : !a.kollat.length ? 'Inget av det som brukar behöva kollas är avbockat än.' : `Inte avbockat än: ${kvar.map((p) => gemen(p.text)).join(', ')}.`}</p>
                  </li>
                )
              })}
            </Punkt>

            {platser.length > 0 && <Punkt rubrik="Platser att fördela" antal={platser.length}>
              {platser.map(({ typ, plats, ko }) => (
                <li key={plats.id} data-test="underlag-plats">
                  <p className="font-bold">{platsnamn(plats)}</p>
                  <p className="text-muted">{typ === 'ja' ? `${ko.namn}, ${lgh(ko.lagenhet)}, har tackat ja och väntar på platsen.` : typ === 'sent' ? `${ko.namn} skulle ha svarat ${dag(ko.svaraSenast!)}.` : `Ledig. ${ko.namn}, ${lgh(ko.lagenhet)}, står på tur och har köat sedan ${datumMedAr(ko.kodatum)}.`}</p>
                </li>
              ))}
            </Punkt>}

            <Punkt rubrik="Ärenden från medlemmarna" antal={arenden.length}>
              {arenden.map((a) => (
                <li key={a.id}>
                  <p className="font-bold">{a.rubrik}</p>
                  <p className="text-muted">
                    Kom in {dag(a.skapad)}{a.avsandare ? `, från ${a.avsandare}` : ''}.{' '}
                    {!a.vantar && a.besvarad ? `Besvarat ${dag(a.besvarad)}, inte avslutat.` : a.besvarad ? 'Medlemmen har skrivit igen och väntar på svar.' : `Har väntat i ${dagarText(Math.max(0, -dagarTill(a.skapad)))} utan svar.`}
                  </p>
                </li>
              ))}
            </Punkt>

            <Punkt rubrik="Beslut att följa upp" antal={beslut.length}>
              {beslut.map((b) => {
                const sen = b.uppfoljning ? dagarTill(b.uppfoljning) < 0 : false
                return (
                  <li key={b.id}>
                    <p className="max-w-prose font-bold">{b.text}</p>
                    <p className={sen ? 'font-bold text-err' : 'text-muted'}>
                      {namn(b.ansvarigId) ? `${namn(b.ansvarigId)} är ansvarig.` : 'Ingen är ansvarig.'}{' '}
                      {b.uppfoljning ? (sen ? `Skulle ha följts upp ${dag(b.uppfoljning)}.` : `Följs upp ${dag(b.uppfoljning)}.`) : 'Ingen dag för uppföljning.'}
                    </p>
                  </li>
                )
              })}
            </Punkt>

            <Punkt rubrik="Avtal att ta ställning till" antal={avtal.length}>
              {avtal.map((a) => (
                <li key={a.id}>
                  <p className="font-bold">{a.motpart}</p>
                  <p className={dagarTill(avtalsdag(a)!) <= 30 ? 'font-bold text-err' : 'text-muted'}>{uppsagningText(a)}</p>
                </li>
              ))}
            </Punkt>

            <Punkt rubrik="Årets uppgifter de närmaste två månaderna" antal={aret.length}>
              {aret.map((u) => (
                <li key={u.id} className="flex flex-wrap items-baseline gap-x-4">
                  <span className="min-w-48 flex-1 font-bold">{u.text}</span>
                  <span className={dagarTill(u.datum) < 0 ? 'font-bold text-err' : 'text-muted'}>
                    {dagarTill(u.datum) < 0 ? `Skulle ha varit klart ${dag(u.datum)}` : dag(u.datum)}{namn(u.ansvarigId) ? `, ${namn(u.ansvarigId)}` : ', ingen ansvarig'}
                  </span>
                </li>
              ))}
            </Punkt>

            {ovrigt > 0 && (
              <Punkt rubrik="Väntar på en ledamot till" antal={ovrigt}>
                {bankgiron.map((l) => (
                  <li key={l.id}>
                    <p className="font-bold">Bankgirot till {l.namn}</p>
                    <p className="text-muted">{namn(l.foreslagetAv) ?? 'En ledamot'} har lagt in {l.foreslagetBankgiro}. En annan ledamot behöver godkänna det under Leverantörer.</p>
                  </li>
                ))}
                {radering.map((x) => (
                  <li key={x.id}>
                    <p className="font-bold">Radera ”{x.titel}” för gott</p>
                    <p className="text-muted">{namn(x.raderingBegardAv) ?? 'En ledamot'} har bett om det. Det raderas bara om en ledamot till säger ja under Dokument.</p>
                  </li>
                ))}
              </Punkt>
            )}
            {inget && (
              <div className="flex items-center gap-5 py-2">
                <Sigill className="size-16 shrink-0" />
                <p className="max-w-prose">Inget väntar på styrelsen just nu: inga fakturor, ansökningar, ärenden, beslut, avtal eller årets uppgifter att ta upp.</p>
              </div>
            )}
            {tomma.length > 0 && !inget && <p className="max-w-prose text-muted" data-test="tomma">Inget att ta upp om {lista(tomma)}.</p>}
          </div>
          <p className="mt-10 max-w-prose text-help text-muted">Underlaget visar läget {datumMedAr(lokalIdag())}. Det som ändras efter det syns i Styrsam.</p>
        </>
      )}
    </div>
  )
}
