import { FRAGA_OM } from './genvag'
import { useMemo, useState } from 'react'
import { DelaKnapp, Falt, Ikon, Knapp, Kort, Markning, Stampel, inmatning, useApp, useFler } from '../ui'
import { ANGRA_BETALD_DAGAR, arOrdinarie, fakturaInteBetald, lokalIdag, sparaVemBetalar, type LiveFaktura, type Mig } from './data'
import { forsta, listpapper, listtext, summa, URVAL, valj, type Urval } from './forvaltarlista.ts'
import { skrivUtPapper } from './papper.ts'
import { dag, dagarTill, felText, kr } from './text'
import { oppnaFil } from './hjalp'
import { StoppaFaktura } from './Bedrageri'

// Revisorn frågar styrelsen om en faktura. Sidan Revisorns frågor öppnas med fakturan vald.

// Beloppet så som det skrivs i banken: utan mellanslag, med komma och två decimaler.
const bankbelopp = (n: number) => n.toFixed(2).replace('.', ',')
const fornamn = (namn: Record<string, string>, id: string | null) => (id ? namn[id]?.split(' ')[0] ?? 'en ledamot' : 'en ledamot')

// Frågan ställs en gång. Svaret avgör om attesterade fakturor visas som en lista att betala.
export function VemBetalar({ foreningId, klar }: { foreningId: string; klar: (sjalv: boolean) => void }) {
  const { meddela, meddelaFel } = useApp()
  const [sparar, setSparar] = useState(false)
  const svara = async (sjalv: boolean) => {
    setSparar(true)
    try {
      await sparaVemBetalar(foreningId, sjalv)
      meddela(sjalv ? 'Sparat. Attesterade fakturor står nu under Att betala tills någon har betalat dem.' : 'Sparat. Styrsam visar vilka fakturor som är attesterade, och förvaltaren betalar dem.')
      klar(sjalv)
    } catch (e) { meddelaFel(`Svaret sparades inte. ${felText(e)}`) }
    setSparar(false)
  }
  return (
    <Kort>
      <p className="font-bold">Vem betalar föreningens fakturor?</p>
      <p className="mt-1 text-muted">Betalar styrelsen själv i banken visar Styrsam vad som ska betalas, med bankgiro och OCR-nummer att kopiera. Det går att ändra under Meny, Föreningen.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Knapp disabled={sparar} onClick={() => svara(true)}>Vi betalar själva</Knapp>
        <Knapp disabled={sparar} onClick={() => svara(false)}>Förvaltaren betalar</Knapp>
      </div>
    </Kort>
  )
}

// Betalar förvaltaren behöver förvaltaren veta vad som är attesterat. Styrelsen lämnar listan själv, Styrsam skickar den inte.
function TillForvaltaren({ fakturor, namn, forening }: { fakturor: LiveFaktura[]; namn: Record<string, string>; forening: string }) {
  const { meddela, meddelaFel } = useApp()
  const idag = lokalIdag()
  const [urval, setUrval] = useState<Urval>(() => forsta(fakturor, idag))
  const lista = useMemo(() => valj(fakturor, urval, idag), [fakturor, urval, idag])
  const text = useMemo(() => listtext(lista, namn, forening, idag), [lista, namn, forening, idag])
  const skrivUt = () => { if (!skrivUtPapper(window.open('', '_blank'), listpapper(lista, namn, forening, idag))) meddelaFel('Webbläsaren stoppade utskriften. Tillåt popupfönster för Styrsam och försök igen.') }
  const kopiera = async () => {
    try { await navigator.clipboard.writeText(text); meddela('Listan är kopierad. Klistra in den i ett mejl till förvaltaren.') }
    catch { meddelaFel('Det gick inte att kopiera. Skriv ut listan i stället.') }
  }
  return (
    <div data-test="till-forvaltaren"><Kort>
      <h2 className="text-h3">Listan till förvaltaren</h2>
      <p className="mt-1 max-w-prose text-muted">Vad styrelsen har attesterat, med belopp, bankgiro och vem som attesterade. Styrsam skickar den inte, det gör ni.</p>
      <div className="mt-4 max-w-md">
        <Falt etikett="Vilka fakturor">
          <select className={inmatning} value={urval} onChange={(e) => setUrval(e.target.value as Urval)}>
            {URVAL.map((u) => <option key={u.id} value={u.id}>{u.namn}</option>)}
          </select>
        </Falt>
      </div>
      <p className="mt-3 font-bold" role="status">{lista.length === 0 ? 'Inga fakturor att lämna.' : `${lista.length === 1 ? 'En faktura' : `${lista.length} fakturor`}, ${kr(summa(lista))} tillsammans.`}</p>
      {lista.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Knapp ikon="dokument" onClick={skrivUt}>Skriv ut listan</Knapp>
          <Knapp onClick={kopiera}>Kopiera listan</Knapp>
          <DelaKnapp om="listan till förvaltaren" titel={`Attesterade fakturor, ${forening}`} text={text} />
        </div>
      )}
    </Kort></div>
  )
}

