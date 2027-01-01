import { useEffect, useMemo, useState } from 'react'
import { Lgh, lgh } from './lgh'
import { inmatning, Knapp, Kort, Sidhuvud, Skelett, useApp } from '../ui'
import { platsText } from './motesplats'
import {
  hamtaAret, hamtaArenden, hamtaAvslutadeArenden, hamtaAvtal, hamtaBeslut, hamtaDokument, hamtaAllaFakturor, hamtaGenomfordaBeslut, hamtaLeverantorer, hamtaMoten, hamtaProtokoll, hamtaUnderhall,
  hamtaAvstamning, hamtaBesiktningar, hamtaForslag, hamtaRevisorsfragor, hamtaLan, hamtaHandelseuppgifter, hamtaArbeten, hamtaAnsokningar, hamtaPlatser, hamtaBudgetar, synsUnderFakturor, hamtaVemBetalar, lokalIdag, hamtaStyrelsen, hamtaKontakter,
} from './data'
import { beslutad, SLAG, statusText } from './ansokan'
import { SLAGNAMN } from './budget'
import { ROLLNAMN } from './BjudIn'
import { Ring } from './Handelse'
import { TYPNAMN } from './handelse'
import { visaTraff } from './genvag'
import { avtalKort, oppnaFil } from './hjalp'
import { lamnaHitta, visaAnsokan, visaPlats } from './nyhetforslag'
import { har, kon, platsnamn, SLAG as PLATSSLAG } from './platser'
import { arendeNr, dag, datumMedAr, kr } from './text'

// Sök i allt som står i Styrsam. Allt hämtas en gång och söks i webbläsaren, så att inget extra skickas medan man skriver.
// hitta: det som ska stå i sökfältet på sidan träffen leder till. En träff utan sida är en äldre faktura, som bara finns här.
type Traff = { id: string; grupp: string; sida: string; titel: string; rad: string; text: string; hitta?: string; oppna?: string; plats?: string; radId?: string; fil?: string | null; ring?: string | null }
const GRUPPER = ['Styrelsen', 'Fakturor', 'Ärenden', 'Beslut', 'Protokoll', 'Styrelsemöten', 'Dokument', 'Avtal', 'Leverantörer', 'Årets uppgifter', 'Underhållsplan', 'Besiktningar', 'Budget', 'Föreningens lån', 'Offerter', 'Ansökningar', 'Platser och kö', 'Om något händer', 'Beslut mellan möten', 'Revisorns frågor', 'Utbetalningar från banken']
const FLEST = 6
const platt = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const STATUS: Record<string, string> = { att_attestera: 'Väntar på attest', sparrad: 'Spärrad', attesterad: 'Attesterad', avvisad: 'Avvisad' }

