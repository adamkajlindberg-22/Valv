import { useEffect, useState } from 'react'
import { Falt, inmatning, Knapp, Kort, Sidhuvud, Skelett, useApp, UtkastRad } from '../ui'
import { hamtaUtkast, useUtkast } from '../utkast'
import {
  arOrdinarie, hamtaAllaFakturor, hamtaBeslut, hamtaGenomfordaBeslut, hamtaNamn, hamtaRevisorsfragor, lokalIdag, stallRevisorsfraga,
  svaraRevisorsfraga, taTillbakaRevisorsfraga, type Fakturarad, type LiveBeslut, type Mig, type Revisorsfraga,
} from './data'
import { skydda } from './hjalp'
import { FelRad } from './FelRad'
import { FRAGA_OM } from './genvag'
import { datumIhop as datumMedAr, felText, kr } from './text'
import { pappersark, skrivUtPapper } from './papper.ts'
import { useVersion } from './nat'

// Revisorns frågor till styrelsen. Revisorn frågar om en faktura, ett beslut eller något allmänt.
// En ordinarie ledamot svarar, och svaret står kvar som det skrevs. Styrsam skickar inga mejl om frågan:
// styrelsen ser den på Idag, och revisorn ser svaret här.

// Fakturasidan och kontrollrapporten skickar hit med fakturan vald.
const POPUP = 'Webbläsaren stoppade fönstret med utskriften. Tillåt fönster från Styrsam och försök igen.'
const kort = (t: string, n = 90) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t)

function skrivUt(flik: Window | null, foreningNamn: string, lista: Revisorsfraga[], namn: (id: string | null) => string) {
  const rader = lista.map((q) => `<div class="fraga">${q.galler ? `<p class="liten">${skydda(q.galler)}</p>` : ''}
<p><strong>Fråga:</strong> ${skydda(q.text)}<br><span class="liten">Ställd ${skydda(datumMedAr(q.stalld))} av ${skydda(namn(q.stalldAv))}</span></p>
${q.svar ? `<p><strong>Svar:</strong> ${skydda(q.svar)}<br><span class="liten">Besvarad ${skydda(datumMedAr(q.svarad ?? ''))} av ${skydda(namn(q.svaradAv))}</span></p>` : '<p class="liten">Inte besvarad.</p>'}</div>`).join('')
  return skrivUtPapper(flik, pappersark({
    titel: 'Revisorns frågor', forening: foreningNamn, hoger: `Utskrivet ${datumMedAr(lokalIdag())}`,
    extra: '.fraga{border-top:.6pt solid #999;padding:3.5mm 0 1.5mm;break-inside:avoid}.fraga p{white-space:pre-line}',
    kropp: `<h1>Revisorns frågor till styrelsen</h1>
${rader}
<p class="liten">Frågorna och svaren är skrivna i Styrsam. Ett svar går inte att ändra i efterhand.</p>`,
  }))
}

