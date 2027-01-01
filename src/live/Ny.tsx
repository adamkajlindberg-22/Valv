import { useEffect, useState } from 'react'
import { Ikon, Knapp, Kort, Markning, Sidhuvud, Skelett, useApp } from '../ui'
import {
  arOrdinarie, hamtaArenden, hamtaAttestregler, hamtaBeslut, hamtaDokument, hamtaFakturor, hamtaInforMotet, hamtaJav, hamtaKontakter, hamtaMoten, hamtaProtokoll,
  hamtaRutinLasningar, hamtaStyrelsen, hamtaVemBetalar, lokalIdag, STYRELSEROLLER,
  type Dok, type InforMotet, type Javsdeklaration, type Kontakt, type Ledamot, type LiveArende, type LiveBeslut, type LiveFaktura, type Mig, type Mote, type Protokoll, type RutinLasning,
} from './data'
import { NY_SEDD } from './genvag'
import { oppnaFil } from './hjalp'
import { rutinVersion } from './rutin'
import { dagIhop as dag, datumIhop as datumMedAr, felText, kr } from './text'
import { useVersion } from './nat'

// En kort genomgång för den som är ny i styrelsen, eller ny i Styrsam: rollen, de andra, det som ska göras först
// och hur en faktura går till betalning. Allt hämtas ur det som redan finns i föreningen. Inget sparas härifrån.

const ROLL: Record<string, string> = {
  ordforande: 'ordförande', sekreterare: 'sekreterare', kassor: 'kassör', ledamot: 'ledamot', suppleant: 'suppleant',
  revisor: 'revisor', forvaltare: 'förvaltare', valberedning: 'ledamot i valberedningen',
}

// Vad rollen gör i Styrsam. Meningarna säger bara sådant som appen faktiskt gör.
function rollen(roll: string, suppleanterAttesterar: boolean, betalarSjalv: boolean | null): string[] {
  switch (roll) {
    case 'ordforande': return [
      'Du attesterar fakturor, som de andra ordinarie ledamöterna.',
      'Du och firmatecknarna bjuder in nya ledamöter under Styrelsen och avslutar uppdrag när någon slutar.',
      'Du och sekreteraren får en varning på Idag om för få har svarat att de kommer på ett möte.',
      'Du kan ställa en fråga till styrelsen mellan mötena när något inte kan vänta.',
    ]
    case 'kassor': return [
      'Du attesterar fakturor, som de andra ordinarie ledamöterna.',
      betalarSjalv === false ? 'Förvaltaren betalar fakturorna. Under Fakturor ser du vad som är attesterat.' : 'Under Fakturor ser du vad som är attesterat och ska betalas, och markerar det som betalt.',
      'Under Stäm av mot banken läser du in kontoutdraget, så syns betalningar som ingen har attesterat.',
      'Lägger du in ett nytt bankgiro för en leverantör gäller det först när en annan ledamot har godkänt det.',
    ]
    case 'sekreterare': return [
      'Du skriver protokollet under Protokoll. Dagordningen blir punkterna, och spelar ni in mötet finns ett förslag till protokoll efteråt.',
      'När protokollet är klart läggs besluten in under Beslut att följa upp, med ansvarig och datum.',
      'Du och ordföranden får en varning på Idag om för få har svarat att de kommer på ett möte.',
      'Du attesterar fakturor, som de andra ordinarie ledamöterna.',
    ]
    case 'ledamot': return [
      'Du attesterar fakturor. En faktura du själv har lagt in attesterar någon annan.',
      'Du svarar ja, nej eller jäv på frågor som styrelsen avgör mellan mötena.',
      'Du svarar på kallelsen, så att styrelsen vet i god tid om mötet blir beslutsfört.',
      'Du kan svara medlemmar under Ärenden och skriva i händelseloggen.',
    ]
    case 'suppleant': return [
      'Du går in när en ordinarie ledamot är borta. Svara på kallelsen, så vet styrelsen om du kommer.',
      suppleanterAttesterar ? 'I er förening har styrelsen beslutat att suppleanter får attestera fakturor.' : 'I er förening attesterar suppleanter inte fakturor. Det kan styrelsen ändra under Föreningen.',
      'Du läser allt som styrelsen läser, men svarar inte på frågor som avgörs mellan mötena.',
    ]
    case 'revisor': return [
      'Du läser allt som styrelsen läser, men ändrar ingenting.',
      'Kontrollrapporten visar hur fakturorna har kontrollerats under året.',
      'Under Revisorns frågor frågar du styrelsen om en faktura eller ett beslut. Svaret sparas vid frågan.',
      'Under Stäm av mot banken ser du utbetalningar som inte stämmer med de attesterade fakturorna.',
    ]
    default: return ['Du läser det som styrelsen har lagt in i Styrsam.']
  }
}

