import { useEffect, useState } from 'react'
import { Falt, Ikon, inmatning, Knapp } from '../ui'
import {
  angeGrund, hamtaAvtal, lokalIdag, hamtaBeslut, hamtaStyrelsen, avvisaFaktura, misstanktBedrageri, STYRELSEROLLER,
  type GrundSvar, type LiveAvtal, type LiveBeslut, type LiveFaktura, type Ledamot,
} from './data'
import { bestridandeBrev, RAD_VID_BEDRAGERI, type Grund, type Tecken } from './bedrageri'
import { datumMedAr, felText } from './text'
import { FelRad } from './FelRad'
import { skrivUtPapper } from './papper.ts'

// Det som en faktura kan gälla. Listorna hämtas en gång per sida.
export type GrundListor = { avtal: LiveAvtal[]; beslut: LiveBeslut[]; styrelsen: Ledamot[] }

export function useGrundListor(foreningId: string): GrundListor | null {
  const [listor, setListor] = useState<GrundListor | null>(null)
  useEffect(() => {
    let borta = false
    Promise.all([hamtaAvtal(foreningId, true).catch(() => []), hamtaBeslut(foreningId).catch(() => []), hamtaStyrelsen(foreningId).catch(() => [])])
      .then(([avtal, beslut, styrelsen]) => {
        if (borta) return
        const sedda = new Set<string>()
        setListor({
          avtal, beslut,
          // En person med flera uppdrag står en gång.
          styrelsen: styrelsen.filter((l) => STYRELSEROLLER.includes(l.roll) && !sedda.has(l.personId) && !!sedda.add(l.personId)),
        })
      })
    return () => { borta = true }
  }, [foreningId])
  return listor
}

const kort = (t: string, n = 70) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t)

// En mening om vad fakturan gäller, eller att ingen har sagt det.
export function grundText(f: Pick<LiveFaktura, 'grund' | 'grundAvtal' | 'grundBeslut' | 'bestalldAv'>, listor: GrundListor | null, namn: Record<string, string> = {}): string {
  if (f.grund === 'avtal') {
    const a = listor?.avtal.find((x) => x.id === f.grundAvtal)
    return a ? `Gäller avtalet med ${a.motpart}.` : 'Gäller ett avtal.'
  }
  if (f.grund === 'beslut') {
    const b = listor?.beslut.find((x) => x.id === f.grundBeslut)
    return b ? `Gäller beslutet ${b.paragraf ? `i ${b.paragraf} ` : ''}”${kort(b.text)}”.` : 'Gäller ett beslut i styrelsen.'
  }
  if (f.grund === 'bestallning') {
    const p = f.bestalldAv ? listor?.styrelsen.find((x) => x.personId === f.bestalldAv)?.namn ?? namn[f.bestalldAv] : null
    return p ? `Beställd av ${p}.` : 'Beställd av någon i styrelsen.'
  }
  return 'Ingen i styrelsen har sagt vad fakturan gäller.'
}

