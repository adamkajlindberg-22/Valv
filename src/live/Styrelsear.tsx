import { useEffect, useMemo, useState } from 'react'
import { Falt, Knapp, Kort, Sidhuvud, Skelett, inmatning, useApp } from '../ui'
import { hamtaAllt, hamtaProtokoll, lokalIdag, type Protokoll, type Uttag } from './data'
import { manaderIn, underlagPerioder } from './forvaltning'
import { pappersark, skrivUtPapper } from './papper'
import { raknaStyrelsear, type Styrelsear } from './styrelsear'
import { NYHET_FORSLAG } from './nyhetforslag'
import { felText } from './text'
import { useVersion } from './nat'

/* Styrelsens år: vad styrelsen har fått gjort. Arbetet syns sällan för någon annan, och knappt för en själv.
   Härifrån går det att skriva ut till stämman eller berätta för de boende. */

const skydda = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

const papper = (s: Styrelsear, forening: string, ar: string, hela: boolean) => pappersark({
  titel: `Styrelsens år ${ar}`, forening, hoger: hela ? `Året ${ar}` : `${ar}, hittills`,
  extra: '.rad{display:grid;grid-template-columns:24mm 1fr;gap:6mm;align-items:baseline;padding:4mm 0;border-bottom:.5pt solid #DDDCD5;break-inside:avoid}.rad b{font:300 27pt/1 "Jost Variable",Jost,sans-serif;text-align:right}.rad p{margin:0;font-size:12.5pt}.rad small{display:block;font-size:10pt;color:#444}',
  kropp: `<h1>Det här har styrelsen gjort under ${ar}</h1>
${s.rader.map((r) => `<div class="rad"><b>${r.antal}</b><p>${skydda(r.text)}${r.mer ? `<small>${skydda(r.mer)}</small>` : ''}</p></div>`).join('')}
${s.huset.length > 0 ? `<h2>I huset</h2><ul>${s.huset.map((h) => `<li>${skydda(h)}</li>`).join('')}</ul>` : ''}
<p class="liten" style="margin-top:8mm">Räknat ur det som styrelsen har sparat i Styrsam.</p>`,
})

export function StyrelsearSida({ foreningId, foreningNamn, farSkriva }: { foreningId: string; foreningNamn: string; farSkriva: boolean }) {
  const { ga, meddelaFel } = useApp()
  const idag = lokalIdag()
  const [data, setData] = useState<{ u: Uttag; p: Protokoll[] } | null>(null)
  const start = Number(data?.u.forening?.rakenskapsar_startmanad ?? 1) || 1
  const val = useMemo(() => underlagPerioder(idag, start), [idag, start])
  // De två första månaderna har det nya året knappt börjat. Då visas året som gick.
  const [valtAr, setValt] = useState<string | null>(null)
  const valt = valtAr ?? (manaderIn(idag, start) < 2 ? val[0].id : val[1].id)
  const [fel, setFel] = useState('')
  const [version, setVersion] = useVersion()
  useEffect(() => {
    let borta = false
    Promise.all([hamtaAllt(foreningId, { tillRapport: true }), hamtaProtokoll(foreningId)])
      .then(([u, p]) => { if (!borta) { setData({ u, p }); setFel('') } }, (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const { period, kort } = val.find((v) => v.id === valt)!
  const hela = valt === val[0].id
  const s = useMemo(() => (data ? raknaStyrelsear(data.u, data.p, period) : null), [data, period])
  const tomt = !!s && s.rader.length === 0 && s.huset.length === 0

  const beratta = () => {
    if (!s?.nyhet) return
    try { sessionStorage.setItem(NYHET_FORSLAG, JSON.stringify(s.nyhet)) } catch { /* utan lagring öppnas sidan utan förslag */ }
    ga('nyheter')
  }
  const skrivUt = () => { if (s && !skrivUtPapper(window.open('', '_blank'), papper(s, foreningNamn, kort, hela))) meddelaFel('Webbläsaren stoppade utskriften. Tillåt popupfönster för Styrsam och försök igen.') }

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Styrelsens år"
        ingress="Det ni har fått gjort tillsammans. Visa det på stämman, eller berätta för de boende."
        forklaring={<>
          <p>Styrsam räknar det som är sparat: fakturor, svar till medlemmar, protokoll, beslut, underhåll och besiktningar. Det som ni har gjort utanför Styrsam kommer inte med.</p>
          <p>Ingen enskild person pekas ut. Behöver ni texten till årsredovisningen finns den under Underlag till förvaltningsberättelsen.</p>
        </>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p><div className="mt-4"><Knapp onClick={() => setVersion((v) => v + 1)}>Försök igen</Knapp></div></Kort>}
      {!data && !fel && <Skelett rader={5} />}
      {s && (
        <>
          <div className="mb-8 max-w-xs">
            <Falt etikett="Vilket år">
              <select className={inmatning} value={valt} onChange={(e) => setValt(e.target.value)}>
                {[...val].reverse().map((v) => <option key={v.id} value={v.id}>{v.id === val[0].id ? v.id : v.namn}</option>)}
              </select>
            </Falt>
          </div>
          {tomt ? (
            <Kort><p className="font-bold">Inget är sparat för {kort}</p><p className="mt-1 max-w-prose text-muted">Sidan fylls på när ni attesterar fakturor, svarar medlemmar och skriver protokoll.</p></Kort>
          ) : (
            <>
              {s.rader.length > 0 && (
                <ul className="arsrader" data-test="styrelsear">
                  {s.rader.map((r) => (
                    <li key={r.id} data-test={`ar-${r.id}`}>
                      <span className="arstal">{r.antal}</span>
                      <span className="min-w-0"><span className="block font-bold">{r.text}</span>{r.mer && <span className="mt-1 block text-muted">{r.mer}</span>}</span>
                    </li>
                  ))}
                </ul>
              )}
              {s.huset.length > 0 && (
                <section aria-labelledby="ar-huset" className="mt-10">
                  <h2 id="ar-huset" className="text-h3">I huset</h2>
                  <ul className="ark mt-3">{s.huset.map((h) => <li key={h}><p className="max-w-prose">{h}</p></li>)}</ul>
                </section>
              )}
              <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-4">
                {farSkriva && s.nyhet && <Knapp variant="primar" onClick={beratta}>Berätta för de boende</Knapp>}
                <Knapp onClick={skrivUt}>Skriv ut till stämman</Knapp>
              </div>
              {farSkriva && s.nyhet && <p className="mt-3 max-w-prose text-help text-muted">Styrsam skriver ett förslag till nyhet med antal och arbeten i huset, utan belopp och utan stoppade fakturor. Du läser och ändrar innan den publiceras.</p>}
            </>
          )}
        </>
      )}
    </div>
  )
}
