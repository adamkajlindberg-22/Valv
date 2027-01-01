import { useEffect, useRef, useState } from 'react'
import { Ikon, Knapp } from '../ui'
import { heterPdf, kollaPdf } from './filkoll'
import { FLEST_SIDOR, nySida, sidorTillPdf, type Sida } from './sidor'

// Det som ska sparas: antingen en färdig pdf eller ett eller flera foton som blir en pdf.
export type Val = { pdf: File | null; sidor: Sida[] }
export const tomtVal: Val = { pdf: null, sidor: [] }
export const harVal = (v: Val) => !!v.pdf || v.sidor.length > 0

// Vad som går att spara, eller varför det inte går.
export function valFel(v: Val): string {
  if (!harVal(v)) return ''
  if (v.sidor.some((s) => s.trasig)) return 'En av bilderna går inte att läsa. Ta bort den och ta fotot igen.'
  return ''
}

const gjorda = new WeakMap<Sida[], File>()
export async function valTillFil(v: Val): Promise<File> {
  if (v.pdf) return v.pdf
  // Samma foton blir samma fil om man trycker igen, se laddaUpp.
  const fil = gjorda.get(v.sidor) ?? await sidorTillPdf(v.sidor)
  gjorda.set(v.sidor, fil)
  return fil
}

// Filväljare med svensk text oavsett webbläsarens språk. Flera foton läggs i ordning och blir en pdf.
// Själva fältet är osynligt men nåbart med tangentbordet, och ringen syns runt knappen när det har fokus.
export function Filval({ etikett, hjalp, val, satt }: { etikett: string; hjalp: string; val: Val; satt: (v: Val) => void }) {
  const [fel, setFel] = useState('')
  const [varning, setVarning] = useState('')
  const [laser, setLaser] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const senaste = useRef(val)
  senaste.current = val

  // Förhandsbilderna frigörs när formuläret stängs.
  useEffect(() => () => senaste.current.sidor.forEach((s) => URL.revokeObjectURL(s.url)), [])

  const valj = async (lista: FileList | null) => {
    const filer = [...(lista ?? [])]
    if (input.current) input.current.value = ''
    if (filer.length === 0) return
    setFel(''); setVarning('')
    const pdfer = filer.filter(heterPdf)
    if (pdfer.length > 0) {
      if (filer.length > 1) { setFel('Välj en pdf, eller ett eller flera foton. Har ni flera dokument, tryck på Avbryt och sedan på Lägg in flera på en gång under Dokument.'); return }
      setLaser('Läser filen')
      const koll = await kollaPdf(pdfer[0])
      setLaser('')
      if (koll.fel) { setFel(koll.fel); return }
      setVarning(koll.varning)
      senaste.current.sidor.forEach((s) => URL.revokeObjectURL(s.url))
      satt({ pdf: pdfer[0], sidor: [] })
      return
    }
    const plats = FLEST_SIDOR - val.sidor.length
    if (plats <= 0) { setFel(`Ett dokument kan ha högst ${FLEST_SIDOR} sidor. Spara resten som ett dokument till.`); return }
    if (filer.length > plats) setFel(`Ett dokument kan ha högst ${FLEST_SIDOR} sidor. ${plats === 1 ? 'Bara den första är tillagd.' : `De första ${plats} är tillagda.`}`)
    // Ett foto i taget. Många stora foton på en gång kan få en telefon att stänga sidan.
    const nya: Sida[] = [], ta = filer.slice(0, plats)
    for (const f of ta) { setLaser(ta.length === 1 ? 'Läser bilden' : `Läser bild ${nya.length + 1} av ${ta.length}`); nya.push(await nySida(f)) }
    setLaser('')
    satt({ pdf: null, sidor: [...senaste.current.sidor, ...nya] })
  }
  const taBort = (id: string) => {
    const s = val.sidor.find((x) => x.id === id)
    if (s) URL.revokeObjectURL(s.url)
    satt({ pdf: null, sidor: val.sidor.filter((x) => x.id !== id) })
  }
  // Telefonen lämnar inte alltid fotona i den ordning de togs.
  const flyttaUpp = (i: number) => {
    const s = [...val.sidor];
    [s[i - 1], s[i]] = [s[i], s[i - 1]]
    satt({ pdf: null, sidor: s })
  }
  const knapptext = laser || (val.sidor.length > 0 ? 'Lägg till en sida' : val.pdf ? 'Välj en annan fil' : 'Välj foto eller fil')

  return (
    <fieldset>
      <legend className="mb-2 block font-bold">{etikett}</legend>
      {val.sidor.length > 0 && (
        <ol className="mb-4 space-y-3">
          {val.sidor.map((s, i) => (
            <li key={s.id} className="flex items-start gap-4 rounded-card border border-line p-3">
              <img src={s.url} alt="" className="h-20 w-16 shrink-0 rounded-[6px] border border-line bg-bg object-cover" />
              <span className="min-w-0 flex-1">
                <span className="block font-bold">Sida {i + 1}</span>
                {s.varning && <span className={`mt-1 flex items-start gap-2 text-help ${s.trasig ? 'font-bold text-err' : ''}`}><Ikon namn="varning" className="mt-0.5 size-4 shrink-0" />{s.varning}</span>}
                <span className="mt-1 flex flex-wrap gap-x-6">
                  {i > 0 && <Knapp variant="lank" onClick={() => flyttaUpp(i)}>Flytta upp<span className="sr-only"> sida {i + 1}</span></Knapp>}
                  <Knapp variant="lank" onClick={() => taBort(s.id)}>Ta bort sidan<span className="sr-only"> {i + 1}</span></Knapp>
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
      <label className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <input ref={input} type="file" required={!harVal(val)} multiple accept="application/pdf,image/*" disabled={!!laser} onChange={(e) => valj(e.target.files)} className="peer sr-only" />
        <span className="inline-flex min-h-12 cursor-pointer items-center rounded-knapp border border-kontroll bg-card px-5 font-bold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink">
          {knapptext}
        </span>
        <span className="min-w-0 break-all text-muted">
          {val.pdf ? val.pdf.name : val.sidor.length === 1 ? 'Ett foto blir en pdf.' : val.sidor.length > 1 ? `${val.sidor.length} foton blir en pdf, i den ordningen.` : 'Ingen fil vald ännu.'}
        </span>
      </label>
      <span className="mt-2 block text-help text-muted">{hjalp}</span>
      {fel && <p role="alert" className="mt-2 font-bold text-err">{fel}</p>}
      {varning && val.pdf && <p role="status" className="mt-2 flex items-start gap-2 font-bold" data-test="fil-varning"><Ikon namn="varning" className="mt-1 size-5 shrink-0" />{varning}</p>}
    </fieldset>
  )
}