// Null betyder att det inte gick att hämta. Då står det så, i stället för att inget väntar.
type Data = {
  sty: Ledamot[]; moten: Mote[] | null; infor: InforMotet | null; prot: Protokoll[] | null; dok: Dok[] | null; dekl: Javsdeklaration[] | null; rut: RutinLasning[] | null
  regler: { grans: number; suppleanter: boolean } | null; fakt: LiveFaktura[] | null; beslut: LiveBeslut[] | null; arenden: LiveArende[] | null; sjalv: boolean | null; kontakter: Kontakt[] | null
}

export function NySida({ mig, foreningId, foreningNamn }: { mig: Mig; foreningId: string; foreningNamn: string }) {
  const { ga, meddela } = useApp()
  const [d, setD] = useState<Data | null>(null)
  const [fel, setFel] = useState('')
  const [version, setVersion] = useVersion()

  useEffect(() => { try { localStorage.setItem(NY_SEDD, mig.personId) } catch { /* raden på Idag står kvar */ } }, [mig.personId])
  useEffect(() => {
    let borta = false
    Promise.all([hamtaStyrelsen(foreningId), hamtaMoten(foreningId).catch(() => null), hamtaInforMotet(foreningId).catch(() => null),
      hamtaProtokoll(foreningId).catch(() => null), hamtaDokument(foreningId).catch(() => null),
      hamtaJav(foreningId).then((j) => j.deklarationer).catch(() => null), hamtaRutinLasningar(foreningId).catch(() => null), hamtaAttestregler(foreningId).catch(() => null),
      hamtaFakturor(foreningId).catch(() => null), hamtaBeslut(foreningId).catch(() => null), hamtaArenden(foreningId).catch(() => null),
      hamtaVemBetalar(foreningId).catch(() => null), hamtaKontakter(foreningId).catch(() => null)])
      .then(([sty, moten, infor, prot, dok, dekl, rut, regler, fakt, beslut, arenden, sjalv, kontakter]) => { if (!borta) { setD({ sty, moten, infor, prot, dok, dekl, rut, regler, fakt, beslut, arenden, sjalv, kontakter }); setFel('') } },
        (e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const roll = mig.roll ?? ''
  const minaRoller = mig.roller.length > 0 ? mig.roller : [roll]
  const iStyrelsen = STYRELSEROLLER.includes(roll)
  const ar = Number(lokalIdag().slice(0, 4))

  const steg = (klart: boolean, titel: string, text: string, knapp?: { namn: string; till: () => void }, nyckel?: string) => (
    <li key={nyckel ?? titel} className="flex items-start gap-3 py-4" data-test="ny-steg">
      <Ikon namn={klart ? 'klar' : 'pil'} className={`mt-1 size-5 shrink-0 ${klart ? 'text-ok' : 'text-muted'}`} />
      <div className="min-w-0 flex-1">
        <p className="font-bold">{titel}{klart && <span className="ml-3 align-middle"><Markning ton="klar">Klart</Markning></span>}</p>
        <p className="max-w-prose text-muted">{text}</p>
        {knapp && <p className="mt-1"><Knapp variant="lank" onClick={knapp.till}>{knapp.namn}</Knapp></p>}
      </div>
    </li>
  )

  const innehall = () => {
    if (!d) return null
    const personer = d.sty.filter((l, i, a) => a.findIndex((x) => x.personId === l.personId) === i)
      .map((l) => ({ ...l, roller: d.sty.filter((x) => x.personId === l.personId).map((x) => ROLL[x.roll] ?? x.roll) }))
    const kommande = (d.moten ?? []).filter((m) => m.planerat && new Date(`${m.datum}T${m.tid}`).getTime() > Date.now()).sort((a, b) => a.datum.localeCompare(b.datum))[0]
    const harSvarat = !!kommande && !!d.infor?.svar.some((s) => s.moteId === kommande.id && s.personId === mig.personId)
    const harNummer = !!d.kontakter?.find((k) => k.personId === mig.personId)?.telefon
    const deklarerat = !!d.dekl?.some((x) => x.personId === mig.personId && x.ar === ar)
    const version = d.regler ? rutinVersion(d.regler) : ''
    const lastRutin = !!version && !!d.rut?.some((r) => r.personId === mig.personId && r.version === version)
    const protokoll = (d.prot ?? []).filter((p) => p.status !== 'utkast').sort((a, b) => b.datum.localeCompare(a.datum)).slice(0, 3)
    const stadgar = (d.dok ?? []).filter((x) => x.typ.toLowerCase() === 'stadgar' && !x.borttagen).sort((a, b) => (b.datum ?? b.uppladdad).localeCompare(a.datum ?? a.uppladdad))[0]
    const attAttestera = (d.fakt ?? []).filter((f) => f.status === 'att_attestera').length
    const sparrade = (d.fakt ?? []).filter((f) => f.status === 'sparrad').length
    const obesvarade = (d.arenden ?? []).filter((a) => a.vantar).length
    return (
      <div className="space-y-12">
        <section aria-labelledby="ny-roll" data-test="ny-roll">
          <h2 id="ny-roll" className="text-h3">{minaRoller.length > 1 ? 'Dina roller' : 'Din roll'}: {minaRoller.map((r) => ROLL[r] ?? 'ledamot').join(' och ')}</h2>
          <ul className="mt-3 max-w-prose list-disc space-y-2 pl-6">
            {[...new Set(minaRoller.flatMap((r) => rollen(r, !!d.regler?.suppleanter, d.sjalv)))].map((t) => <li key={t}>{t}</li>)}
          </ul>
          <p className="mt-3 max-w-prose text-muted">Vad som gäller för rollen i just er förening står i stadgarna och i styrelsens egna beslut.</p>
        </section>

        <section aria-labelledby="ny-forst" data-test="ny-forst">
          <h2 id="ny-forst" className="text-h3">Gör det här först</h2>
          <ul className="mt-1 divide-y divide-line">
            {d.kontakter && steg(harNummer, 'Lägg in ditt telefonnummer',
              harNummer ? 'Styrelsen och revisorn ser det under Styrelsen, och under Om något händer.' : 'Då når de andra dig när något är bråttom. Bara styrelsen och revisorn ser det, och det tas bort när uppdraget är slut.',
              harNummer ? undefined : { namn: 'Gå till Styrelsen', till: () => ga('styrelsen') })}
            {iStyrelsen && steg(deklarerat, 'Lämna din jävsdeklaration',
              deklarerat ? `Du har lämnat deklarationen för ${ar}.` : 'Säg om du har en koppling till någon av föreningens leverantörer. Då attesterar du inte deras fakturor.',
              deklarerat ? undefined : { namn: 'Gå till jävsdeklarationen', till: () => ga('jav') })}
            {iStyrelsen && steg(lastRutin, 'Läs rutinen mot bedrägerier',
              lastRutin ? 'Du har läst den version som gäller nu.' : 'Hur styrelsen hanterar fakturor, nya bankgiron och mejl som ber om en snabb betalning. Märk den som läst när du är klar.',
              lastRutin ? undefined : { namn: 'Läs rutinen', till: () => ga('rutin') })}
            {iStyrelsen && (kommande
              ? steg(harSvarat, harSvarat ? `Du har svarat på kallelsen till mötet ${dag(kommande.datum)}` : `Svara om du kommer på mötet ${dag(kommande.datum)}`,
                `Nästa styrelsemöte är ${datumMedAr(kommande.datum)} klockan ${kommande.tid.slice(0, 5).replace(':', '.')}${kommande.plats ? `, ${kommande.plats}` : ''}.`,
                { namn: harSvarat ? 'Se dagordningen' : 'Gå till mötet', till: () => ga('moten') }, 'mote')
              : !d.moten ? steg(false, 'Se när nästa styrelsemöte är', 'Mötena gick inte att hämta just nu.', { namn: 'Gå till mötena', till: () => ga('moten') }, 'mote')
              : steg(false, 'Inget styrelsemöte är bestämt', 'När styrelsen har bestämt en dag står den under Styrelsemöten och på Idag.', undefined, 'mote'))}
            {steg(false, 'Läs de senaste protokollen',
              !d.prot ? 'De visar vad styrelsen har beslutat och varför.' : protokoll.length === 0 ? 'Inga protokoll är skrivna i Styrsam ännu. Äldre protokoll kan ligga under Dokument och avtal.'
                : `${protokoll.length === 1 ? 'Det senaste är' : 'De senaste är'} från ${protokoll.map((p) => datumMedAr(p.datum)).join(', ').replace(/, ([^,]*)$/, ' och $1')}.`,
              { namn: d.prot && protokoll.length === 0 ? 'Gå till dokumenten' : 'Gå till protokollen', till: () => ga(d.prot && protokoll.length === 0 ? 'dokument' : 'protokoll') }, 'protokoll')}
            {steg(false, 'Läs stadgarna',
              stadgar ? `${stadgar.titel}${stadgar.datum ? `, daterade ${datumMedAr(stadgar.datum)}` : ''}.` : !d.dok ? 'De säger vad styrelsen får besluta och vad som är medlemmarnas eget ansvar.' : 'Stadgarna är inte upplagda i Styrsam. Be ordföranden om dem, eller lägg upp dem under Dokument och avtal.',
              stadgar ? { namn: 'Visa stadgarna', till: () => oppnaFil(stadgar.filvag, meddela) } : { namn: 'Gå till dokumenten', till: () => ga('dokument') }, 'stadgar')}
          </ul>
        </section>

        <section aria-labelledby="ny-styrelsen" data-test="ny-styrelsen">
          <h2 id="ny-styrelsen" className="text-h3">Styrelsen i {foreningNamn}</h2>
          <ul className="ark mt-3">
            {personer.map((l) => (
              <li key={l.personId}>
                <span className="block font-bold">{l.namn}{l.personId === mig.personId ? ' (du)' : ''}</span>
                <span className="block text-muted">{l.roller.join(' och ').replace(/^./, (c) => c.toUpperCase())}{l.firmatecknare ? ', firmatecknare' : ''}</span>
              </li>
            ))}
          </ul>
        </section>

        {(iStyrelsen || roll === 'revisor') && (
          <section aria-labelledby="ny-faktura" data-test="ny-faktura">
            <h2 id="ny-faktura" className="text-h3">Så går en faktura till betalning hos er</h2>
            <ol className="mt-3 max-w-prose list-decimal space-y-2 pl-6">
              <li>Någon i styrelsen lägger in fakturan under Fakturor och säger vad den gäller: ett avtal, ett beslut eller en beställning.</li>
              <li>Styrsam jämför bankgirot med leverantörens kända bankgiro. Är det nytt eller ändrat spärras fakturan tills någon har ringt leverantören på numret i avtalet.</li>
              <li>En annan ledamot än den som lade in fakturan attesterar den.{d.regler ? ` En faktura över ${kr(d.regler.grans)} behöver två attester. Det gör också en faktura med ett nytt bankgiro.` : ''}</li>
              <li>{d.sjalv === false ? 'Först när fakturan är attesterad betalar förvaltaren den.' : d.sjalv ? 'Först när fakturan är attesterad betalar kassören den i banken och markerar den som betald.' : 'Fakturan betalas först när den är attesterad.'}</li>
            </ol>
            <p className="mt-3 max-w-prose text-muted">Styrsam flyttar aldrig pengar och loggar aldrig in på banken. Betalningen gör ni som förut.</p>
          </section>
        )}

        <section aria-labelledby="ny-vantar" data-test="ny-vantar">
          <h2 id="ny-vantar" className="text-h3">Det här väntar i styrelsen just nu</h2>
          <ul className="ark mt-3">
            <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <span>{!d.fakt ? 'Fakturorna gick inte att hämta just nu' : sparrade + attAttestera === 0 ? 'Inga fakturor väntar' : `${attAttestera === 0 ? 'Ingen faktura väntar på attest' : `${attAttestera === 1 ? 'En faktura väntar' : `${attAttestera} fakturor väntar`} på attest`}${sparrade ? `, ${attAttestera === 0 ? 'men' : 'och'} ${sparrade === 1 ? 'en är spärrad' : `${sparrade} är spärrade`}` : ''}`}</span>
              <Knapp variant="lank" onClick={() => ga('ekonomi')}>Gå till fakturorna</Knapp>
            </li>
            <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <span>{!d.beslut ? 'Besluten gick inte att hämta just nu' : d.beslut.length === 0 ? 'Inga beslut väntar på uppföljning' : d.beslut.length === 1 ? 'Ett beslut ska följas upp' : `${d.beslut.length} beslut ska följas upp`}</span>
              <Knapp variant="lank" onClick={() => ga('beslut')}>Gå till besluten</Knapp>
            </li>
            <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <span>{!d.arenden ? 'Ärendena gick inte att hämta just nu' : obesvarade === 0 ? 'Ingen medlem väntar på svar' : obesvarade === 1 ? 'En medlem väntar på svar' : `${obesvarade} medlemmar väntar på svar`}</span>
              <Knapp variant="lank" onClick={() => ga('arenden')}>Gå till ärenden</Knapp>
            </li>
          </ul>
        </section>

        <section aria-labelledby="ny-sedan" className="max-w-prose">
          <h2 id="ny-sedan" className="text-h3">Sedan</h2>
          <p className="mt-2">Idag visar det som väntar på just dig, det viktigaste överst. Det räcker att titta där.{arOrdinarie(roll) || roll === 'suppleant' ? ' Under Inställningar väljer du om Styrsam ska mejla dig när något väntar.' : ''}</p>
          <p className="mt-2">Den här sidan finns kvar under Meny, Ny i styrelsen. Ser du den inte där, tryck på Visa hela menyn. Är något krångligt, skriv det under Tyck till om Styrsam.</p>
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
            <Knapp variant="primar" onClick={() => ga('idag')}>Gå till Idag</Knapp>
            <Knapp variant="lank" onClick={() => ga('tycktill')}>Tyck till om Styrsam</Knapp>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div>
      <Sidhuvud tillbaka={() => ga('meny')} titel="Ny i styrelsen"
        ingress={`Din roll i ${foreningNamn}, de andra i styrelsen, det du gör först och hur en faktura går till betalning.`} />
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p><div className="mt-4"><Knapp onClick={() => setVersion((v) => v + 1)}>Försök igen</Knapp></div></Kort>}
      {!d && !fel && <Skelett rader={5} />}
      {innehall()}
    </div>
  )
}