// Frågan som ställs om varje faktura. Det är den enklaste kontrollen mot bluffakturor: betala inte för något
// som ingen kan säga att föreningen har beställt.
export function GrundVal({ listor, varde, satt, namn = 'grund', medVetInte = true }: {
  listor: GrundListor | null; varde: GrundSvar | null; satt: (g: GrundSvar | null) => void; namn?: string; medVetInte?: boolean
}) {
  const val: [Grund, string, string][] = [
    ...(listor && listor.avtal.length > 0 ? [['avtal', 'Ett avtal', 'Till exempel städning, hiss eller el.'] as [Grund, string, string]] : []),
    ...(listor && listor.beslut.length > 0 ? [['beslut', 'Ett beslut i styrelsen', 'Till exempel en reparation som styrelsen har beslutat.'] as [Grund, string, string]] : []),
    ['bestallning', 'Någon i styrelsen beställde', 'Den som beställde kan svara på frågor om fakturan.'],
    ...(medVetInte ? [['okand', 'Vet inte', 'Fakturan spärras tills någon i styrelsen har svarat.'] as [Grund, string, string]] : []),
  ]
  return (
    <fieldset>
      <legend className="mb-1 font-bold">Vad gäller fakturan?</legend>
      <p className="mb-3 text-help text-muted">Betala aldrig för något som ingen i styrelsen kan säga att föreningen har beställt.</p>
      <div className="space-y-2">
        {val.map(([id, rubrik, hjalp]) => (
          <div key={id}>
            <label className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-card border bg-card p-4 ${varde?.grund === id ? 'border-ink' : 'border-kontroll'}`}>
              <input type="radio" name={namn} required checked={varde?.grund === id} onChange={() => satt({ grund: id })} className="mt-1 size-5 shrink-0 accent-[var(--c-ink)]" />
              <span><span className="block font-bold">{rubrik}</span><span className="block text-help text-muted">{hjalp}</span></span>
            </label>
            {varde?.grund === id && id === 'avtal' && listor && (
              <div className="mt-2 pl-4">
                <Falt etikett="Vilket avtal?">
                  <select data-falt="grund-val" required value={varde.avtal ?? ''} onChange={(e) => satt({ grund: 'avtal', avtal: e.target.value || null })} className={inmatning}>
                    <option value="">Välj avtal</option>
                    {listor.avtal.map((a) => <option key={a.id} value={a.id}>{a.motpart}{a.uppsagd ? ', uppsagt' : ''}</option>)}
                  </select>
                </Falt>
              </div>
            )}
            {varde?.grund === id && id === 'beslut' && listor && (
              <div className="mt-2 pl-4">
                <Falt etikett="Vilket beslut?">
                  <select data-falt="grund-val" required value={varde.beslut ?? ''} onChange={(e) => satt({ grund: 'beslut', beslut: e.target.value || null })} className={inmatning}>
                    <option value="">Välj beslut</option>
                    {listor.beslut.map((b) => <option key={b.id} value={b.id}>{kort(`${b.paragraf ? b.paragraf + ': ' : ''}${b.text}`, 60)}</option>)}
                  </select>
                </Falt>
              </div>
            )}
            {varde?.grund === id && id === 'bestallning' && listor && (
              <div className="mt-2 pl-4">
                <Falt etikett="Vem beställde?">
                  <select data-falt="grund-val" required value={varde.bestallare ?? ''} onChange={(e) => satt({ grund: 'bestallning', bestallare: e.target.value || null })} className={inmatning}>
                    <option value="">Välj person</option>
                    {listor.styrelsen.map((l) => <option key={l.personId} value={l.personId}>{l.namn}</option>)}
                  </select>
                </Falt>
              </div>
            )}
          </div>
        ))}
      </div>
    </fieldset>
  )
}

// Vad som saknas innan svaret kan sparas, eller ingenting.
export const grundSaknas = (g: GrundSvar | null): string =>
  !g ? 'Svara på vad fakturan gäller.'
    : g.grund === 'avtal' && !g.avtal ? 'Välj vilket avtal fakturan gäller.'
    : g.grund === 'beslut' && !g.beslut ? 'Välj vilket beslut fakturan gäller.'
    : g.grund === 'bestallning' && !g.bestallare ? 'Välj vem i styrelsen som beställde.'
    : ''

// För en spärrad faktura som ingen har sagt vad den gäller.
export function GrundSvarFormular({ f, listor, klar }: { f: LiveFaktura; listor: GrundListor | null; klar: (text: string) => void }) {
  const [g, setG] = useState<GrundSvar | null>(null)
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    const saknas = grundSaknas(g)
    if (saknas) { setFel(saknas); return }
    setFel(''); setSparar(true)
    try {
      await angeGrund(f.id, g!)
      klar(`Svaret är sparat. Fakturan från ${f.leverantor} kan attesteras.`)
    } catch (err) {
      setFel(`Svaret sparades inte. ${felText(err)}`); setSparar(false)
    }
  }
  return (
    <form noValidate className="space-y-4" onSubmit={spara}>
      <GrundVal listor={listor} varde={g} satt={setG} namn={`grund-${f.id}`} medVetInte={false} />
      <FelRad text={fel} />
      <Knapp type="submit" disabled={sparar}>Spara svaret</Knapp>
    </form>
  )
}

export function Varningstecken({ tecken }: { tecken: Tecken[] }) {
  if (tecken.length === 0) return null
  return (
    <ul className="mt-3 space-y-2" aria-label="Varningstecken" data-test="varningstecken">
      {tecken.map((t) => (
        <li key={t.id} className="flex items-start gap-2 text-help"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0 text-err" /><span>{t.text}</span></li>
      ))}
    </ul>
  )
}

// Den som tror att en faktura är falsk säger det här. Fakturan avvisas och leverantören spärras.
export function FalskFaktura({ f, klar, avbryt }: { f: LiveFaktura; klar: () => void; avbryt: () => void }) {
  const [skal, setSkal] = useState('')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (skal.trim().length < 3) { setFel('Skriv varför ni tror att fakturan är falsk, till exempel att ingen har beställt det.'); return }
    setFel(''); setSparar(true)
    try { await misstanktBedrageri(f.id, skal); klar() }
    catch (err) { setFel(`Det sparades inte. ${felText(err)}`); setSparar(false) }
  }
  return (
    <form noValidate className="mt-3 kort space-y-4 rounded-card border border-err/60 bg-card p-4" onSubmit={spara}>
      <p>{f.betald ? 'Ring banken först, om det inte redan är gjort. Fakturan står kvar som betald och märks som misstänkt bedrägeri.' : f.status === 'attesterad' ? 'Fakturan avvisas och ska inte betalas, fast den är attesterad.' : 'Fakturan avvisas och attesteras inte.'} {f.leverantor} spärras, så att nästa faktura från dem också stoppas. Har någon använt ett okänt bankgiro i en känd leverantörs namn spärras bara det bankgirot.</p>
      <Falt etikett="Varför tror ni att den är falsk?" hjalp="Till exempel att ingen har beställt det, att arbetet aldrig gjordes eller att leverantören säger att den inte är från dem.">
        <input required minLength={3} value={skal} onChange={(e) => setSkal(e.target.value)} maxLength={300} autoComplete="off" className={inmatning} />
      </Falt>
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Knapp type="submit" disabled={sparar}>{f.betald ? 'Märk som misstänkt bedrägeri' : 'Avvisa som misstänkt bedrägeri'}</Knapp>
        <Knapp variant="lank" onClick={avbryt}>Avbryt</Knapp>
      </div>
    </form>
  )
}

// En faktura som redan är attesterad eller betald, men där något visar sig vara fel.
export function StoppaFaktura({ f, farAvvisa, avvisad, falsk }: { f: LiveFaktura; farAvvisa: boolean; avvisad: (ratta: boolean) => void; falsk: () => void }) {
  const [vad, setVad] = useState<'' | 'val' | 'fel' | 'falsk'>('')
  const [orsak, setOrsak] = useState('')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const avvisa = async (ratta: boolean) => {
    if (orsak.trim().length < 3) { setFel('Skriv varför fakturan avvisas, till exempel fel belopp eller redan betald.'); return }
    setFel(''); setSparar(true)
    try { await avvisaFaktura(f.id, orsak); avvisad(ratta) } catch (e) { setFel(`Fakturan avvisades inte. ${felText(e)}`); setSparar(false) }
  }
  const kanFel = farAvvisa && !f.betald
  if (vad === 'falsk') return <FalskFaktura f={f} klar={falsk} avbryt={() => setVad('')} />
  if (vad === 'fel') return (
    <form noValidate className="mt-3 kort space-y-4 rounded-card border border-ink bg-card p-4" onSubmit={(e) => { e.preventDefault(); void avvisa(false) }}>
      <Falt etikett="Varför avvisas fakturan?" hjalp="Fakturan ska inte betalas, fast den är attesterad. Skälet sparas och syns för revisorn.">
        <input required value={orsak} onChange={(e) => setOrsak(e.target.value)} maxLength={300} autoComplete="off" className={inmatning} />
      </Falt>
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Knapp type="submit" disabled={sparar}>Avvisa fakturan</Knapp>
        <Knapp variant="lank" disabled={sparar} onClick={() => void avvisa(true)}>Avvisa och lägg in en rättad faktura</Knapp>
        <Knapp variant="lank" onClick={() => setVad('')}>Avbryt</Knapp>
      </div>
    </form>
  )
  if (vad === 'val') return (
    <div className="mt-2 rounded-card border border-line bg-bg px-4 py-2" data-test="stoppa-val">
      <p className="pt-1 text-help text-muted">Vad stämmer inte?</p>
      <div className="flex flex-wrap gap-x-6">
        <Knapp variant="lank" onClick={() => setVad('fel')}>Fakturan är fel</Knapp>
        <Knapp variant="lank" onClick={() => setVad('falsk')}>Jag tror att fakturan är falsk</Knapp>
        <Knapp variant="lank" onClick={() => setVad('')}>Avbryt</Knapp>
      </div>
    </div>
  )
  return <Knapp variant="lank" onClick={() => setVad(kanFel ? 'val' : 'falsk')}>{kanFel ? 'Något stämmer inte' : f.betald ? 'Fakturan var falsk' : 'Jag tror att fakturan är falsk'}<span className="sr-only">, fakturan från {f.leverantor}</span></Knapp>
}

const POPUP = 'Webbläsaren stoppade fönstret med brevet. Tillåt fönster från Styrsam och försök igen.'
export function skrivUtBestridande(forening: string, f: { leverantor: string; fakturanummer: string; belopp: number; bankgiro: string }, meddela: (t: string) => void) {
  const flik = window.open('', '_blank')
  if (!flik) { meddela(POPUP); return }
  skrivUtPapper(flik, bestridandeBrev({ forening, ...f, datum: datumMedAr(lokalIdag()) }))
}

// Vad styrelsen gör nu, i den ordning det är bråttom.
export function RadVidBedrageri({ forening, f, meddela }: { forening: string; f: { leverantor: string; fakturanummer: string; belopp: number; bankgiro: string }; meddela: (t: string) => void }) {
  return (
    <div className="kort rounded-card border border-err/60 bg-card p-5" data-test="rad-vid-bedrageri">
      <h2 className="text-h3">Så gör ni nu</h2>
      <ol className="mt-3 list-decimal space-y-2 pl-6">
        {RAD_VID_BEDRAGERI.map((r) => <li key={r}>{r}</li>)}
      </ol>
      <div className="mt-5"><Knapp ikon="dokument" onClick={() => skrivUtBestridande(forening, f, meddela)}>Skriv ut bestridandet</Knapp></div>
      <p className="mt-3 text-help text-muted">Brevet är ett förslag. Läs det och ändra det som inte stämmer innan ni skickar det. Gäller misstanken bara ett nytt bankgiro hos en leverantör ni känner, ring leverantören på ett nummer ni redan har i stället för att skicka brevet.</p>
      <p className="mt-4 text-help text-muted">När en annan ordinarie ledamot har bekräftat misstanken under Leverantörer varnar Styrsam andra föreningar för bankgirot {f.bankgiro}. Bara numret delas, aldrig vilken förening som larmade.</p>
    </div>
  )
}