async function hamtaAlltSokbart(f: string): Promise<Traff[]> {
  const tom = <T,>(p: Promise<T[]>) => p.catch(() => [] as T[])
  const [fakt, ar, avsl, bes, gjorda, prot, moten, dok, avtal, lev, aret, uh, besikt, fs, bank, rf, lan, hand, offerter, budgetar, sjalv, ansokningar, platser, styrelsen, kontakter] = await Promise.all([
    tom(hamtaAllaFakturor(f)), tom(hamtaArenden(f)), tom(hamtaAvslutadeArenden(f)), tom(hamtaBeslut(f)), tom(hamtaGenomfordaBeslut(f)), tom(hamtaProtokoll(f)),
    tom(hamtaMoten(f)), tom(hamtaDokument(f)), tom(hamtaAvtal(f, true)), tom(hamtaLeverantorer(f)), tom(hamtaAret(f)), tom(hamtaUnderhall(f)),
    tom(hamtaBesiktningar(f)), tom(hamtaForslag(f)), hamtaAvstamning(f).then((x) => x.rader, () => []), tom(hamtaRevisorsfragor(f)),
    tom(hamtaLan(f)), tom(hamtaHandelseuppgifter(f)), tom(hamtaArbeten(f)), tom(hamtaBudgetar(f)), hamtaVemBetalar(f).catch(() => null), tom(hamtaAnsokningar(f)), hamtaPlatser(f).catch(() => null), tom(hamtaStyrelsen(f)), tom(hamtaKontakter(f)),
  ])
  const ut: Traff[] = []
  for (const x of styrelsen) {
    const k = kontakter.find((y) => y.personId === x.personId), roll = ROLLNAMN[x.roll] ?? 'Ledamot'
    ut.push({ id: 'w' + x.rollId, grupp: 'Styrelsen', sida: 'styrelsen', radId: x.rollId, titel: x.namn, rad: `${roll}.${k?.epost ? ` ${k.epost}` : ''}`, ring: k?.telefon, text: `styrelsen ${k?.telefon ?? ''} ${(k?.telefon ?? '').replace(/\D/g, '')}` })
  }
  for (const x of fakt) {
    // Är fakturan äldre än det som står under Fakturor visas den här, med årtal.
    const syns = synsUnderFakturor(x, sjalv), nar = syns ? dag : datumMedAr
    ut.push({ id: 'f' + x.id, grupp: 'Fakturor', sida: syns ? 'ekonomi' : '', titel: `${x.leverantor}, ${kr(x.belopp)}`, hitta: x.id, fil: syns ? null : x.underlag,
      rad: `Faktura ${x.fakturanummer}. ${x.forfaller < lokalIdag() ? 'Förföll' : 'Förfaller'} ${nar(x.forfaller)}. ${STATUS[x.status] ?? ''}.${x.betald ? ` Betald ${nar(x.betald)}.` : ''}`,
      text: `${x.leverantor} ${x.fakturanummer} ${x.belopp} ${x.bankgiro}` })
  }
  for (const x of [...ar, ...avsl]) ut.push({ id: 'a' + x.id, grupp: 'Ärenden', sida: 'arenden', titel: x.rubrik, hitta: arendeNr(x.id),
    rad: `Kom in ${dag(x.skapad)}${x.avsandare ? `, från ${x.avsandare}` : ''}.${x.besvarad ? ` Besvarat ${dag(x.besvarad)}.` : ''}`, text: `${x.rubrik} ${arendeNr(x.id)} ${x.meddelande ?? ''} ${x.avsandare ?? ''} ${x.svar ?? ''}` })
  for (const x of [...bes, ...gjorda]) ut.push({ id: 'b' + x.id, grupp: 'Beslut', sida: 'beslut', radId: x.id, titel: x.text,
    rad: `${x.paragraf ? `${x.paragraf}. ` : ''}${x.status === 'genomfort' ? 'Genomfört.' : x.status === 'avbrutet' ? 'Avbrutet.' : x.uppfoljning ? `Följs upp ${dag(x.uppfoljning)}.` : 'Inte avslutat.'}`, text: x.text })
  for (const x of prot) ut.push({ id: 'p' + x.id, grupp: 'Protokoll', sida: 'protokoll', radId: x.id, titel: `Styrelsemöte ${datumMedAr(x.datum)}`,
    rad: x.status === 'utkast' ? 'Utkast.' : `${x.innehall.punkter.length === 1 ? 'En punkt' : `${x.innehall.punkter.length} punkter`}.`, text: x.innehall.punkter.map((p) => `${p.rubrik} ${p.text} ${p.beslut.map((b) => b.text).join(' ')}`).join(' ') })
  for (const x of moten.filter((m) => m.planerat)) ut.push({ id: 'm' + x.id, grupp: 'Styrelsemöten', sida: 'moten', radId: x.id, titel: `Styrelsemöte ${datumMedAr(x.datum)}`,
    rad: `${x.plats ? `${platsText(x.plats)}. ` : ''}${x.dagordning.length === 1 ? 'En punkt' : `${x.dagordning.length} punkter`} på dagordningen.`, text: `${x.plats} ${x.dagordning.join(' ')}` })
  for (const x of dok.filter((d) => !d.borttagen)) ut.push({ id: 'd' + x.id, grupp: 'Dokument', sida: 'dokument', titel: x.titel, hitta: x.titel, rad: x.datum ? `${datumMedAr(x.datum)}.` : 'Utan datum.', text: `${x.titel} ${x.typ}` })
  for (const x of avtal) ut.push({ id: 'v' + x.id, grupp: 'Avtal', sida: 'dokument', radId: x.id, titel: `Avtalet med ${x.motpart}`, rad: `${avtalKort(x).replace(/^./, (t) => t.toUpperCase())}.`, text: x.motpart })
  for (const x of lev) ut.push({ id: 'l' + x.id, grupp: 'Leverantörer', sida: 'leverantorer', titel: x.namn, radId: x.id, hitta: x.bankgiro && !x.blockerad ? x.namn : undefined,
    rad: `${x.bankgiro ? `Bankgiro ${x.bankgiro}.` : 'Inget bankgiro.'}${x.blockerad ? ' Spärrad.' : ''}`, text: `${x.namn} ${x.orgnr ?? ''} ${x.bankgiro ?? ''} ${x.telefon ?? ''}` })
  for (const x of aret) ut.push({ id: 'u' + x.id, grupp: 'Årets uppgifter', sida: 'aret', radId: x.id, titel: x.text, rad: `Ska vara klart ${dag(x.datum)}.`, text: x.text })
  for (const x of uh) ut.push({ id: 'h' + x.id, grupp: 'Underhållsplan', sida: 'underhall', radId: x.id, titel: `${x.del}. ${x.atgard}`,
    rad: `${x.klar ? `Gjort${x.klarAr ? ` ${x.klarAr}` : ''}.` : x.ar ? `Planerat till ${x.ar}.` : 'Utan år.'}${x.kostnad != null ? ` ${kr(x.kostnad)}.` : ''}`, text: `${x.del} ${x.atgard}` })
  const UTFALL: Record<string, string> = { utan: 'Utan anmärkning', med: 'Med anmärkningar', underkand: 'Inte godkänd' }
  for (const x of besikt) ut.push({ id: 'i' + x.id, grupp: 'Besiktningar', sida: 'besiktningar', radId: x.id, titel: x.namn,
    rad: `Besiktad ${datumMedAr(x.utford)}. ${UTFALL[x.resultat]}.${x.nasta ? ` Nästa besiktning senast ${datumMedAr(x.nasta)}.` : ''}`, text: `${x.namn} ${x.utfordAv ?? ''} ${x.anteckning ?? ''} ${x.anmarkningar.map((a) => `${a.text} ${a.atgard ?? ''}`).join(' ')}` })
  for (const x of lan) ut.push({ id: 'n' + x.id, grupp: 'Föreningens lån', sida: 'lan', radId: x.id, titel: `${x.namn}, ${kr(x.belopp)}`,
    rad: x.bundenTill ? `Räntan är bunden till ${datumMedAr(x.bundenTill)}.` : 'Rörlig ränta.', text: `${x.namn} ${x.kreditgivare ?? ''} lån ränta ${x.anteckning ?? ''}` })
  for (const x of offerter) {
    const vald = x.offerter.find((o) => o.id === x.valdId)
    ut.push({ id: 'o' + x.id, grupp: 'Offerter', sida: 'offerter', radId: x.id, titel: x.rubrik, rad: vald ? `${vald.firma} är vald.` : x.offerter.length === 0 ? 'Inga offerter än.' : `${x.offerter.length === 1 ? 'En offert' : `${x.offerter.length} offerter`} att välja mellan.`,
      text: `${x.rubrik} ${x.underlag ?? ''} offert ${x.offerter.map((o) => `${o.firma} ${o.pris ?? ''}`).join(' ')}` })
  }
  for (const x of ansokningar) ut.push({ id: 's' + x.id, grupp: 'Ansökningar', sida: 'ansokningar', oppna: x.id, titel: `${SLAG[x.slag].namn}, ${lgh(x.lagenhet)}`,
    rad: `${x.sokande}. ${beslutad(x) ? `${statusText(x)} ${datumMedAr(x.beslutDatum!)}` : statusText(x)}.`, text: `${SLAG[x.slag].namn} ${SLAG[x.slag].lang} ansökan ${x.lagenhet} ${x.sokande} ${x.motpart ?? ''} ${x.beskrivning ?? ''} ${x.villkor ?? ''}` })
  for (const x of platser?.platser ?? []) {
    const v = har(x.id, platser!.innehav, lokalIdag())
    ut.push({ id: 'g' + x.id, grupp: 'Platser och kö', sida: 'platser', plats: x.id, titel: platsnamn(x), rad: v ? `${Lgh(v.lagenhet)}, ${v.namn}.` : 'Ingen har platsen.', text: `${platsnamn(x)} ${PLATSSLAG[x.slag].namn} ${v ? `${lgh(v.lagenhet)} ${v.namn}` : 'ledig'} ${x.laddning ? 'laddare elbil' : ''} ${x.anteckning ?? ''}` })
  }
  for (const s of new Set((platser?.ko ?? []).map((x) => x.slag))) kon(s, platser!.ko).forEach((x, i) => ut.push({ id: 'k' + x.id, grupp: 'Platser och kö', sida: 'platser', plats: x.id, titel: x.namn,
    rad: `Nummer ${i + 1} i kön till ${PLATSSLAG[s].flera}. ${Lgh(x.lagenhet)}.`, text: `${x.namn} ${lgh(x.lagenhet)} kö ${PLATSSLAG[s].namn} ${x.onskemal ?? ''}` }))
  for (const x of budgetar) ut.push({ id: 't' + x.id, grupp: 'Budget', sida: 'budget', titel: `Budgeten för ${x.ar}`, rad: x.antagen ? `Antagen ${datumMedAr(x.antagen)}.` : 'Ett utkast.', text: `budget ${x.ar} årsavgift avgift ${x.rader.map((r) => r.namn ?? SLAGNAMN[r.slag]).join(' ')}` })
  for (const x of hand) ut.push({ id: 'e' + x.id, grupp: 'Om något händer', sida: 'handelse', radId: x.id, titel: x.rubrik, rad: x.telefon ? `${TYPNAMN[x.typ]}.` : x.text ?? '', ring: x.telefon, text: `${x.rubrik} ${TYPNAMN[x.typ]} ${x.text ?? ''} ${x.telefon ?? ''}` })
  const LAGE: Record<string, string> = { oppet: 'Väntar på svar.', beslutat: 'Beslutat.', till_mote: 'Tas på nästa möte.', aterkallat: 'Tagen tillbaka.' }
  for (const x of fs) ut.push({ id: 'q' + x.id, grupp: 'Beslut mellan möten', sida: 'forslag', radId: x.id, titel: x.text, rad: `Ställd ${dag(x.skapad)}. ${LAGE[x.status]}`, text: `${x.text} ${x.bakgrund ?? ''}` })
  for (const x of rf) ut.push({ id: 'r' + x.id, grupp: 'Revisorns frågor', sida: 'revisorsfragor', radId: x.id, titel: x.text,
    rad: `Ställd ${dag(x.stalld)}. ${x.svar ? 'Besvarad.' : 'Väntar på svar.'}`, text: `${x.text} ${x.galler ?? ''} ${x.svar ?? ''}` })
  for (const x of bank) ut.push({ id: 'k' + x.id, grupp: 'Utbetalningar från banken', sida: 'avstamning', radId: x.id, titel: `${x.text || 'Utbetalning utan text'}, ${kr(x.belopp)}`,
    rad: `${datumMedAr(x.datum)}.${x.forklaring ? ` ${x.forklaring}.` : ''}`, text: `${x.text} ${x.belopp} ${x.forklaring ?? ''}` })
  return ut
}

