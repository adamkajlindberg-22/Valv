import { krTal } from './belopp'
import { useEffect, useState } from 'react'
import { Falt, Ikon, inmatning, Knapp, Kort, Sidhuvud, Skelett, useApp, Mer } from '../ui'
import { hamtaUnderhall, lokalIdag, sparaUnderhall, taBortUnderhall, underhallKlart, type Underhall } from './data'
import { felText, kr, gemen } from './text'
import { TioArsplan } from './Bilder'
import { OFFERT_FRAN } from './nyhetforslag'
import { useVersion } from './nat'

// Underhållsplanen: större arbeten i huset, år för år, med ungefärlig kostnad. Styrsam räknar inte ut avgifter
// eller avsättningar. Sidan visar bara det styrelsen har skrivit in och summan per år.

const DELAR = ['Tak', 'Fasad', 'Fönster', 'Balkonger', 'Stammar', 'Värme', 'Ventilation', 'El', 'Hiss', 'Trapphus', 'Tvättstuga', 'Gården']
const summa = (l: Underhall[]) => l.reduce((s, u) => s + (u.kostnad ?? 0), 0)

export function UnderhallSida({ foreningId, foreningNamn, farSkriva }: { foreningId: string; foreningNamn: string; farSkriva: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [lista, setLista] = useState<Underhall[] | null>(null)
  const [fel, setFel] = useState('')
  const [version, setVersion] = useVersion()
  const [redigerar, setRedigerar] = useState<Underhall | 'ny' | null>(null)
  const [tarBort, setTarBort] = useState<string | null>(null)
  const [arbetar, setArbetar] = useState('')

  useEffect(() => {
    let borta = false
    hamtaUnderhall(foreningId).then((l) => { if (!borta) { setLista(l); setFel('') } }, (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const arNu = Number(lokalIdag().slice(0, 4))
  const kvar = (lista ?? []).filter((u) => !u.klar)
  const gjort = (lista ?? []).filter((u) => u.klar).sort((a, b) => (b.klarAr ?? 0) - (a.klarAr ?? 0))
  const ar = [...new Set(kvar.filter((u) => u.ar != null).map((u) => u.ar!))].sort((a, b) => a - b)
  const utanAr = kvar.filter((u) => u.ar == null)
  const tioAr = kvar.filter((u) => u.ar != null && u.ar <= arNu + 10)
  const utanKostnad = tioAr.filter((u) => u.kostnad == null).length

  const klar = async (u: Underhall, ja: boolean) => {
    setArbetar(u.id)
    try {
      await underhallKlart(foreningId, u.id, ja)
      setVersion((v) => v + 1)
      if (ja) meddela(`${u.del}: ${gemen(u.atgard)} är markerat som gjort.`, () => { void klar(u, false); return false })
      else meddela(`${u.del}: ${gemen(u.atgard)} står i planen igen.`)
    } catch (e) { meddelaFel(`Det sparades inte. ${felText(e)}`) }
    setArbetar('')
  }
  const bort = async (u: Underhall) => {
    setArbetar(u.id)
    try { await taBortUnderhall(foreningId, u.id); meddela(`${u.del}: ${gemen(u.atgard)} är borttaget ur planen.`); setTarBort(null); setVersion((v) => v + 1) }
    catch (e) { meddelaFel(`Det togs inte bort. ${felText(e)}`) }
    setArbetar('')
  }

  if (redigerar) {
    return <UnderhallForm foreningId={foreningId} rad={redigerar === 'ny' ? null : redigerar} arNu={arNu}
      klar={(text) => { setRedigerar(null); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
  }

  const rad = (u: Underhall) => (
    <li key={u.id} data-traff={u.id} data-test="underhall-rad">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="min-w-0 max-w-prose"><span className="font-bold">{u.del}.</span> {u.atgard}</p>
        <p className="shrink-0 font-serif text-h4 font-semibold tabular-nums">{u.kostnad != null ? kr(u.kostnad) : <span className="font-sans text-body font-normal text-muted">Ingen kostnad angiven</span>}</p>
      </div>
      {u.ar != null && u.ar < arNu && <p className="mt-1 font-bold text-err">Var planerat till {u.ar}. Markera det som gjort, eller flytta det till ett senare år.</p>}
      {farSkriva && (tarBort === u.id ? (
        <div className="utskrift-dold mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
          <span className="font-bold">Ta bort raden ur planen?</span>
          <Knapp disabled={arbetar === u.id} onClick={() => bort(u)}>Ja, ta bort</Knapp>
          <Knapp variant="lank" onClick={() => setTarBort(null)}>Avbryt</Knapp>
        </div>
      ) : (
        <div className="utskrift-dold mt-3 flex flex-wrap items-center gap-x-6 gap-y-1">
          <Knapp disabled={arbetar === u.id} onClick={() => klar(u, true)}>Det är gjort<span className="sr-only">: {u.del}, {u.atgard}</span></Knapp>
          <Mer om={`${u.del}, ${u.atgard}`}>
          <Knapp variant="lank" onClick={() => { try { sessionStorage.setItem(OFFERT_FRAN, u.id) } catch { /* utan lagring väljer man arbetet på sidan */ } ga('offerter') }}>Ta in offerter<span className="sr-only"> på {gemen(u.atgard)}</span></Knapp>
          <Knapp variant="lank" onClick={() => setRedigerar(u)}>Ändra<span className="sr-only"> {u.del}, {u.atgard}</span></Knapp>
          <Knapp variant="lank" onClick={() => setTarBort(u.id)}>Ta bort<span className="sr-only"> {u.del}, {u.atgard}</span></Knapp>
          </Mer>
        </div>
      ))}
    </li>
  )

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Underhållsplan"
        ingress={`Större arbeten i huset i ${foreningNamn}, år för år, och ungefär vad de kostar.`}
        forklaring={<>
          <p>Planen visar vad som kommer, så att styrelsen kan spara i tid och ta in offerter innan det är bråttom. Skriv in det som står i föreningens underhållsplan, eller börja med det ni vet: taket, fasaden, stammarna, fönstren och hissen.</p>
          <p>Kostnaden är er egen uppskattning. Styrsam räknar inte ut avgifter eller avsättningar och ersätter inte en besiktning av huset. Har ni en plan från en besiktningsfirma, lägg in den under Dokument och avtal också.</p>
          <p>Revisorn kan läsa planen men inte ändra den.</p>
        </>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p><div className="mt-4"><Knapp onClick={() => setVersion((v) => v + 1)}>Försök igen</Knapp></div></Kort>}
      {!lista && !fel && <Skelett rader={4} />}
      {lista && (
        <div className="space-y-10">
          {farSkriva && <div className="utskrift-dold"><Knapp variant="primar" onClick={() => setRedigerar('ny')}>Lägg till ett arbete</Knapp></div>}

          {lista.length === 0 && (
            <Kort>
              <p className="font-bold">Planen är tom</p>
              <p className="mt-1 max-w-prose text-muted">{farSkriva ? 'Börja med de stora delarna av huset: när taket, fasaden och stammarna senast gjordes och när de behöver göras igen. Det räcker med ungefärliga år och kostnader.' : 'Här syns planen när styrelsen har skrivit in den.'}</p>
            </Kort>
          )}

          {tioAr.length > 0 && (
            <p className="max-w-prose" data-test="underhall-summa">
              De närmaste tio åren: {tioAr.length === 1 ? 'ett arbete' : `${tioAr.length} arbeten`}, ungefär <span className="font-serif text-h4 font-semibold tabular-nums">{kr(summa(tioAr))}</span>.
              {utanKostnad > 0 && ` ${utanKostnad === 1 ? 'Ett arbete' : `${utanKostnad} arbeten`} har ingen kostnad angiven och är inte med i summan.`}
              {tioAr.length > 1 && summa(tioAr) > 0 && ` Utslaget på tio år blir det ungefär ${kr(Math.round(summa(tioAr) / 10000) * 1000)} om året. `}
              {tioAr.length > 1 && summa(tioAr) > 0 && <Knapp variant="lank" onClick={() => ga('budget')}>Se om budgeten räcker</Knapp>}
            </p>
          )}
          <TioArsplan arbeten={kvar} arNu={arNu} />

          {ar.map((a) => {
            const rader = kvar.filter((u) => u.ar === a)
            return (
              <section key={a} aria-labelledby={`uh-${a}`} data-test="underhall-ar">
                <h2 id={`uh-${a}`} className="flex items-baseline justify-between gap-4 text-h3">
                  <span>{a}{a === arNu ? ', i år' : ''}</span>
                  {rader.length > 1 && summa(rader) > 0 && <span className="font-serif text-h4 font-semibold tabular-nums text-muted">{kr(summa(rader))}</span>}
                </h2>
                <ul className="ark mt-3">{rader.map(rad)}</ul>
              </section>
            )
          })}

          {utanAr.length > 0 && (
            <section aria-labelledby="uh-utan">
              <h2 id="uh-utan" className="text-h3">Utan år</h2>
              <ul className="ark mt-3">{utanAr.map(rad)}</ul>
            </section>
          )}

          {gjort.length > 0 && (
            <details className="utskrift-dold" data-test="underhall-gjort">
              <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline decoration-line decoration-2 underline-offset-4">Gjort: {gjort.length === 1 ? 'ett arbete' : `${gjort.length} arbeten`}</summary>
              <ul className="ark mt-3">
                {gjort.map((u) => (
                  <li key={u.id} data-traff={u.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                    <p className="min-w-0 max-w-prose"><span className="font-bold">{u.del}.</span> {u.atgard}{u.klarAr ? `. Gjort ${u.klarAr}` : ''}{u.kostnad != null ? `, beräknad kostnad ${kr(u.kostnad)}` : ''}.</p>
                    {farSkriva && <Knapp variant="lank" disabled={arbetar === u.id} onClick={() => klar(u, false)}>Inte gjort<span className="sr-only">: {u.del}, {u.atgard}</span></Knapp>}
                  </li>
                ))}
              </ul>
            </details>
          )}

          {kvar.length > 0 && <div className="utskrift-dold"><Knapp variant="lank" onClick={() => window.print()}>Skriv ut planen</Knapp></div>}
        </div>
      )}
    </div>
  )
}

function UnderhallForm({ foreningId, rad, arNu, klar }: { foreningId: string; rad: Underhall | null; arNu: number; klar: (text?: string) => void }) {
  const { meddelaFel } = useApp()
  const [del, setDel] = useState(rad?.del ?? '')
  const [atgard, setAtgard] = useState(rad?.atgard ?? '')
  const [ar, setAr] = useState(rad?.ar != null ? String(rad.ar) : '')
  const [kostnad, setKostnad] = useState(rad?.kostnad != null ? String(rad.kostnad) : '')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)

  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    const a = ar.trim() ? Number(ar) : null
    const k = krTal(kostnad), kn = k == null ? null : Math.round(k)
    if (!del.trim()) { setFel('Skriv vilken del av huset det gäller, till exempel Tak.'); return }
    if (!atgard.trim()) { setFel('Skriv vad som ska göras.'); return }
    if (a != null && (!Number.isInteger(a) || a < 1990 || a > 2100)) { setFel('Skriv året med fyra siffror, till exempel 2031.'); return }
    if (kn != null && (!Number.isFinite(kn) || kn < 0 || kn > 1000000000)) { setFel('Skriv kostnaden i hela kronor, bara siffror.'); return }
    setFel(''); setSparar(true)
    try {
      await sparaUnderhall(foreningId, rad?.id ?? null, { del, atgard, ar: a, kostnad: kn })
      klar(rad ? `${del.trim()} är ändrat i planen.` : `${del.trim()} står nu i planen${a ? ` för ${a}` : ''}.`)
    } catch (err) { meddelaFel(`Det sparades inte. ${felText(err)}`); setSparar(false) }
  }

  return (
    <form onSubmit={spara} noValidate data-test="underhall-form">
      <Sidhuvud tillbaka={() => klar()} titel={rad ? 'Ändra arbetet' : 'Lägg till ett arbete'} ingress="Ungefärliga år och kostnader räcker. Det går att ändra senare." />
      <Kort>
        <div className="space-y-5">
          <Falt etikett="Del av huset" hjalp="Till exempel Tak, Fasad, Stammar eller Hiss.">
            <input className={inmatning} maxLength={120} list="uh-delar" required value={del} onChange={(e) => setDel(e.target.value)} />
          </Falt>
          <datalist id="uh-delar">{DELAR.map((d) => <option key={d} value={d} />)}</datalist>
          <Falt etikett="Vad som ska göras" hjalp="Till exempel Lägga om taket eller Byta stammar i kök och badrum.">
            <input className={inmatning} maxLength={300} required value={atgard} onChange={(e) => setAtgard(e.target.value)} />
          </Falt>
          <div className="grid gap-5 sm:grid-cols-2">
            <Falt etikett="Planerat år" hjalp={`Till exempel ${arNu + 5}. Lämna tomt om ni inte vet.`}>
              <input className={inmatning} inputMode="numeric" maxLength={4} pattern="(19[9][0-9]|20[0-9][0-9]|2100)" value={ar} onChange={(e) => setAr(e.target.value)} />
            </Falt>
            <Falt etikett="Ungefärlig kostnad i kronor" hjalp="Lämna tomt om ni inte vet.">
              <input className={inmatning} inputMode="numeric" maxLength={14} pattern="[0-9\s.,krKR]*" value={kostnad} onChange={(e) => setKostnad(e.target.value)} />
            </Falt>
          </div>
        </div>
        {fel && <p className="mt-5 flex items-start gap-2 font-bold text-err" role="alert"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel}</p>}
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Sparar' : rad ? 'Spara ändringarna' : 'Lägg till i planen'}</Knapp>
          <Knapp variant="lank" onClick={() => klar()}>Avbryt</Knapp>
        </div>
      </Kort>
    </form>
  )
}
