import { useRef, useState } from 'react'
import { Falt, Ikon, inmatning, Knapp } from '../ui'
import { heterPdf, kollaPdf } from './filkoll'
import { Fel, FIL_MAX, laddaUpp, lokalIdag, sparaDokument, taBortFil, type Dok } from './data'
import { gissaDokument } from './gissning'
import { DOKTYPER } from './hjalp'
import { avtalFel, periodText, PERIODER, tillUppgifter, tomtAvtal, type Avtalsval } from './avtal'
import { nySida, sidorTillPdf } from './sidor'
import { felText } from './text'

// En ny förening har en låda med papper. Här läggs många filer in på en gång: Styrsam föreslår namn, sort och datum
// ur filnamnet, styrelsen rättar det som blev fel, och sedan sparas allt i ordning.

const FLEST = 40
type Lage = 'vantar' | 'sparar' | 'sparat' | 'fel'
type Rad = { id: string; fil: File; typ: string; titel: string; datum: string; motpart: string; loper: Avtalsval['loper']; slut: string; tid: string; period: string; lage: Lage; fel: string }

const gjorda = new WeakMap<File, File>()   // fotot som pdf, samma fil om man trycker igen
const arBild = (f: File) => f.type.startsWith('image/') || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name)

export function FleraDokument({ foreningId, finns, klar }: { foreningId: string; finns: Dok[]; klar: (text: string) => void }) {
  const [rader, setRader] = useState<Rad[]>([])
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const andra = (id: string, nytt: Partial<Rad>) => setRader((l) => l.map((r) => (r.id === id ? { ...r, ...nytt } : r)))

  const taEmot = async (lista: File[]) => {
    if (sparar) return
    const problem: string[] = []
    const nya: Rad[] = []
    for (const fil of lista) {
      if (!heterPdf(fil) && !arBild(fil)) { problem.push(`”${fil.name}” är varken en pdf eller ett foto. Spara den som pdf först.`); continue }
      if (fil.size > FIL_MAX) { problem.push(`”${fil.name}” är större än 20 MB. Dela upp den.`); continue }
      if (rader.some((r) => r.fil.name === fil.name && r.fil.size === fil.size)) continue
      const koll = heterPdf(fil) ? await kollaPdf(fil) : null
      if (koll?.fel) { problem.push(koll.fel); continue }
      if (koll?.varning) problem.push(`”${fil.name}”: ${koll.varning}`)
      if (rader.length + nya.length >= FLEST) { problem.push(`Högst ${FLEST} filer på en gång. Spara de här först och lägg in resten sedan.`); break }
      nya.push({ id: crypto.randomUUID(), fil, ...gissaDokument(fil.name, lokalIdag()), ...tomtAvtal, lage: 'vantar', fel: '' })
    }
    setRader((l) => [...l, ...nya]); setFel(problem.join(' '))
  }

  const brist = (r: Rad) => !r.titel.trim() ? 'Skriv vad dokumentet heter.' : r.typ === 'avtal' ? avtalFel(r) : ''
  const kvar = rader.filter((r) => r.lage !== 'sparat')
  const sparade = rader.length - kvar.length

  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (kvar.length === 0) { setFel('Välj filerna först.'); return }
    const brister = kvar.filter(brist)
    if (brister.length > 0) {
      setRader((l) => l.map((r) => (r.lage === 'sparat' ? r : { ...r, fel: brist(r), lage: 'vantar' })))
      setFel(brister.length === 1 ? 'Ett dokument saknar en uppgift. Det är märkt i listan.' : `${brister.length} dokument saknar en uppgift. De är märkta i listan.`)
      document.getElementById('flera-' + brister[0].id)?.scrollIntoView({ block: 'center' })
      return
    }
    setFel(''); setSparar(true)
    let ok = 0, misslyckade = 0
    // Ett i taget. Bryts nätet är det som redan är sparat kvar, och resten går att försöka med igen.
    for (const r of kvar) {
      andra(r.id, { lage: 'sparar', fel: '' })
      let vag = ''
      try {
        let fil = gjorda.get(r.fil) ?? r.fil
        if (!heterPdf(fil)) {
          const sida = await nySida(fil)
          URL.revokeObjectURL(sida.url)
          if (sida.trasig) throw new Fel(sida.varning)
          fil = await sidorTillPdf([sida])
          gjorda.set(r.fil, fil)
        }
        vag = await laddaUpp(foreningId, 'dokument', fil)
        await sparaDokument(foreningId, {
          filvag: vag, typ: r.typ, titel: r.titel, datum: r.datum || null,
          avtal: r.typ === 'avtal' ? tillUppgifter(r) : undefined,
        })
        andra(r.id, { lage: 'sparat' }); ok++
      } catch (x) {
        if (vag) await taBortFil(vag, x)
        andra(r.id, { lage: 'fel', fel: `Sparades inte. ${felText(x)}` }); misslyckade++
      }
    }
    setSparar(false)
    const alla = sparade + ok
    if (misslyckade === 0) klar(alla === 1 ? 'Dokumentet är sparat. Alla i styrelsen och revisorn kan läsa det.' : `${alla} dokument är sparade. Alla i styrelsen och revisorn kan läsa dem.`)
    else setFel(`${ok === 0 ? 'Inget' : ok} av ${ok + misslyckade} dokument sparades. ${misslyckade === 1 ? 'Ett är kvar och är märkt i listan.' : `${misslyckade} är kvar och är märkta i listan.`} Tryck på Spara igen för att försöka med dem.`)
  }

  const nummer = rader.findIndex((r) => r.lage === 'sparar') + 1
  return (
    <form onSubmit={spara} noValidate className="mb-10 space-y-5 kort rounded-card border border-ink bg-card p-5 sm:p-6" data-test="flera-dokument">
      <div>
        <h2 className="text-h3">Lägg in flera dokument på en gång</h2>
        <p className="mt-2 max-w-prose text-muted">Välj alla filer samtidigt, upp till {FLEST} stycken. Varje fil blir ett dokument. Styrsam föreslår namn, sort och datum ur filens namn, och du rättar det som blev fel innan något sparas.</p>
      </div>
      <label className={`flera-slapp ${over ? 'flera-over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); taEmot([...e.dataTransfer.files]) }}>
        <input ref={input} type="file" required={rader.length === 0} multiple disabled={sparar} accept="application/pdf,image/*" className="peer sr-only"
          onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; taEmot(l) }} />
        <Ikon namn="mapp" className="size-8 shrink-0 text-brass" />
        <span className="inline-flex min-h-12 cursor-pointer items-center rounded-knapp border border-kontroll bg-card px-5 font-bold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink">{rader.length ? 'Välj fler filer' : 'Välj filer'}</span>
        <span className="flera-dra text-muted">eller dra dem hit</span>
      </label>
      {rader.length > 0 && (
        <ol className="ark" aria-label="Dokument att spara">
          {rader.map((r, i) => {
            const dubblett = r.lage !== 'sparat' && finns.some((d) => !d.borttagen && d.titel.trim().toLowerCase() === r.titel.trim().toLowerCase())
            const last = sparar || r.lage === 'sparat'
            return (
              <li key={r.id} id={'flera-' + r.id} data-test="flera-rad" className="scroll-mt-24">
                {r.lage === 'sparat' ? (
                  <p className="flex items-start gap-2"><Ikon namn="klar" className="mt-0.5 size-5 shrink-0 text-ok" /><span><b>{r.titel}</b> är sparat.</span></p>
                ) : (
                  <fieldset disabled={last} className="min-w-0">
                    <legend className="mb-3 flex w-full items-baseline justify-between gap-4"><span className="min-w-0 text-help [overflow-wrap:anywhere] text-muted">Fil {i + 1}: {r.fil.name}</span></legend>
                    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_14rem_11.5rem]">
                      <Falt etikett="Vad det heter"><input className={inmatning} maxLength={200} value={r.titel} onChange={(e) => andra(r.id, { titel: e.target.value, fel: '' })} /></Falt>
                      <Falt etikett="Sort"><select className={inmatning} value={r.typ} onChange={(e) => andra(r.id, { typ: e.target.value, fel: '' })}>{DOKTYPER.map(([id, namn]) => <option key={id} value={id}>{namn}</option>)}</select></Falt>
                      <Falt etikett="Datum"><input type="date" className={inmatning} value={r.datum} onChange={(e) => andra(r.id, { datum: e.target.value })} /></Falt>
                    </div>
                    {r.typ === 'avtal' && (
                      <div className="mt-4 grid gap-4 md:grid-cols-2">
                        <Falt etikett="Vem avtalet är med"><input className={inmatning} maxLength={200} value={r.motpart} onChange={(e) => andra(r.id, { motpart: e.target.value, fel: '' })} /></Falt>
                        <Falt etikett="När avtalstiden är slut"><select className={inmatning} value={r.loper} onChange={(e) => andra(r.id, { loper: e.target.value as Avtalsval['loper'], fel: '' })}>
                          <option value="forlangs">Förlängs av sig självt</option><option value="upphor">Upphör</option><option value="tillsvidare">Ingen slutdag</option></select></Falt>
                        {r.loper !== 'tillsvidare' && <Falt etikett="När det löper ut"><input type="date" className={inmatning} value={r.slut} onChange={(e) => andra(r.id, { slut: e.target.value, fel: '' })} /></Falt>}
                        {r.loper === 'forlangs' && <Falt etikett="Förlängs varje gång med"><select className={inmatning} value={r.period} onChange={(e) => andra(r.id, { period: e.target.value })}>
                          <option value="">Vet inte än</option>{PERIODER.map((m) => <option key={m} value={m}>{periodText(m)}</option>)}</select></Falt>}
                        {r.loper !== 'upphor' && <Falt etikett="Uppsägningstid i månader"><input inputMode="numeric" className={inmatning} value={r.tid} onChange={(e) => andra(r.id, { tid: e.target.value.replace(/\D/g, '').slice(0, 3) })} /></Falt>}
                      </div>
                    )}
                    {r.fel && <p role="alert" className="mt-3 flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{r.fel}</p>}
                    {!r.fel && dubblett && <p className="mt-3 text-help text-muted">Det finns redan ett dokument med det namnet.</p>}
                    {r.lage === 'sparar' ? <p className="mt-3 font-bold">Sparar</p>
                      : !sparar && <p className="mt-1"><Knapp variant="lank" onClick={() => setRader((l) => l.filter((x) => x.id !== r.id))}>Ta bort filen<span className="sr-only"> {r.fil.name}</span></Knapp></p>}
                  </fieldset>
                )}
              </li>
            )
          })}
        </ol>
      )}
      {fel && <p role="alert" className="font-bold text-err">{fel}</p>}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Sparar dokumenten' : kvar.length > 1 ? `Spara ${kvar.length} dokument` : 'Spara dokumentet'}</Knapp>
        {!sparar && <Knapp variant="lank" onClick={() => klar(sparade ? `${sparade === 1 ? 'Ett dokument är sparat' : `${sparade} dokument är sparade`}.` : '')}>{sparade ? 'Avsluta' : 'Avbryt'}</Knapp>}
        <p role="status" className="text-muted">{sparar ? `Dokument ${nummer || rader.length} av ${rader.length}. Lämna inte sidan.` : ''}</p>
      </div>
    </form>
  )
}