// Det som är attesterat och inte betalt. Styrsam flyttar aldrig pengar: den som har betalat i banken säger till här.
export function AttBetala({ visa, fakturor: attesterade, betalda, sjalv, satSjalv, namn, mig, foreningId, foreningNamn, farBetala, farSkriva, vantar, markera, ladda, farAvvisa, avvisad, falsk }: {
  visa: string; fakturor: LiveFaktura[]; betalda: LiveFaktura[]; sjalv: boolean | null; satSjalv: (s: boolean) => void
  namn: Record<string, string>; mig: Mig; foreningId: string; foreningNamn: string; farBetala: boolean; farSkriva: boolean
  vantar: Record<string, string>; markera: (f: LiveFaktura) => void; ladda: () => void
  farAvvisa: (f: LiveFaktura) => boolean; avvisad: (f: LiveFaktura, ratta: boolean) => void; falsk: (f: LiveFaktura) => void
}) {
  const { ga, meddela, meddelaFel } = useApp()
  // Attesterade innan leverantören spärrades. De ska inte betalas och står för sig.
  const fakturor = attesterade.filter((f) => !f.blockerad), stoppade = attesterade.filter((f) => f.blockerad)
  // visa: fakturan man valde i Sök. Listan öppnas så långt att den är med.
  const plats = (l: LiveFaktura[]) => l.findIndex((f) => f.id === visa) + 1
  const [visarBetalda, setVisarBetalda] = useState(() => plats(betalda) > 0)
  const lista = useFler(fakturor.length, 25, plats(fakturor)), klara = useFler(betalda.length, 25, plats(betalda))
  const fragaOm = (id: string) => { try { sessionStorage.setItem(FRAGA_OM, 'faktura:' + id) } catch { /* formuläret öppnas ändå */ } ga('revisorsfragor') }
  const [angrar, setAngrar] = useState('')
  const kopiera = async (text: string, vad: string) => {
    try { await navigator.clipboard.writeText(text); meddela(`${vad} är kopierat.`) }
    catch { meddela('Det gick inte att kopiera. Markera texten och kopiera den själv.') }
  }
  const inteBetald = async (f: LiveFaktura) => {
    setAngrar(f.id)
    try {
      await fakturaInteBetald(f.id)
      meddela(`Fakturan från ${f.leverantor} står under Att betala igen.`)
      ladda()
    } catch (e) { meddelaFel(`Det gick inte att ändra. ${felText(e)}`) }
    setAngrar('')
  }
  const farAngra = (f: LiveFaktura) => farBetala && f.betaldAv === mig.personId && !!f.betaldMarkerad
    && Date.now() - new Date(f.betaldMarkerad).getTime() < ANGRA_BETALD_DAGAR * 864e5

  const stoppa = (f: LiveFaktura) => farSkriva && !f.misstankt && <StoppaFaktura f={f} farAvvisa={farAvvisa(f)} avvisad={(ratta) => avvisad(f, ratta)} falsk={() => falsk(f)} />

  return (
    <>
      {stoppade.length > 0 && (
        <section aria-labelledby="betala-inte" className="mb-10" data-test="betala-inte">
          <h2 id="betala-inte" className="flex items-center gap-2 text-h3 text-err"><Ikon namn="varning" className="size-6 shrink-0" />Betala inte</h2>
          <p className="mt-1 max-w-prose text-muted">De här var redan attesterade när styrelsen spärrade leverantören som misstänkt bedrägeri.{sjalv === false ? ' Säg till förvaltaren direkt, om listan redan är lämnad.' : ''}</p>
          <ul className="mt-4 ark">
            {stoppade.map((f) => (
              <li key={f.id} id={'faktura-' + f.id} tabIndex={-1} className="scroll-mt-24 focus:outline-none">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="font-bold">{f.leverantor}</span>
                  <span className="font-serif text-h4 font-semibold tabular-nums">{kr(f.belopp)}</span>
                </div>
                <p className="text-muted">Faktura {f.fakturanummer}. Bankgiro <span className="whitespace-nowrap tabular-nums">{f.bankgiro}</span>.</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2">
                  {stoppa(f)}
                  {sjalv !== false && farBetala && vantar[f.id] !== 'betald' && <Knapp variant="lank" onClick={() => markera(f)}>Den är redan betald</Knapp>}
                  {f.underlag && <Knapp variant="lank" onClick={() => oppnaFil(f.underlag!, meddela)}>Visa fakturan</Knapp>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {fakturor.length === 0 && stoppade.length === 0 && (
        <p className="flex items-center gap-2 py-4 font-bold"><Ikon namn="klar" className="size-5 text-ok" />{sjalv === false ? 'Inga attesterade fakturor väntar' : 'Inget att betala just nu'}</p>
      )}
      {fakturor.length > 0 && (
        <section aria-label={sjalv === false ? 'Attesterade' : 'Att betala'}>
          {sjalv === false && <p className="text-muted">Förvaltaren betalar dem. De står kvar här i tre månader efter förfallodagen.</p>}
          {sjalv === false && <div className="mt-5"><TillForvaltaren fakturor={fakturor} namn={namn} forening={foreningNamn} /></div>}
          {sjalv === true && <p className="text-muted">Betala i banken och markera fakturan här, så ser alla att det är gjort.</p>}
          {sjalv === null && farSkriva && arOrdinarie(mig.roll) && <VemBetalar foreningId={foreningId} klar={satSjalv} />}
          <ul className="mt-4 ark">
            {fakturor.slice(0, lista.visas).map((f) => {
              const sen = dagarTill(f.forfaller) < 0
              return (
                <li key={f.id} id={'faktura-' + f.id} tabIndex={-1} className="scroll-mt-24 focus:outline-none">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <span className="font-bold">{f.leverantor}</span>
                    <span className="font-serif text-h4 font-semibold tabular-nums">{kr(f.belopp)}</span>
                  </div>
                  <p className={sen && sjalv !== false ? 'font-bold text-err' : 'text-muted'}>
                    Faktura {f.fakturanummer}. <span className="whitespace-nowrap">{sen ? 'Förföll' : 'Förfaller'} {dag(f.forfaller)}.</span>
                    {' '}<span className="font-normal text-muted">Attesterad av {f.attesterare.map((p) => (p === mig.personId ? 'dig' : fornamn(namn, p))).join(' och ') || 'styrelsen'}.</span>
                  </p>
                  {sjalv !== false && (
                    <dl className="mt-3 grid grid-cols-[auto_1fr_auto] items-center gap-x-4">
                      <dt className="text-muted">Bankgiro</dt>
                      <dd className="font-bold tabular-nums">{f.bankgiro}</dd>
                      <dd><Knapp variant="lank" onClick={() => kopiera(f.bankgiro, 'Bankgirot')}>Kopiera<span className="sr-only"> bankgirot till {f.leverantor}</span></Knapp></dd>
                      {f.ocr && (
                        <>
                          <dt className="text-muted">OCR</dt>
                          <dd className="min-w-0 break-all font-bold tabular-nums">{f.ocr}</dd>
                          <dd><Knapp variant="lank" onClick={() => kopiera(f.ocr!, 'OCR-numret')}>Kopiera<span className="sr-only"> OCR-numret till {f.leverantor}</span></Knapp></dd>
                        </>
                      )}
                      <dt className="text-muted">Belopp</dt>
                      <dd className="font-bold tabular-nums">{bankbelopp(f.belopp)}</dd>
                      <dd><Knapp variant="lank" onClick={() => kopiera(bankbelopp(f.belopp), 'Beloppet')}>Kopiera<span className="sr-only"> beloppet till {f.leverantor}</span></Knapp></dd>
                    </dl>
                  )}
                  {sjalv !== false && !f.ocr && <p className="mt-1 text-help text-muted">Inget OCR-nummer är inlagt. Skriv fakturanumret som meddelande på betalningen.</p>}
                  <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
                    {sjalv !== false && (vantar[f.id] === 'betald'
                      ? <Stampel ny>Markerad som betald av dig</Stampel>
                      : farBetala ? <Knapp onClick={() => markera(f)}>Markera som betald</Knapp> : null)}
                    {f.underlag && <Knapp variant="lank" onClick={() => oppnaFil(f.underlag!, meddela)}>Visa fakturan</Knapp>}
                    {mig.roll === 'revisor' && <Knapp variant="lank" onClick={() => fragaOm(f.id)}>Fråga styrelsen om fakturan<span className="sr-only"> från {f.leverantor}</span></Knapp>}
                    {!vantar[f.id] && stoppa(f)}
                  </div>
                </li>
              )
            })}
          </ul>
          {lista.knapp}
        </section>
      )}
      {betalda.length > 0 && (
        <section aria-labelledby="betalda" className="mt-12">
          <h2 id="betalda" className="text-h3">Betalda</h2>
          <p className="mt-1 text-muted">Fakturor som någon i styrelsen har markerat som betalda de senaste tre månaderna. Äldre hittar du med Sök, och de står i attestlistan under Meny, Föreningen.</p>
          {!visarBetalda
            ? <div className="mt-2"><Knapp variant="lank" onClick={() => setVisarBetalda(true)}>{betalda.length === 1 ? 'Visa den betalda fakturan' : `Visa ${betalda.length} betalda fakturor`}</Knapp></div>
            : (
              <ul className="mt-4 ark">
                {betalda.slice(0, klara.visas).map((f) => (
                  <li key={f.id} id={'faktura-' + f.id} tabIndex={-1} className="scroll-mt-24 focus:outline-none">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <span className="font-bold">{f.leverantor}</span>
                      <span className="font-serif text-h4 font-semibold tabular-nums">{kr(f.belopp)}</span>
                    </div>
                    <p className="text-muted">Faktura {f.fakturanummer}. Markerad som betald {dag(f.betald!)} av {f.betaldAv === mig.personId ? 'dig' : fornamn(namn, f.betaldAv)}.</p>
                    {f.misstankt && <p className="mt-1"><Markning>Misstänkt bedrägeri</Markning></p>}
                    <div className="flex flex-wrap items-center gap-x-6">
                    {farAngra(f) && <Knapp variant="lank" disabled={angrar === f.id} onClick={() => inteBetald(f)}>Den är inte betald<span className="sr-only">, fakturan från {f.leverantor}</span></Knapp>}
                    {mig.roll === 'revisor' && <Knapp variant="lank" onClick={() => fragaOm(f.id)}>Fråga styrelsen om fakturan<span className="sr-only"> från {f.leverantor}</span></Knapp>}
                    {stoppa(f)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          {visarBetalda && klara.knapp}
        </section>
      )}
      <section aria-labelledby="stam-av" className="mt-12" data-test="betala-stam-av">
        <h2 id="stam-av" className="text-h3">Stämmer det som har lämnat kontot?</h2>
        <p className="mt-1 max-w-prose text-muted">Läs in kontoutdraget från banken, så jämför Styrsam varje utbetalning med de attesterade fakturorna. Då syns en betalning som ingen har attesterat.</p>
        <div className="mt-2"><Knapp variant="lank" onClick={() => ga('avstamning')}>Stäm av mot banken</Knapp></div>
      </section>
    </>
  )
}