export function RevisorSida({ mig, foreningId, foreningNamn, las }: { mig: Mig; foreningId: string; foreningNamn: string; las: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [lista, setLista] = useState<Revisorsfraga[] | null>(null)
  const [beslut, setBeslut] = useState<LiveBeslut[]>([])
  const [namnen, setNamnen] = useState<Record<string, string>>({})
  const [fel, setFel] = useState('')
  const [version, setVersion] = useVersion()
  const [svarar, setSvarar] = useState<string | null>(null)
  const [arbetar, setArbetar] = useState('')
  // Kommer man från en faktura öppnas formuläret med fakturan vald.
  const [fran] = useState(() => { try { const v = sessionStorage.getItem(FRAGA_OM); sessionStorage.removeItem(FRAGA_OM); return v ?? '' } catch { return '' } })
  const [ny, setNy] = useState(!!fran)

  useEffect(() => {
    let borta = false
    Promise.all([hamtaRevisorsfragor(foreningId),
      hamtaBeslut(foreningId).catch(() => [] as LiveBeslut[]), hamtaGenomfordaBeslut(foreningId).catch(() => [] as LiveBeslut[])])
      .then(async ([q, b, g]) => {
        const ids = [...new Set(q.flatMap((x) => [x.stalldAv, x.svaradAv]).filter((x): x is string => !!x))]
        const n = await hamtaNamn(ids).catch(() => ({} as Record<string, string>))
        if (!borta) { setLista(q); setBeslut([...b, ...g]); setNamnen(n); setFel('') }
      }, (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const jagRevisor = mig.roll === 'revisor'
  const kanFraga = jagRevisor && !las
  const kanSvara = arOrdinarie(mig.roll) && !las
  const namn = (id: string | null) => (!id ? 'Okänd' : namnen[id] ?? 'Okänd')
  const vantar = (lista ?? []).filter((q) => !q.svar)
  const besvarade = (lista ?? []).filter((q) => !!q.svar).sort((a, b) => (b.svarad ?? '').localeCompare(a.svarad ?? ''))

  const taTillbaka = async (q: Revisorsfraga) => {
    setArbetar(q.id)
    try { await taTillbakaRevisorsfraga(q.id); meddela('Frågan är tagen tillbaka.'); setVersion((v) => v + 1) }
    catch (e) { meddelaFel(`Det gick inte att ta tillbaka frågan. ${felText(e)}`) }
    setArbetar('')
  }

  if (ny && kanFraga) {
    return <NyFraga foreningId={foreningId} beslut={beslut} fran={fran}
      klar={(text) => { setNy(false); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
  }

  const kortet = (q: Revisorsfraga) => (
    <li key={q.id} data-traff={q.id} className="kort rounded-card border border-line bg-card p-5 sm:p-6" data-test="revisorsfraga">
      {q.galler && <p className="text-muted" data-test="fraga-galler">{q.galler}</p>}
      <p className="mt-1 max-w-prose whitespace-pre-line font-serif text-h4 font-semibold">{q.text}</p>
      <p className="mt-2 text-muted">Ställd {datumMedAr(q.stalld)} av {namn(q.stalldAv)}{q.stalldAv === mig.personId ? ' (du)' : ''}.</p>
      {q.svar ? (
        <div className="mt-4 rounded-card border border-line bg-bg px-4 py-3" data-test="fraga-svar">
          <p className="font-bold">Styrelsens svar</p>
          <p className="max-w-prose whitespace-pre-line">{q.svar}</p>
          <p className="mt-1 text-muted">Besvarad {datumMedAr(q.svarad ?? '')} av {namn(q.svaradAv)}.</p>
        </div>
      ) : svarar === q.id ? (
        <SvaraForm q={q} avbryt={() => setSvarar(null)} klar={() => { setSvarar(null); meddela('Svaret är sparat. Revisorn ser det här.'); setVersion((v) => v + 1) }} />
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
          {kanSvara && <Knapp onClick={() => setSvarar(q.id)}>Svara revisorn<span className="sr-only"> på frågan {kort(q.text, 60)}</span></Knapp>}
          {kanFraga && q.stalldAv === mig.personId && <Knapp variant="lank" disabled={arbetar === q.id} onClick={() => taTillbaka(q)}>Ta tillbaka frågan<span className="sr-only"> {kort(q.text, 60)}</span></Knapp>}
        </div>
      )}
    </li>
  )

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Revisorns frågor"
        ingress={jagRevisor ? `Fråga styrelsen i ${foreningNamn} om en faktura, ett beslut eller något annat. Svaret sparas vid frågan.` : `Det revisorn har frågat styrelsen i ${foreningNamn}, och vad styrelsen har svarat.`}
        forklaring={<>
          <p>Revisorn ställer frågan här i stället för i mejl eller telefon. Då står frågan och svaret kvar på samma ställe, och nästa revisor och nästa styrelse kan läsa dem.</p>
          <p>En ordinarie ledamot svarar för styrelsen. Ett svar går inte att ändra när det är sparat. Behövs mer ställer revisorn en ny fråga.</p>
          <p>Styrsam skickar inga mejl om frågan. Styrelsen ser den på Idag, och revisorn ser svaret här och på Idag.</p>
        </>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p><div className="mt-4"><Knapp onClick={() => setVersion((v) => v + 1)}>Försök igen</Knapp></div></Kort>}
      {!lista && !fel && <Skelett rader={4} />}
      {lista && (
        <div className="space-y-10">
          {kanFraga && <div><Knapp variant="primar" onClick={() => setNy(true)}>Ställ en fråga till styrelsen</Knapp></div>}

          {lista.length === 0 && (
            <Kort>
              <p className="font-bold">{jagRevisor ? 'Du har inte ställt några frågor' : 'Revisorn har inte ställt några frågor'}</p>
              <p className="mt-1 max-w-prose text-muted">{jagRevisor
                ? 'När du undrar över en faktura eller ett beslut ställer du frågan här. Styrelsen ser den på Idag.'
                : 'När revisorn undrar över en faktura eller ett beslut står frågan här och på Idag, och en ordinarie ledamot svarar.'}</p>
            </Kort>
          )}

          {vantar.length > 0 && (
            <section aria-labelledby="rf-vantar" data-test="fragor-vantar">
              <h2 id="rf-vantar" className="text-h3">Väntar på svar</h2>
              <ul className="mt-3 space-y-5">{vantar.map(kortet)}</ul>
            </section>
          )}

          {besvarade.length > 0 && (
            <section aria-labelledby="rf-besvarade" data-test="fragor-besvarade">
              <h2 id="rf-besvarade" className="text-h3">Besvarade</h2>
              <ul className="mt-3 space-y-5">{besvarade.map(kortet)}</ul>
            </section>
          )}

          {lista.length > 0 && (
            <div><Knapp variant="lank" onClick={() => { if (!skrivUt(window.open('', '_blank'), foreningNamn, [...vantar, ...besvarade], namn)) meddela(POPUP) }}>Skriv ut frågorna och svaren</Knapp></div>
          )}
        </div>
      )}
    </div>
  )
}

function SvaraForm({ q, avbryt, klar }: { q: Revisorsfraga; avbryt: () => void; klar: () => void }) {
  const [forra, setForra] = useState(() => hamtaUtkast<{ svar: string }>(`revisorssvar:${q.id}`))
  const [svar, setSvar] = useState(forra?.svar ?? '')
  const slang = useUtkast(`revisorssvar:${q.id}`, { svar }, svar.trim() !== '')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!svar.trim()) { setFel('Skriv svaret.'); return }
    setFel(''); setSparar(true)
    try { await svaraRevisorsfraga(q.id, svar); slang(); klar() }
    catch (x) { setFel(felText(x)); setSparar(false) }
  }
  return (
    <form onSubmit={spara} noValidate className="mt-4 space-y-4" data-test="svara-form">
      {forra && <UtkastRad borjaOm={() => { slang(); setSvar(''); setForra(null) }} />}
      <Falt etikett="Svar till revisorn" hjalp="Svaret går inte att ändra när det är sparat.">
        <textarea rows={4} className={inmatning} required maxLength={2000} value={svar} onChange={(e) => setSvar(e.target.value)} />
      </Falt>
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Knapp type="submit" variant="primar" disabled={sparar}>Spara svaret</Knapp>
        <Knapp variant="lank" onClick={avbryt}>Avbryt</Knapp>
      </div>
    </form>
  )
}

function NyFraga({ foreningId, beslut, fran, klar }: { foreningId: string; beslut: LiveBeslut[]; fran: string; klar: (text?: string) => void }) {
  const franFaktura = fran.startsWith('faktura:') ? fran.slice(8) : ''
  const franBeslut = fran.startsWith('beslut:') ? fran.slice(7) : ''
  type Slag = 'allmant' | 'faktura' | 'beslut'
  const nyckel = `revisorsfraga:${foreningId}:${fran || 'allmant'}`
  const [forra, setForra] = useState(() => hamtaUtkast<{ slag: Slag; faktura: string; vilketBeslut: string; text: string }>(nyckel))
  const [slag, setSlag] = useState<Slag>(forra?.slag ?? (franFaktura ? 'faktura' : franBeslut ? 'beslut' : 'allmant'))
  const [faktura, setFaktura] = useState(forra?.faktura ?? franFaktura)
  const [vilketBeslut, setVilketBeslut] = useState(forra?.vilketBeslut ?? franBeslut)
  const [text, setText] = useState(forra?.text ?? '')
  const slang = useUtkast(nyckel, { slag, faktura, vilketBeslut, text }, text.trim() !== '')
  // Alla fakturor, också de som betalades för länge sedan. De hämtas först när frågan gäller en faktura.
  const [fakturor, setFakturor] = useState<Fakturarad[] | null>(null)
  const [fakturafel, setFakturafel] = useState('')
  const [forsok, setForsok] = useState(0)
  const [sokt, setSokt] = useState('')
  useEffect(() => {
    if (slag !== 'faktura' || fakturor) return
    let borta = false
    hamtaAllaFakturor(foreningId).then((l) => { if (!borta) { setFakturor(l); setFakturafel('') } }, (e) => { if (!borta) setFakturafel(felText(e)) })
    return () => { borta = true }
  }, [slag, fakturor, foreningId, forsok])
  const sokord = sokt.trim().toLocaleLowerCase('sv').split(/\s+/).filter(Boolean)
  const traffar = (fakturor ?? []).filter((f) => { const allt = `${f.leverantor} ${f.fakturanummer} ${Math.round(f.belopp)} ${f.forfaller}`.toLocaleLowerCase('sv'); return sokord.every((o) => allt.includes(o)) })
  // Den valda fakturan står kvar i listan även när sökningen gäller något annat.
  const valbara = faktura && !traffar.some((f) => f.id === faktura) ? [...(fakturor ?? []).filter((f) => f.id === faktura), ...traffar] : traffar
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    const saknas = [slag === 'faktura' && !faktura && 'Välj fakturan frågan gäller.', slag === 'beslut' && !vilketBeslut && 'Välj beslutet frågan gäller.',
      text.trim().length < 3 && 'Skriv frågan.'].filter(Boolean)
    if (saknas.length) { setFel(saknas.join(' ')); return }
    setFel(''); setSparar(true)
    try {
      await stallRevisorsfraga(foreningId, { fakturaId: slag === 'faktura' ? faktura : null, beslutId: slag === 'beslut' ? vilketBeslut : null, text })
      slang()
      klar('Frågan är ställd. Styrelsen ser den på Idag.')
    } catch (x) { setFel(felText(x)); setSparar(false) }
  }
  return (
    <div>
      <Sidhuvud tillbaka={() => klar()} titel="Ställ en fråga till styrelsen" ingress="En ordinarie ledamot svarar. Frågan och svaret sparas och syns för hela styrelsen." />
      <form onSubmit={spara} noValidate className="max-w-xl space-y-6" data-test="ny-fraga">
        {forra && <UtkastRad borjaOm={() => { slang(); setText(''); setForra(null) }} />}
        <Falt etikett="Vad frågan gäller">
          <select className={inmatning} value={slag} onChange={(e) => setSlag(e.target.value as typeof slag)}>
            <option value="allmant">Något allmänt</option>
            <option value="faktura">En faktura</option>
            <option value="beslut">Ett beslut</option>
          </select>
        </Falt>
        {slag === 'faktura' && (
          fakturafel ? <Kort ton="varning"><p className="font-bold">Fakturorna gick inte att hämta. {fakturafel}</p><div className="mt-4"><Knapp onClick={() => { setFakturafel(''); setForsok((v) => v + 1) }}>Försök igen</Knapp></div></Kort>
            : !fakturor ? <Skelett rader={1} />
            : <>
              {fakturor.length > 12 && (
                <Falt etikett="Sök bland fakturorna" hjalp="Skriv leverantören, numret eller beloppet.">
                  <input type="search" className={inmatning} value={sokt} onChange={(e) => setSokt(e.target.value)} />
                </Falt>
              )}
              <Falt etikett="Faktura" hjalp={fakturor.length === 0 ? 'Det finns inga fakturor i Styrsam än. Välj Något allmänt.' : sokord.length > 0 ? (traffar.length === 0 ? 'Ingen faktura passar sökningen.' : traffar.length === 1 ? 'En faktura passar sökningen.' : `${traffar.length} fakturor passar sökningen.`) : 'Alla fakturor som har lagts in, den senaste först.'}>
                <select className={inmatning} required value={faktura} onChange={(e) => setFaktura(e.target.value)}>
                  <option value="">Välj faktura</option>
                  {valbara.map((f) => <option key={f.id} value={f.id}>{f.leverantor}, faktura {f.fakturanummer}, {kr(f.belopp)}, förfaller {datumMedAr(f.forfaller)}</option>)}
                </select>
              </Falt>
            </>
        )}
        {slag === 'beslut' && (
          <Falt etikett="Beslut" hjalp={beslut.length === 0 ? 'Det finns inga beslut att välja. Välj Något allmänt och skriv vilket beslut du menar.' : undefined}>
            <select className={inmatning} required value={vilketBeslut} onChange={(e) => setVilketBeslut(e.target.value)}>
              <option value="">Välj beslut</option>
              {beslut.map((b) => <option key={b.id} value={b.id}>{kort(b.text)}</option>)}
            </select>
          </Falt>
        )}
        <Falt etikett="Frågan">
          <textarea rows={5} className={inmatning} required minLength={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
        </Falt>
        <FelRad text={fel} />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Knapp type="submit" variant="primar" disabled={sparar}>Ställ frågan</Knapp>
          <Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp>
        </div>
      </form>
    </div>
  )
}
