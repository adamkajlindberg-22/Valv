import { useEffect, useMemo, useState } from 'react'
import { AllaAvsnitt, Avsnitt, Falt, Knapp, Kort, Sidhuvud, Skelett, inmatning, useApp } from '../ui'
import { hamtaAllt, hamtaProtokoll, lokalIdag, type Protokoll, type Uttag } from './data'
import { langDag, manaderIn, raknaUnderlag, underlagPerioder, underlagText } from './forvaltning'
import { felText, ihopTal } from './text'
import { useVersion } from './nat'

/* Underlag till förvaltningsberättelsen. Styrsam sammanställer det som redan finns: styrelsen, mötena,
   besluten, underhållet, besiktningarna och kontrollen av fakturorna. Styrelsen väljer och skriver om. */
export function ForvaltningSida({ foreningId, foreningNamn }: { foreningId: string; foreningNamn: string }) {
  const { ga, meddela, meddelaFel } = useApp()
  const idag = lokalIdag()
  const [data, setData] = useState<{ u: Uttag; p: Protokoll[] } | null>(null)
  const start = Number(data?.u.forening?.rakenskapsar_startmanad ?? 1) || 1
  const val = useMemo(() => underlagPerioder(idag, start), [idag, start])
  // Årsredovisningen skrivs under det första halvåret efter året den gäller. Därför är förra året förvalt då.
  const [valtAr, setValt] = useState<string | null>(null)
  const valt = valtAr ?? (manaderIn(idag, start) < 6 ? val[0].id : val[1].id)
  const [fran, setFran] = useState(val[0].period.fran)
  const [till, setTill] = useState(val[0].period.till)
  const [fel, setFel] = useState('')
  const [version, setVersion] = useVersion()

  useEffect(() => {
    let borta = false
    Promise.all([hamtaAllt(foreningId, { tillRapport: true }), hamtaProtokoll(foreningId)])
      .then(([u, p]) => { if (!borta) { setData({ u, p }); setFel('') } }, (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const egen = valt === 'egen'
  const egenFel = egen && (!fran || !till || fran > till) ? 'Välj en första och en sista dag, med den första före den sista.' : ''
  const period = egen ? { fran, till } : val.find((v) => v.id === valt)!.period
  const underlag = useMemo(() => (data && !egenFel ? raknaUnderlag(data.u, data.p, period, idag) : null), [data, egenFel, period.fran, period.till, idag]) // eslint-disable-line react-hooks/exhaustive-deps
  const fyllda = underlag?.avsnitt.filter((a) => a.rader.length > 0).length ?? 0

  const kopiera = async () => {
    if (!underlag) return
    try { await navigator.clipboard.writeText(underlagText(underlag, foreningNamn)); meddela('Underlaget är kopierat. Klistra in det där ni skriver årsredovisningen.') }
    catch { meddelaFel('Det gick inte att kopiera. Markera texten på sidan och kopiera den själv.') }
  }

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Underlag till förvaltningsberättelsen"
        ingress={`Det som Styrsam vet om året i ${foreningNamn}, sammanställt så att ni kan klistra in det i årsredovisningen och skriva om det.`}
        forklaring={<>
          <p>Förvaltningsberättelsen är den del av årsredovisningen där styrelsen berättar om året: vilka som har suttit i styrelsen, vad som har hänt i huset och vilka beslut som har haft betydelse.</p>
          <p>Styrsam hämtar uppgifterna ur protokollen, underhållsplanen, besiktningarna, lånen, budgeten, fakturorna och avstämningarna mot banken. Det som inte är inlagt i Styrsam kommer inte med.</p>
          <p>Det här är ett underlag och ingen färdig text. Antal lägenheter, resultat, nyckeltal och andra siffror hämtar ni ur bokföringen, som Styrsam inte ser. Den som upprättar årsredovisningen vet vad lagen kräver att berättelsen innehåller.</p>
        </>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p><div className="mt-4"><Knapp onClick={() => setVersion((v) => v + 1)}>Försök igen</Knapp></div></Kort>}
      {!data && !fel && <Skelett rader={5} />}
      {data && (
        <div className="space-y-8">
          <div className="utskrift-dold grid gap-5 sm:grid-cols-3">
            <Falt etikett="Period">
              <select className={inmatning} value={valt} onChange={(e) => setValt(e.target.value)}>
                {val.map((v) => <option key={v.id} value={v.id}>{v.namn}</option>)}
                <option value="egen">En annan period</option>
              </select>
            </Falt>
            {egen && <>
              <Falt etikett="Första dagen"><input type="date" className={inmatning} value={fran} max={idag} onChange={(e) => setFran(e.target.value)} /></Falt>
              <Falt etikett="Sista dagen"><input type="date" className={inmatning} value={till} onChange={(e) => setTill(e.target.value)} /></Falt>
            </>}
          </div>
          {egenFel && <p className="font-bold text-err" role="alert">{egenFel}</p>}

          {underlag && (
            <>
              <p className="max-w-prose text-muted" data-test="forv-period">Perioden {langDag(period.fran)} till {langDag(period.till)}. {fyllda === 0 ? 'Styrsam har inget sparat för perioden.' : 'Siffrorna i årsredovisningen kommer ur bokföringen. Det här är det styrelsen har gjort i Styrsam.'}</p>
              {fyllda > 0 && (
                <div className="utskrift-dold flex flex-wrap items-center gap-x-6 gap-y-3">
                  <Knapp variant="primar" onClick={kopiera}>Kopiera underlaget</Knapp>
                  <Knapp variant="lank" onClick={() => window.print()}>Skriv ut</Knapp>
                  <AllaAvsnitt />
                </div>
              )}
              {underlag.avsnitt.map((a) => (
                <Avsnitt key={a.id} id={`forv-${a.id}`} test={`forv-${a.id}`} rubrik={a.rubrik} antal={a.rader.length}>
                  {a.rader.length === 0 ? <p className="max-w-prose text-muted">{a.tomt}</p> : (
                    <>
                      {a.inledning && <p className="utskrift-dold max-w-prose text-muted">{a.inledning}</p>}
                      <ul className="ark">{a.rader.map((r, i) => <li key={i}><p className="max-w-prose">{ihopTal(r)}</p></li>)}</ul>
                    </>
                  )}
                </Avsnitt>
              ))}
              <section aria-labelledby="forv-saknas" className="mt-10">
                <h2 id="forv-saknas" className="text-h3">Det här får ni lägga till själva</h2>
                <p className="mt-2 max-w-prose">Uppgifter om fastigheten och lägenheterna, medlemmar och överlåtelser, skulder och räntor under året, väsentliga händelser som inte finns i protokollen, och flerårsöversikten med nyckeltal. De kommer ur bokföringen och lägenhetsförteckningen.</p>
              </section>
            </>
          )}
        </div>
      )}
    </div>
  )
}
