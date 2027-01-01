import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AllaAvsnitt, Avsnitt, Falt, Knapp, Kort, Sidhuvud, Sigill, Skelett, inmatning, useApp } from '../ui'
import { hamtaAllt, lokalIdag, type Uttag } from './data'
import { perioder, raknaKontroll, sammanfattning, type Kontroll, type Summa } from './kontroll'
import { datumIhop as datumMedAr, felText, kr, uppraknat } from './text'
import { pappersark, skrivUtPapper } from './papper.ts'
import { useVersion } from './nat'

const antalText = (n: number, en: string, flera: string) => (n === 1 ? `En ${en}` : `${n} ${flera}`)

// Revisorns frågor gäller hela tiden i Styrsam, inte bara den valda perioden.
function revisornsFragor(rader: { svar?: unknown }[]): string {
  const alla = rader.length, vantar = rader.filter((r) => !r.svar).length
  if (alla === 0) return 'Revisorn har inte ställt någon fråga till styrelsen i Styrsam.'
  const stallt = alla === 1 ? 'Revisorn har ställt en fråga till styrelsen i Styrsam.' : `Revisorn har ställt ${alla} frågor till styrelsen i Styrsam.`
  const lage = vantar === 0 ? (alla === 1 ? 'Den är besvarad.' : 'Alla är besvarade.')
    : vantar === alla ? (alla === 1 ? 'Den väntar på svar.' : 'Alla väntar på svar.')
    : `${alla - vantar === 1 ? 'En är besvarad' : `${alla - vantar} är besvarade`} och ${vantar === 1 ? 'en väntar' : `${vantar} väntar`} på svar.`
  return `${stallt} ${lage} Frågorna och svaren står under Revisorns frågor.`
}

const Del = ({ id, rubrik, forst, children }: { id: string; rubrik: string; forst?: boolean; children: ReactNode }) => <Avsnitt id={id} rubrik={rubrik} forst={forst}>{children}</Avsnitt>

// En rad i en uppställning: vad det gäller till vänster, antal och summa till höger.
function Rad({ namn, s, stark }: { namn: string; s: Summa; stark?: boolean }) {
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
      <span className={stark ? 'font-bold' : ''}>{namn}</span>
      <span className="text-right">
        <span className="font-serif text-h4 font-semibold tabular-nums">{s.antal}</span>
        <span className="sr-only">{s.antal === 1 ? ' faktura, ' : ' fakturor, '}</span>
        <span className="ml-3 inline-block min-w-[9ch] text-muted tabular-nums">{kr(s.summa)}</span>
      </span>
    </li>
  )
}

/* Kontrollrapporten visar för revisorn och stämman hur fakturorna som har lagts in i Styrsam har kontrollerats:
   hur många som attesterades, av vilka, vilka bankgiron som stoppades och vem som bekräftade dem.
   Den räknar bara på det som är sparat och säger uttryckligen vad den inte ser. */
const skydda = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const POPUP = 'Webbläsaren stoppade fönstret med sammanfattningen. Tillåt fönster från Styrsam och försök igen.'

// Sammanfattningen i en egen flik, så att den går att sätta upp på anslagstavlan eller lägga i kallelsen.
function skrivUtSammanfattning(foreningNamn: string, period: string, stycken: string[], meddela: (t: string) => void) {
  const flik = window.open('', '_blank')
  if (!flik) { meddela(POPUP); return }
  skrivUtPapper(flik, pappersark({
    titel: `Kontroll av fakturorna, ${foreningNamn}`, forening: foreningNamn, hoger: datumMedAr(lokalIdag()), extra: 'body{font-size:13pt}p{margin-bottom:4mm}',
    kropp: `<h1>Så har föreningens fakturor kontrollerats</h1><p class="liten">${skydda(period)}</p>
${stycken.map((t) => `<p>${skydda(t)}</p>`).join('')}`,
  }))
}

