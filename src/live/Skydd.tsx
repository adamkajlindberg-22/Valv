import { useEffect, useState } from 'react'
import { Falt, Ikon, inmatning, Knapp, Kort, Markning, Sidhuvud, Skelett, useApp } from '../ui'
import {
  BEHORIGHET, STYRELSEROLLER, hamtaAttestregler, hamtaBehorigheter, hamtaJav, hamtaLeverantorer, hamtaRutinLasningar, hamtaStyrelsen, hamtaUppdrag,
  harUppdragIdag, lamnaJavsdeklaration, lasRutin, laggTillBehorighet, lokalIdag, taBortBehorighet,
  type Behorighet, type BehorighetTyp, type Jav, type Javsdeklaration, type Ledamot, type Leverantor, type Mig, type RutinLasning, type Uppdrag,
} from './data'
import { Paminn } from './Paminn'
import { MEJL_OM_BETALNING, rutinText, rutinVersion } from './rutin'
import { dagIhop as dag, felText } from './text'
import { useVersion } from './nat'

const fornamn = (n: string) => n.split(' ')[0]

// ---------------------------------------------------------------- Behörigheter utanför Styrsam
// Banken, kortet, firman, nycklarna och förvaltarens portal. När någon lämnar styrelsen tas de bort
// samma vecka, och en annan ledamot bekräftar det här.
export function BehorighetSida({ mig, foreningId, farSkriva }: { mig: Mig; foreningId: string; farSkriva: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [beh, setBeh] = useState<Behorighet[] | null>(null)
  const [upp, setUpp] = useState<Uppdrag[]>([])
  const [fel, setFel] = useState('')
  const [ny, setNy] = useState(false)
  const [arbetar, setArbetar] = useState('')
  const [version, setVersion] = useVersion()
  const idag = lokalIdag()

  useEffect(() => {
    let borta = false
    Promise.all([hamtaBehorigheter(foreningId), hamtaUppdrag(foreningId)])
      .then(([b, u]) => { if (!borta) { setBeh(b); setUpp(u); setFel('') } }, (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const namn = (id: string) => (id === mig.personId ? 'Du' : upp.find((u) => u.personId === id)?.namn ?? 'En tidigare ledamot')
  const aktiva = beh?.filter((b) => !b.borttagen) ?? []
  const kvar = aktiva.filter((b) => !harUppdragIdag(upp, b.personId, idag))
  const personer = [...new Set(aktiva.filter((b) => harUppdragIdag(upp, b.personId, idag)).map((b) => b.personId))]
  const borttagna = (beh ?? []).filter((b) => b.borttagen).slice(-5).reverse()

  const taBort = async (b: Behorighet) => {
    setArbetar(b.id)
    try {
      await taBortBehorighet(b.id)
      meddela(`Det är sparat att ${namn(b.personId) === 'Du' ? 'din' : namn(b.personId) + 's'} behörighet är borttagen.`)
      setVersion((v) => v + 1)
    } catch (e) { meddelaFel(`Det sparades inte. ${felText(e)}`) }
    setArbetar('')
  }
  const rad = (b: Behorighet, varning: boolean) => (
    <li key={b.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <span className="min-w-0">
        <span className="block font-bold">{BEHORIGHET[b.typ]}</span>
        <span className="block text-help text-muted">{b.beskrivning ? `${b.beskrivning}. ` : ''}Inlagd {dag(b.tillagd)}.</span>
      </span>
      {b.personId === mig.personId ? <Markning>Din egen, en annan bekräftar</Markning>
        : farSkriva ? <Knapp variant={varning ? 'sekundar' : 'lank'} disabled={arbetar === b.id} onClick={() => taBort(b)}>Det är borttaget<span className="sr-only">: {BEHORIGHET[b.typ]} för {namn(b.personId)}</span></Knapp>
        : null}
    </li>
  )

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Behörigheter"
        ingress="Vem som kan betala från kontot, har föreningens kort, tecknar firman eller har nycklarna."
        forklaring={<p>Styrsam ändrar ingenting i banken eller hos förvaltaren. Listan visar vad styrelsen själv har lagt in, så att inget glöms när någon lämnar styrelsen. Då tar ni bort behörigheten där den finns, och en annan ledamot bekräftar det här.</p>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {!beh && !fel && <Skelett rader={3} />}

      {kvar.length > 0 && (
        <section aria-labelledby="ska-bort" className="mb-12" data-test="ska-bort">
          <Kort ton="varning">
            <h2 id="ska-bort" className="text-h3">Ska tas bort</h2>
            <p className="mt-1">Personerna har inte längre något uppdrag i föreningen. Ta bort behörigheten i banken eller hos förvaltaren och bekräfta här.</p>
            {[...new Set(kvar.map((b) => b.personId))].map((p) => (
              <div key={p} className="mt-5">
                <h3 className="text-h4">{namn(p)}</h3>
                <ul className="mt-2 ark">{kvar.filter((b) => b.personId === p).map((b) => rad(b, true))}</ul>
              </div>
            ))}
          </Kort>
        </section>
      )}

      {beh && farSkriva && (ny
        ? <NyBehorighet foreningId={foreningId} upp={upp} idag={idag} mig={mig}
            klar={(text) => { setNy(false); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
        : <div className="mb-10"><Knapp variant={kvar.length ? 'sekundar' : 'primar'} onClick={() => setNy(true)}>Lägg in en behörighet</Knapp></div>)}

      {beh && (
        <section aria-labelledby="nu" data-test="behorigheter">
          <h2 id="nu" className="text-h3">I styrelsen i dag</h2>
          {personer.length === 0
            ? <p className="mt-2 text-muted">Inget inlagt än. Börja med vem som kan betala från föreningens konto och vem som tecknar firman.</p>
            : personer.map((p) => (
              <div key={p} className="mt-6">
                <h3 className="text-h4">{p === mig.personId ? `${upp.find((u) => u.personId === p)?.namn ?? 'Du'} (du)` : namn(p)}</h3>
                <ul className="mt-2 ark">{aktiva.filter((b) => b.personId === p).map((b) => rad(b, false))}</ul>
              </div>
            ))}
        </section>
      )}

      {borttagna.length > 0 && (
        <section aria-labelledby="borttagna" className="mt-12">
          <h2 id="borttagna" className="text-h3">Senast borttagna</h2>
          <ul className="mt-4 ark">
            {borttagna.map((b) => (
              <li key={b.id}>
                <span className="block font-bold">{BEHORIGHET[b.typ]}</span>
                <span className="block text-help text-muted">{namn(b.personId)}. Borttagen {dag(b.borttagen!)}{b.borttagenAv ? `, bekräftat av ${namn(b.borttagenAv) === 'Du' ? 'dig' : namn(b.borttagenAv)}` : ''}.</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function NyBehorighet({ foreningId, upp, idag, mig, klar }: { foreningId: string; upp: Uppdrag[]; idag: string; mig: Mig; klar: (text: string) => void }) {
  // Också den som har lämnat styrelsen går att välja: det är då en behörighet lätt blir kvar.
  const alla = [...new Map(upp.filter((u) => u.roll !== 'boende').map((u) => [u.personId, u.namn])).entries()]
  const lamnat = (id: string) => !harUppdragIdag(upp, id, idag)
  const personer = [...alla.filter(([id]) => !lamnat(id)), ...alla.filter(([id]) => lamnat(id))]
  const [person, setPerson] = useState('')
  const [typ, setTyp] = useState<BehorighetTyp | ''>('')
  const [besk, setBesk] = useState('')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!person) { setFel('Välj vem som har behörigheten.'); return }
    if (!typ) { setFel('Välj vad personen kan göra eller har.'); return }
    if (typ === 'annat' && !besk.trim()) { setFel('Skriv vad behörigheten gäller.'); return }
    setSparar(true); setFel('')
    try {
      await laggTillBehorighet(foreningId, person, typ, besk)
      const vem = personer.find(([id]) => id === person)?.[1] ?? 'personen'
      klar(`Sparat för ${person === mig.personId ? 'dig' : vem}: ${BEHORIGHET[typ]}.`)
    } catch (e) { setFel(felText(e)) }
    setSparar(false)
  }
  return (
    <form onSubmit={spara} noValidate className="mb-10 kort rounded-card border border-ink bg-card p-5 sm:p-6" data-test="ny-behorighet">
      <h2 className="text-h3">Lägg in en behörighet</h2>
      <div className="mt-5 space-y-5">
        <Falt etikett="Vem">
          <select required className={inmatning} value={person} onChange={(e) => setPerson(e.target.value)}>
            <option value="">Välj person</option>
            {personer.map(([id, n]) => <option key={id} value={id}>{id === mig.personId ? `${n} (du)` : lamnat(id) ? `${n}, har inget uppdrag i dag` : n}</option>)}
          </select>
        </Falt>
        <Falt etikett="Vad">
          <select required className={inmatning} value={typ} onChange={(e) => setTyp(e.target.value as BehorighetTyp)}>
            <option value="">Välj behörighet</option>
            {(Object.keys(BEHORIGHET) as BehorighetTyp[]).map((t) => <option key={t} value={t}>{BEHORIGHET[t]}</option>)}
          </select>
        </Falt>
        <Falt etikett={typ === 'annat' ? 'Vad gäller det' : 'Mer om det, om det behövs'} hjalp="Till exempel vilken bank, vilket kort eller vilka nycklar. Skriv aldrig koder eller lösenord här.">
          <input required={typ === 'annat'} className={inmatning} value={besk} maxLength={200} onChange={(e) => setBesk(e.target.value)} />
        </Falt>
      </div>
      {fel && <p className="mt-4 font-bold text-err" role="alert">{fel}</p>}
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Knapp type="submit" disabled={sparar}>Spara behörigheten</Knapp>
        <Knapp variant="lank" onClick={() => klar('')}>Avbryt</Knapp>
      </div>
    </form>
  )
}

// ---------------------------------------------------------------- Jävsdeklaration
// En gång om året svarar varje ledamot på om de har en koppling till någon leverantör.
// Den som har jäv attesterar inte leverantörens fakturor. Det stoppas i databasen.
export function JavSida({ mig, foreningId, farSkriva }: { mig: Mig; foreningId: string; farSkriva: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [lev, setLev] = useState<Leverantor[] | null>(null)
  const [jav, setJav] = useState<{ jav: Jav[]; deklarationer: Javsdeklaration[] } | null>(null)
  // Kopplingarna som är sparade. Avbryt går tillbaka till dem.
  const sparade = (l: Jav[]) => Object.fromEntries(l.filter((x) => !x.upphort && x.personId === mig.personId).map((x) => [x.leverantorId, x.beskrivning]))
  const [styrelsen, setStyrelsen] = useState<Ledamot[]>([])
  const [val, setVal] = useState<Record<string, string>>({})
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const [andrar, setAndrar] = useState(false)
  const [brist, setBrist] = useState('')
  const [version, setVersion] = useVersion()
  const ar = Number(lokalIdag().slice(0, 4))

  useEffect(() => {
    let borta = false
    Promise.all([hamtaLeverantorer(foreningId), hamtaJav(foreningId), hamtaStyrelsen(foreningId).then((l) => l.filter((x) => STYRELSEROLLER.includes(x.roll))).catch(() => [] as Ledamot[])])
      .then(([l, j, s]) => {
        if (borta) return
        setLev(l.filter((x) => !x.blockerad)); setJav(j); setStyrelsen(s); setFel('')
        setVal(sparade(j.jav))
      }, (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version, mig.personId])

  const minDekl = jav?.deklarationer.find((d) => d.personId === mig.personId && d.ar === ar)
  const visaFormular = farSkriva && (!minDekl || andrar)
  const levNamn = (id: string) => lev?.find((l) => l.id === id)?.namn ?? 'En leverantör'
  const vem = (id: string) => (id === mig.personId ? 'Du' : styrelsen.find((s) => s.personId === id)?.namn ?? 'En ledamot')

  const lamna = async (e: React.FormEvent) => {
    e.preventDefault()
    const kopplingar = Object.entries(val).map(([leverantor, beskrivning]) => ({ leverantor, beskrivning: beskrivning.trim() }))
    if (kopplingar.some((k) => k.beskrivning.length < 3)) { setBrist('Skriv kort vad kopplingen är för varje leverantör du har kryssat i.'); return }
    setBrist(''); setSparar(true)
    try {
      await lamnaJavsdeklaration(foreningId, kopplingar)
      meddela(kopplingar.length === 0 ? `Din jävsdeklaration för ${ar} är lämnad. Du har ingen koppling till någon leverantör.`
        : `Din jävsdeklaration för ${ar} är lämnad. Du attesterar inte fakturor från ${kopplingar.map((k) => levNamn(k.leverantor)).join(' och ')}.`)
      setAndrar(false); setVersion((v) => v + 1)
    } catch (e) { meddelaFel(`Deklarationen sparades inte. ${felText(e)}`) }
    setSparar(false)
  }

  const aktivaJav = jav?.jav.filter((j) => !j.upphort) ?? []
  const lamnat = styrelsen.filter((s) => jav?.deklarationer.some((d) => d.personId === s.personId && d.ar === ar))
  const saknas = styrelsen.filter((s) => !lamnat.includes(s))

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Jävsdeklaration"
        ingress={`Har du en koppling till någon av föreningens leverantörer? Svara en gång om året.`}
        forklaring={<p>Jäv betyder att du har ett eget intresse, till exempel att en släkting äger firman eller att du själv har uppdrag åt den. Den som har jäv attesterar inte leverantörens fakturor och deltar inte i beslut om dem. Det skyddar både föreningen och dig. Styrsam stoppar en attest från den som har anmält jäv.</p>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {(!lev || !jav) && !fel && <Skelett rader={3} />}

      {lev && jav && minDekl && !andrar && (
        <Kort ton="klar" className="mb-10">
          <p className="flex items-start gap-2 font-bold"><Ikon namn="klar" className="mt-1 size-5 shrink-0 text-ok" />Du lämnade din deklaration för {ar} den {dag(minDekl.lamnad)}.</p>
          <p className="mt-1 text-muted">{Object.keys(val).length === 0 ? 'Du har ingen koppling till någon leverantör.' : `Du har jäv mot ${Object.keys(val).map(levNamn).join(' och ')}.`}</p>
          {farSkriva && <div className="mt-3"><Knapp variant="lank" onClick={() => setAndrar(true)}>Ändra deklarationen</Knapp></div>}
        </Kort>
      )}

      {lev && jav && visaFormular && (
        <form onSubmit={lamna} noValidate className="mb-12" data-test="javsformular">
          <h2 className="text-h3">Din deklaration för {ar}</h2>
          <p className="mt-1 text-muted">Kryssa i de leverantörer du har en koppling till. Har du ingen, lämna deklarationen utan kryss.</p>
          {lev.length === 0 ? <p className="mt-4 text-muted">Föreningen har inga leverantörer inlagda än.</p> : (
            <ul className="mt-4 ark">
              {lev.map((l) => {
                const med = l.id in val
                return (
                  <li key={l.id}>
                    <label className="flex min-h-12 cursor-pointer items-center gap-3">
                      <input type="checkbox" className="size-6 shrink-0 accent-[var(--color-primary)]" checked={med}
                        onChange={(e) => setVal((v) => { const n = { ...v }; if (e.target.checked) n[l.id] = ''; else delete n[l.id]; return n })} />
                      <span className="font-bold">{l.namn}</span>
                    </label>
                    {med && (
                      <div className="mt-2 pl-9">
                        <Falt etikett="Vad är kopplingen" hjalp="Till exempel att din bror äger firman.">
                          <input required minLength={3} className={inmatning} value={val[l.id]} maxLength={300} onChange={(e) => setVal((v) => ({ ...v, [l.id]: e.target.value }))} />
                        </Falt>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {brist && <p className="mt-4 font-bold text-err" role="alert">{brist}</p>}
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <Knapp type="submit" variant="primar" disabled={sparar}>{Object.keys(val).length === 0 ? 'Lämna deklarationen utan jäv' : 'Lämna deklarationen'}</Knapp>
            {andrar && <Knapp variant="lank" onClick={() => { setVal(sparade(jav?.jav ?? [])); setBrist(''); setAndrar(false) }}>Avbryt</Knapp>}
          </div>
        </form>
      )}

      {lev && jav && (
        <section aria-labelledby="styrelsens" data-test="javsoversikt">
          <h2 id="styrelsens" className="text-h3">Styrelsen {ar}</h2>
          <p className="mt-1 text-muted">{saknas.length === 0 ? 'Alla i styrelsen har lämnat sin deklaration.' : `${lamnat.length} av ${styrelsen.length} har lämnat sin deklaration.`}{saknas.length > 0 ? ` Kvar: ${saknas.map((s) => s.personId === mig.personId ? 'du' : fornamn(s.namn)).join(', ')}.` : ''}</p>
          {farSkriva && <Paminn foreningId={foreningId} minNamn={mig.namn} etikett="Påminn dem som är kvar" om={{ typ: 'jav', ar }} vem={saknas.filter((s) => s.personId !== mig.personId)} />}
          {aktivaJav.length > 0 && (
            <ul className="mt-4 ark">
              {aktivaJav.map((j) => (
                <li key={j.id}>
                  <span className="block font-bold">{vem(j.personId)} har jäv mot {levNamn(j.leverantorId)}</span>
                  <span className="block text-help text-muted">{j.beskrivning}. Anmält {dag(j.anmald)}.</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Rutin mot bedrägerier
// Skriven utifrån föreningens egna attestregler. Var och en bekräftar att de har läst den, och revisorn ser vilka.
export function RutinSida({ mig, foreningId, foreningNamn, farSkriva }: { mig: Mig; foreningId: string; foreningNamn: string; farSkriva: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [regler, setRegler] = useState<{ grans: number; suppleanter: boolean } | null>(null)
  const [last, setLast] = useState<RutinLasning[]>([])
  const [styrelsen, setStyrelsen] = useState<Ledamot[]>([])
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const [version, setVersion] = useVersion()

  useEffect(() => {
    let borta = false
    Promise.all([hamtaAttestregler(foreningId), hamtaRutinLasningar(foreningId), hamtaStyrelsen(foreningId).then((l) => l.filter((x) => STYRELSEROLLER.includes(x.roll))).catch(() => [] as Ledamot[])])
      .then(([r, l, s]) => { if (!borta) { setRegler(r); setLast(l); setStyrelsen(s); setFel('') } }, (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const v = regler ? rutinVersion(regler) : ''
  const jagHarLast = last.find((l) => l.personId === mig.personId && l.version === v)
  const harLast = styrelsen.filter((s) => last.some((l) => l.personId === s.personId && l.version === v))
  const inte = styrelsen.filter((s) => !harLast.includes(s))
  const bekrafta = async () => {
    setSparar(true)
    try {
      await lasRutin(foreningId, v)
      meddela('Det är sparat att du har läst rutinen.')
      setVersion((x) => x + 1)
    } catch (e) { meddelaFel(`Det sparades inte. ${felText(e)}`) }
    setSparar(false)
  }

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Rutin mot bedrägerier"
        ingress={`Så hanterar styrelsen i ${foreningNamn} fakturor, bankgiron och mejl om betalningar.`}
        forklaring={<p>Rutinen bygger på föreningens attestregler. När reglerna ändras ändras rutinen, och var och en läser den igen. Skriv ut den och ta med den till ett styrelsemöte, så kan ni besluta om den.</p>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {!regler && !fel && <Skelett rader={4} />}

      {regler && (
        <>
          <details className="utskrift-dold mb-10 kort rounded-card border border-line bg-card p-5 sm:p-6" data-test="mejl-om-betalning">
            <summary className="cursor-pointer py-2.5 font-bold">Jag fick ett mejl om en betalning</summary>
            <ol className="mt-4 list-decimal space-y-2 pl-6">
              {MEJL_OM_BETALNING.map((r) => <li key={r}>{r}</li>)}
            </ol>
          </details>

          <article data-test="rutin">
            {rutinText({ ...regler, samfallighet: !!mig.forening?.samfallighet }).map((a) => (
              <section key={a.rubrik} className="mb-8">
                <h2 className="text-h3">{a.rubrik}</h2>
                <ul className="mt-3 list-disc space-y-2 pl-6">
                  {a.punkter.map((p) => <li key={p}>{p}</li>)}
                </ul>
              </section>
            ))}
          </article>

          <div className="utskrift-dold mt-2 mb-12 flex flex-wrap items-center gap-4">
            {jagHarLast ? <Markning ton="klar">Du läste den {dag(jagHarLast.last)}</Markning>
              : farSkriva ? <Knapp variant="primar" disabled={sparar} onClick={bekrafta}>Jag har läst rutinen</Knapp> : null}
            <Knapp variant="lank" onClick={() => window.print()}>Skriv ut rutinen</Knapp>
          </div>

          <section aria-labelledby="vilka" data-test="rutin-lasare">
            <h2 id="vilka" className="text-h3">Vilka har läst den</h2>
            <p className="mt-1 text-muted">{inte.length === 0 ? 'Alla i styrelsen har läst den här versionen.' : `${harLast.length} av ${styrelsen.length} har läst den här versionen.`}</p>
            {farSkriva && <Paminn foreningId={foreningId} minNamn={mig.namn} etikett="Påminn dem som inte har läst" om={{ typ: 'rutin' }} vem={inte.filter((s) => s.personId !== mig.personId)} />}
            <ul className="mt-4 ark">
              {styrelsen.map((s) => {
                const l = last.find((x) => x.personId === s.personId && x.version === v)
                return (
                  <li key={s.personId} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
                    <span className="font-bold">{s.personId === mig.personId ? `${s.namn} (du)` : s.namn}</span>
                    {l ? <span className="text-muted">Läst {dag(l.last)}</span> : <Markning>Inte läst</Markning>}
                  </li>
                )
              })}
            </ul>
          </section>
        </>
      )}
    </div>
  )
}