export function SokSida({ foreningId }: { foreningId: string }) {
  const { ga, meddela } = useApp()
  const [allt, setAllt] = useState<Traff[] | null>(null)
  const [ord, setOrd] = useState(() => { try { return sessionStorage.getItem('valv-sok') ?? '' } catch { return '' } })
  const [visaAlla, setVisaAlla] = useState<string | null>(null)
  useEffect(() => {
    let borta = false
    hamtaAlltSokbart(foreningId).then((t) => { if (!borta) setAllt(t) })
    return () => { borta = true }
  }, [foreningId])
  useEffect(() => { try { sessionStorage.setItem('valv-sok', ord) } catch { /* sökordet sparas bara om det går */ } }, [ord])

  const delar = platt(ord).split(/\s+/).filter((d) => d.length >= 2)
  const traffar = useMemo(() => {
    if (!allt || delar.length === 0) return []
    return allt.filter((t) => { const h = platt(`${t.titel} ${t.rad} ${t.text}`); return delar.every((d) => h.includes(d)) })
  }, [allt, delar.join(' ')]) // eslint-disable-line react-hooks/exhaustive-deps
  const grupper = GRUPPER.map((g) => ({ g, l: traffar.filter((t) => t.grupp === g) })).filter((x) => x.l.length > 0)

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Sök i Styrsam" ingress="Sök efter ett beslut, en faktura, ett ärende, ett dokument, en leverantör eller någon i styrelsen." />
      <label className="block">
        <span className="mb-2 block font-bold">Vad letar du efter?</span>
        <input type="search" className={inmatning} value={ord} autoFocus enterKeyHint="search" placeholder="Till exempel tak eller cykelrum"
          onChange={(e) => { setOrd(e.target.value); setVisaAlla(null) }} data-test="sok-falt" />
      </label>
      <p className="mt-3 text-help text-muted" role="status" aria-live="polite" data-test="sok-status">
        {!allt ? 'Hämtar det som står i Styrsam.' : delar.length === 0 ? 'Skriv minst två bokstäver.'
          : traffar.length === 0 ? `Inget i Styrsam innehåller ”${ord.trim()}”. Pröva ett kortare ord.` : traffar.length === 1 ? 'En träff.' : `${traffar.length} träffar.`}
      </p>
      {!allt && <div className="mt-6"><Skelett rader={3} /></div>}
      <div className="mt-8 space-y-10">
        {grupper.map(({ g, l }) => {
          const visa = visaAlla === g ? l : l.slice(0, FLEST)
          return (
            <section key={g} aria-labelledby={`sok-${g}`} data-test="sok-grupp">
              <h2 id={`sok-${g}`} className="flex items-baseline gap-3 text-h3">{g}<span className="font-serif text-h4 font-semibold text-muted">{l.length}</span></h2>
              <ul className="ark mt-3">
                {visa.map((t) => (
                  t.sida === '' ? (
                  <li key={t.id} data-test="sok-aldre">
                    <span className="block max-w-prose font-bold">{t.titel}</span>
                    <span className="block text-muted">{t.rad}</span>
                    {t.fil && <Knapp variant="lank" onClick={() => oppnaFil(t.fil!, meddela)}>Visa fakturan<span className="sr-only"> från {t.titel}</span></Knapp>}
                  </li>
                  ) : (
                  <li key={t.id} className="!p-0">
                    <button onClick={() => { if (t.hitta) lamnaHitta(t.sida, t.hitta); if (t.oppna) visaAnsokan(t.oppna); if (t.plats) visaPlats(t.plats); if (t.radId) visaTraff(t.radId); ga(t.sida) }} className="block w-full px-4 py-4 text-left hover:bg-bg/60 sm:px-6">
                      <span className="block max-w-prose font-bold">{t.titel}</span>
                      <span className="block text-muted">{t.rad}</span>
                    </button>
                    {t.ring && <div className="-mt-3 px-4 pb-3 sm:px-6"><Ring nr={t.ring} namn={t.titel} /></div>}
                  </li>
                  )
                ))}
              </ul>
              {l.length > FLEST && visaAlla !== g && (
                <button className="mt-3 inline-flex min-h-12 items-center font-bold underline decoration-brass decoration-2 underline-offset-4" onClick={() => setVisaAlla(g)}>Visa alla {l.length} under {g}</button>
              )}
            </section>
          )
        })}
      </div>
      {allt && delar.length === 0 && (
        <Kort className="mt-8">
          <p className="max-w-prose text-muted">Styrsam söker bland styrelsens namn och nummer, fakturor, ärenden, ansökningar, platser och kö, beslut, protokoll, möten, dokumentens namn, avtal, leverantörer, årets uppgifter, underhållsplanen, besiktningar, lån, nummer och platser under Om något händer, beslut mellan möten, revisorns frågor och utbetalningar från banken. Det som står inne i uppladdade filer söks inte.</p>
        </Kort>
      )}
    </div>
  )
}