// Jäv, rutinen mot bedrägerier och behörigheter utanför Styrsam.
function Styrning({ k }: { k: Kontroll }) {
  const st = k.styrning
  const lista = (n: string[]) => n.join(', ')
  return (
    <Del id="k-styrning" rubrik="Jäv, rutin och behörigheter">
      <div data-test="k-styrning" className="space-y-3">
        {st.styrelsen === 0 ? <p className="text-muted">Ingen satt i styrelsen den sista dagen i perioden.</p> : (
          <>
            <p className="max-w-prose"><strong>Jävsdeklaration {st.ar}:</strong> {st.javSaknas.length === 0 ? `alla ${st.styrelsen} i styrelsen har lämnat den.` : `${st.javLamnat.length} av ${st.styrelsen} har lämnat den. Saknas: ${lista(st.javSaknas)}.`}</p>
            {st.javAktiva.length > 0 && (
              <ul className="ark">
                {st.javAktiva.map((j) => <li key={j.namn + j.leverantor}><strong>{j.namn}</strong> har jäv mot {j.leverantor}: {j.beskrivning}.</li>)}
              </ul>
            )}
            <p className="max-w-prose"><strong>Rutin mot bedrägerier:</strong> {st.rutinInte.length === 0 ? 'alla har läst den gällande versionen.' : `${st.rutinLast.length} av ${st.styrelsen} har läst den gällande versionen. Inte läst: ${lista(st.rutinInte)}.`}</p>
          </>
        )}
        <p className="max-w-prose"><strong>Behörigheter:</strong> {st.behorigheterKvar.length === 0 ? 'ingen utan uppdrag har kvar en behörighet som styrelsen har lagt in.' : `${st.behorigheterKvar.length === 1 ? 'en behörighet hos en person utan uppdrag är inte bekräftad som borttagen' : `${st.behorigheterKvar.length} behörigheter hos personer utan uppdrag är inte bekräftade som borttagna`}: ${st.behorigheterKvar.map((b) => `${b.namn} ${b.typ}`).join(', ')}.`}</p>
      </div>
    </Del>
  )
}

export function Kontrollrapport({ foreningId, foreningNamn, mittNamn }: { foreningId: string; foreningNamn: string; mittNamn: string }) {
  const { ga, meddela } = useApp()
  const [u, setU] = useState<Uttag | null>(null)
  const [fel, setFel] = useState('')
  const [val, setVal] = useState('tolv')
  const [version] = useVersion()
  useEffect(() => {
    let borta = false
    hamtaAllt(foreningId, { tillRapport: true }).then((x) => { if (!borta) setU(x) }, (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const idag = lokalIdag()
  const alla = useMemo(() => (u ? perioder(u, idag) : []), [u, idag])
  const vald = alla.find((p) => p.id === val) ?? alla[0]
  const k = useMemo(() => (u && vald ? raknaKontroll(u, vald.period) : null), [u, vald])
  const bankgirosparrar = k?.sparrar.filter((s) => s.skal === 'bankgiro') ?? [], andraSparrar = k?.sparrar.filter((s) => s.skal !== 'bankgiro') ?? []
  const periodText = vald ? `${datumMedAr(vald.period.fran)} till ${datumMedAr(vald.period.till)}` : ''

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Kontrollrapport"
        ingress={`${foreningNamn}. Så har fakturorna i Styrsam kontrollerats.`}
        forklaring={<>
          <p>Rapporten är till för revisorn och föreningsstämman. Den räknar på fakturorna som har lagts in i Styrsam: hur många som attesterades, av vilka, och vilka bankgiron som stoppades tills någon hade ringt leverantören.</p>
          <p>Styrsam ser inte föreningens bankkonto. Har styrelsen läst in kontoutdrag under Stäm av mot banken står resultatet i rapporten. Jämför ändå rapporten med kontoutdraget.</p>
        </>} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {!u && !fel && <Skelett rader={4} />}
      {u && u.fakturor.length === 0 && (
        <Kort>
          <h2 className="text-h3" data-test="utslag">Rapporten fylls när den första fakturan är inlagd</h2>
          <p className="mt-2 max-w-prose text-muted">Då visar den hur många fakturor som kom in och attesterades, av vem, och vilka bankgiron som stoppades tills någon hade ringt leverantören.</p>
        </Kort>
      )}
      {u && u.fakturor.length > 0 && k && vald && (
        <>
          <div className="utskrift-dold mb-6 max-w-sm">
            <Falt etikett="Period">
              <select value={vald.id} onChange={(e) => setVal(e.target.value)} className={inmatning}>
                {alla.map((p) => <option key={p.id} value={p.id}>{p.namn}</option>)}
              </select>
            </Falt>
          </div>
          <p className="mb-6 font-bold" data-test="period">Fakturor som kom in {periodText}.</p>
          <div className="utskrift-dold mb-10 flex flex-wrap items-center gap-x-6 gap-y-3"><Knapp variant="primar" onClick={() => window.print()}>Skriv ut rapporten</Knapp><AllaAvsnitt /></div>

          <div className="space-y-10">
            {k.alla.antal === 0 ? (
              <p className="max-w-prose text-muted" data-test="utslag">Ingen faktura lades in i Styrsam under perioden.</p>
            ) : k.avvikelser.length > 0 ? (
              <Kort ton="varning">
                <h2 className="text-h3" data-test="utslag">{antalText(k.avvikelser.length, 'avvikelse', 'avvikelser')} mot attestreglerna</h2>
                <ul className="mt-3 list-disc space-y-2 pl-6">{k.avvikelser.map((a) => <li key={a}>{a}</li>)}</ul>
                <p className="mt-3">Visa rapporten för revisorn.</p>
              </Kort>
            ) : (
              <div className="flex items-center gap-5 rounded-card border border-line bg-card p-5 sm:p-6">
                <Sigill className="size-16 shrink-0" />
                <div>
                  <h2 className="text-h3" data-test="utslag">Inga avvikelser mot attestreglerna</h2>
                  <p className="mt-1 max-w-prose text-muted">
                    {k.attesterade.antal === 0 ? 'Ingen faktura är attesterad än under perioden.'
                      : `${k.attesterade.antal === 1 ? 'Den attesterade fakturan har' : `Alla ${k.attesterade.antal} attesterade fakturor har`} så många attester som reglerna kräver, och ingen har attesterat en faktura som den själv lade in.`}
                  </p>
                </div>
              </div>
            )}

            <Del id="k-fakturor" rubrik="Fakturor" forst>
              <ul className="ark">
                <Rad namn="Kom in" s={k.alla} stark />
                <Rad namn="Attesterade" s={k.attesterade} />
                <Rad namn="Väntar på attest" s={k.vantar} />
                <Rad namn="Spärrade i dag" s={k.sparradeNu} />
                <Rad namn="Avvisade" s={k.avvisade} />
              </ul>
            </Del>

            {k.misstankta.length > 0 && (
              <Del id="k-misstankta" rubrik="Misstänkta bedrägerier">
                <ul className="ark" data-test="k-misstankta">
                  {k.misstankta.map((a) => (
                    <li key={a.leverantor + a.fakturanummer}>
                      <p className="flex flex-wrap items-baseline justify-between gap-x-6">
                        <span className="font-bold">{a.leverantor}, faktura {a.fakturanummer}</span>
                        <span className="font-serif text-h4 font-semibold tabular-nums">{kr(a.belopp)}</span>
                      </p>
                      <p className="text-muted">Bankgiro {a.bankgiro}. {a.av} {a.betald ? 'märkte' : 'avvisade'} den som misstänkt bedrägeri{a.dag ? ` ${datumMedAr(a.dag)}` : ''}{a.orsak ? `: ${a.orsak}` : ''}. {a.bekraftadAv ? `${a.bekraftadAv} bekräftade misstanken.` : 'Ingen annan ordinarie ledamot har bekräftat misstanken än.'}</p>
                      {a.betald && <p className="font-bold text-err">Fakturan är betald, {datumMedAr(a.betald)}.</p>}
                    </li>
                  ))}
                </ul>
              </Del>
            )}

            {k.avvisadeLista.length > 0 && (
              <Del id="k-avvisade" rubrik="Avvisade fakturor">
                <ul className="ark">
                  {k.avvisadeLista.map((a) => (
                    <li key={a.leverantor + a.fakturanummer}>
                      <p className="flex flex-wrap items-baseline justify-between gap-x-6">
                        <span className="font-bold">{a.leverantor}, faktura {a.fakturanummer}</span>
                        <span className="font-serif text-h4 font-semibold tabular-nums">{kr(a.belopp)}</span>
                      </p>
                      <p className="text-muted">{a.av} avvisade den{a.dag ? ` ${datumMedAr(a.dag)}` : ''}{a.orsak ? `: ${a.orsak}` : ''}.</p>
                    </li>
                  ))}
                </ul>
              </Del>
            )}

            <Del id="k-regler" rubrik="Attestreglerna">
              <ul className="max-w-prose list-disc space-y-2 pl-6">
                <li>En faktura över {kr(k.grans)} kräver två ledamöter.{k.gransandringar.map((g) => ` Till ${datumMedAr(g.dag)} var gränsen ${kr(g.fran)}.`).join('')}</li>
                <li>En faktura till ett nytt eller ändrat bankgiro stoppas tills en ledamot har ringt leverantören, och kräver sedan två ledamöter. Det nya bankgirot gäller för kommande fakturor först när en annan ledamot har godkänt det.</li>
                <li>Den som har lagt in en faktura kan inte attestera den.</li>
                <li>Varje faktura ska ha ett svar på vad den gäller: ett avtal, ett beslut eller vem i styrelsen som beställde. Vet ingen det spärras den.</li>
                <li>Flera fakturor från samma leverantör inom 30 dagar som tillsammans är över gränsen kräver två ledamöter, så att en stor faktura inte kan delas upp.</li>
              </ul>
              <p className="max-w-prose text-muted">Reglerna ligger i databasen och går inte att kringgå i appen.</p>
              <p className="max-w-prose" data-test="tva">
                {k.tva.antal === 0 ? 'Ingen attesterad faktura krävde två ledamöter under perioden.'
                  : `${antalText(k.tva.antal, 'attesterad faktura', 'attesterade fakturor')} krävde två ledamöter, sammanlagt ${kr(k.tva.summa)}: ${uppraknat([k.tva.overGrans > 0 ? `${k.tva.overGrans} över gränsen` : '', k.tva.nyttBankgiro > 0 ? `${k.tva.nyttBankgiro} efter ett nytt eller ändrat bankgiro` : '', k.tva.uppdelade > 0 ? `${k.tva.uppdelade} för att flera fakturor från samma leverantör tillsammans var över gränsen` : ''].filter(Boolean))}.`}
              </p>
              <p className="max-w-prose" data-test="utan-grund">
                {k.utanGrund.antal === 0 ? 'Alla attesterade fakturor har ett svar på vad de gäller.'
                  : `${k.utanGrund.antal === 1 ? 'En attesterad faktura saknar svar på vad den gäller' : `${k.utanGrund.antal} attesterade fakturor saknar svar på vad de gäller`}, sammanlagt ${kr(k.utanGrund.summa)}: ${k.utanGrund.lista.slice(0, 5).join('; ')}${k.utanGrund.antal > 5 ? ' med flera' : ''}. Revisorn kan fråga om dem.`}
              </p>
            </Del>

            <Del id="k-bankgiron" rubrik="Nya och ändrade bankgiron">
              {bankgirosparrar.length === 0 ? <p className="text-muted">Ingen faktura stoppades för bankgirots skull under perioden.</p> : (
                <ul className="ark">
                  {bankgirosparrar.map((s) => (
                    <li key={s.leverantor + s.fakturanummer}>
                      <p className="flex flex-wrap items-baseline justify-between gap-x-6">
                        <span className="font-bold">{s.leverantor}, faktura {s.fakturanummer}</span>
                        <span className="font-serif text-h4 font-semibold tabular-nums">{kr(s.belopp)}</span>
                      </p>
                      <p className={s.lage === 'sparrad' ? 'font-bold text-err' : 'text-muted'}>
                        Kom in {datumMedAr(s.inkom)}.{' '}
                        {s.lage === 'sparrad' ? 'Spärrad. Ingen har bekräftat bankgirot än.'
                          : s.bekraftatAv ? `${s.bekraftatAv} bekräftade bankgirot${s.samtalDag ? ` ${datumMedAr(s.samtalDag)}` : ''}.` : 'Avvisad utan att bankgirot bekräftades.'}
                        {s.lage === 'avvisad' && s.bekraftatAv ? ' Fakturan avvisades sedan.' : ''}
                      </p>
                      {s.samtal && <p className="text-muted">{s.samtal}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </Del>

            {andraSparrar.length > 0 && (
              <Del id="k-stoppade" rubrik="Stoppade av andra skäl">
                <ul className="ark" data-test="k-stoppade">
                  {andraSparrar.map((s) => (
                    <li key={s.leverantor + s.fakturanummer}>
                      <p className="flex flex-wrap items-baseline justify-between gap-x-6">
                        <span className="font-bold">{s.leverantor}, faktura {s.fakturanummer}</span>
                        <span className="font-serif text-h4 font-semibold tabular-nums">{kr(s.belopp)}</span>
                      </p>
                      <p className="font-bold text-err">Kom in {datumMedAr(s.inkom)}. {s.skal === 'okand' ? 'Spärrad. Ingen i styrelsen vet vad den gäller.' : 'Spärrad. Styrelsen har spärrat leverantören.'}</p>
                    </li>
                  ))}
                </ul>
              </Del>
            )}

            <Del id="k-vem" rubrik="Vem som har attesterat">
              {k.attesterare.length === 0 ? <p className="text-muted">Ingen attest är gjord under perioden.</p> : (
                <ul className="ark">
                  {k.attesterare.map((a) => (
                    <li key={a.namn} className="flex items-baseline justify-between gap-6">
                      <span>{a.namn}</span>
                      <span><span className="font-serif text-h4 font-semibold tabular-nums">{a.antal}</span> <span className="text-muted">{a.antal === 1 ? 'attest' : 'attester'}</span></span>
                    </li>
                  ))}
                </ul>
              )}
            </Del>

            <Del id="k-betalning" rubrik="Betalning">
              {k.betalarSjalv === true ? (
                <>
                  <ul className="ark">
                    <Rad namn="Markerade som betalda" s={k.betalda} />
                    <Rad namn="Attesterade men inte markerade som betalda" s={k.inteBetalda} />
                  </ul>
                  <p className="max-w-prose text-muted">Styrelsen betalar själv i banken och markerar sedan fakturan som betald i Styrsam. Styrsam flyttar inga pengar.</p>
                </>
              ) : k.betalarSjalv === false
                ? <p className="max-w-prose">Förvaltaren betalar föreningens fakturor. Betalningarna syns inte i Styrsam.</p>
                : <p className="max-w-prose">Föreningen har inte angett i Styrsam vem som betalar fakturorna.</p>}
            </Del>

            <Del id="k-bank" rubrik="Avstämning mot banken">
              <div data-test="k-bank" className="space-y-3">
                {!k.bank ? <p className="max-w-prose">Styrelsen har inte läst in något kontoutdrag för perioden. Utbetalningarna är därför inte jämförda med de attesterade fakturorna.</p> : (
                  <>
                    <p className="max-w-prose">{antalText(k.bank.antal, 'utbetalning', 'utbetalningar')} på sammanlagt {kr(k.bank.summa)} ur kontoutdrag som styrelsen har läst in, för {uppraknat(k.bank.tackning.map((t) => `${datumMedAr(t.fran)} till ${datumMedAr(t.till)}`))}. {k.bank.stammer === k.bank.antal ? 'Alla hör till en attesterad faktura.' : `${k.bank.stammer === 0 ? 'Ingen' : k.bank.stammer === 1 ? 'En av dem' : `${k.bank.stammer} av dem`} hör till en attesterad faktura.`}</p>
                    {k.bank.utanFaktura.antal > 0 && <p className="max-w-prose">{antalText(k.bank.utanFaktura.antal, 'utbetalning', 'utbetalningar')} på {kr(k.bank.utanFaktura.summa)} har ingen faktura i Styrsam, till exempel räntor, skatt och autogiron. {k.bank.utanFaktura.oforklarade === 0 ? 'Styrelsen har skrivit vad alla gäller.' : `${k.bank.utanFaktura.oforklarade} saknar förklaring.`}</p>}
                    {k.bank.avvek.length === 0 ? <p className="max-w-prose">Ingen utbetalning gick till en faktura som inte var attesterad, till ett annat bankgiro än fakturans eller ser ut att vara betald två gånger.</p> : (
                      <>
                        <p className="max-w-prose font-bold">{antalText(k.bank.avvek.length, 'utbetalning', 'utbetalningar')} avvek:</p>
                        <ul className="ark">
                          {k.bank.avvek.map((r, i) => (
                            <li key={i}>
                              <p><strong>{datumMedAr(r.dag)}, {kr(r.belopp)}.</strong> {r.text}</p>
                              <p className="mt-1 max-w-prose">{r.vad}</p>
                              <p className="mt-1 max-w-prose text-muted">{r.forklaring ? `Styrelsens förklaring${r.av ? `, av ${r.av}` : ''}: ${r.forklaring}` : 'Ingen i styrelsen har förklarat den.'}</p>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                    <p className="max-w-prose text-muted">Styrsam ser inte kontot. Avstämningen gäller de utdrag som styrelsen själv har hämtat från banken och läst in. Dagar utanför de utdragen är inte avstämda.</p>
                  </>
                )}
              </div>
            </Del>

            {(k.mellanMoten.length > 0 || k.reservationer.length > 0) && (
              <Del id="k-beslut" rubrik="Beslut mellan möten och reservationer">
                <div data-test="k-beslut" className="space-y-3">
                  {k.mellanMoten.length > 0 && (
                    <>
                      <p className="max-w-prose">{antalText(k.mellanMoten.length, 'beslut', 'beslut').replace(/^En /, 'Ett ')} fattades mellan mötena. Alla ordinarie ledamöter svarade, och ingen sa nej.</p>
                      <ul className="ark">
                        {k.mellanMoten.map((b, i) => <li key={i}><p className="max-w-prose"><strong>{datumMedAr(b.dag)}.</strong> {b.text}</p><p className="mt-1 text-muted">{b.anmalt ? 'Anmält i ett protokoll.' : 'Inte anmält i något protokoll än.'}</p></li>)}
                      </ul>
                    </>
                  )}
                  {k.reservationer.length > 0 && (
                    <ul className="ark">
                      {k.reservationer.map((r, i) => <li key={i}><p className="max-w-prose"><strong>{r.vem}</strong> reserverade sig mot beslutet: {r.beslut}</p></li>)}
                    </ul>
                  )}
                </div>
              </Del>
            )}

            <Styrning k={k} />

            <Del id="k-medlemmar" rubrik="Till medlemmarna">
              <div data-test="k-sammanfattning" className="space-y-3">
                <p className="max-w-prose text-muted">En kort sammanfattning att lägga i kallelsen till stämman eller sätta upp i trapphuset. Den nämner inga leverantörer eller ledamöter.</p>
                <div className="kort max-w-prose space-y-3 rounded-card border border-line bg-card p-5">
                  {sammanfattning(k, foreningNamn).map((t) => <p key={t}>{t}</p>)}
                </div>
                <Knapp variant="lank" onClick={() => skrivUtSammanfattning(foreningNamn, `Fakturor som kom in ${periodText}.`, sammanfattning(k, foreningNamn), meddela)}>Skriv ut sammanfattningen</Knapp>
              </div>
            </Del>

            <Del id="k-fragor" rubrik="Revisorns frågor">
              <div data-test="k-fragor" className="space-y-3">
                <p className="max-w-prose">{revisornsFragor(u.revisorsfragor)}</p>
                <div className="utskrift-dold"><Knapp variant="lank" onClick={() => ga('revisorsfragor')}>Visa frågorna och svaren</Knapp></div>
              </div>
            </Del>

            <Del id="k-inte" rubrik="Det rapporten inte visar">
              <p className="max-w-prose">Rapporten gäller bara fakturor som har lagts in i Styrsam. Styrsam ser inte föreningens bankkonto. {k.bank ? 'Avstämningen mot banken gäller bara de utdrag som styrelsen har läst in. En betalning som inte finns i de utdragen syns inte här.' : 'En betalning på kontoutdraget som saknas här har gått förbi attesten.'}</p>
            </Del>
          </div>
          <p className="mt-10 max-w-prose text-help text-muted">Framtagen ur Styrsam {datumMedAr(idag)} av {mittNamn}.</p>
        </>
      )}
    </div>
  )
}
