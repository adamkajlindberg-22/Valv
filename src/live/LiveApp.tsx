import { flikFranRubrik } from '../fokus.ts'
import { lgh } from './lgh'
import { startKlar } from '../start'
import { hamtaResten, lat } from './lat'
import { SVARSMALLAR, medMall } from './svarsmallar'
import { rutinVersion } from './rutin'
import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { avbrytUppskjutet, skjutUpp, angraTid, farLamna, Etikett, Falt, Ikon, inmatning, Knapp, Kort, Lankkort, Logo, Markning, Mer, OmradeCtx, RumCtx, Ordlista, Sidhuvud, Sigill, Skelett, Stampel, useApp, useFler, useOsparat, DelaKnapp, UtkastRad, sparaVantande, vantarPaAttSparas } from '../ui'
import { platsText } from './motesplats'
import { Motesknapp } from './Motesknapp'
import { hamtaUtkast, rensaUtkast, sattUtkastagare, useUtkast } from '../utkast'
import { arVisning, supabase } from './klient'
const Meny = lat(() => import('./Sidor').then((m) => m.Meny))
const DokumentSida = lat(() => import('./Sidor').then((m) => m.DokumentSida))
const BeslutSida = lat(() => import('./Sidor').then((m) => m.BeslutSida))
const Foreningen = lat(() => import('./Sidor').then((m) => m.Foreningen))
const Installningssida = lat(() => import('./Sidor').then((m) => m.Installningssida))
const MotenSida = lat(() => import('./Moten').then((m) => m.MotenSida))
const InspelningsRad = lat(() => import('./Inspelning').then((m) => m.InspelningsRad))
const Bestall = lat(() => import('./Bestall').then((m) => m.Bestall))
const FranStyrelsen = lat(() => import('./FranStyrelsen').then((m) => m.FranStyrelsen))
const Boendesidan = lat(() => import('./FranStyrelsen').then((m) => m.Boendesidan))
const Nyhetsmejl = lat(() => import('./FranStyrelsen').then((m) => m.Nyhetsmejl))
const MittArende = lat(() => import('./MittArende').then((m) => m.MittArende))
const StyrelseSida = lat(() => import('./Styrelsen').then((m) => m.StyrelseSida))
const Paminn = lat(() => import('./Paminn').then((m) => m.Paminn))
const NySida = lat(() => import('./Ny').then((m) => m.NySida))
const RevisorSida = lat(() => import('./Revisor').then((m) => m.RevisorSida))
const AbonnemangSida = lat(() => import('./Abonnemang').then((m) => m.AbonnemangSida))
const Overlamning = lat(() => import('./Abonnemang').then((m) => m.Overlamning))
const DriftSida = lat(() => import('./Drift').then((m) => m.DriftSida))
const DriftPaIdag = lat(() => import('./Drift').then((m) => m.DriftPaIdag))
const BehorighetSida = lat(() => import('./Skydd').then((m) => m.BehorighetSida))
const JavSida = lat(() => import('./Skydd').then((m) => m.JavSida))
const RutinSida = lat(() => import('./Skydd').then((m) => m.RutinSida))
const ProtokollSida = lat(() => import('./Protokoll').then((m) => m.ProtokollSida))
const BudgetSida = lat(() => import('./Budget').then((m) => m.BudgetSida))
const AnsokningarSida = lat(() => import('./Ansokningar').then((m) => m.AnsokningarSida))
const PlatserSida = lat(() => import('./Platser').then((m) => m.PlatserSida))
const StallIKo = lat(() => import('./Platsko').then((m) => m.StallIKo))
const MinPlatsko = lat(() => import('./Platsko').then((m) => m.MinPlatsko))
const OfferterSida = lat(() => import('./Offerter').then((m) => m.OfferterSida))
const LanSida = lat(() => import('./Lan').then((m) => m.LanSida))
const HandelseSida = lat(() => import('./Handelse').then((m) => m.HandelseSida))
const LeverantorSida = lat(() => import('./Leverantorer').then((m) => m.LeverantorSida))
const AretSida = lat(() => import('./Aret').then((m) => m.AretSida))
const StammaSida = lat(() => import('./Stamma').then((m) => m.StammaSida))
const Underlag = lat(() => import('./Underlag').then((m) => m.Underlag))
const UnderhallSida = lat(() => import('./Underhall').then((m) => m.UnderhallSida))
const SokSida = lat(() => import('./Sok').then((m) => m.SokSida))
const AvstamningSida = lat(() => import('./Avstamning').then((m) => m.AvstamningSida))
const ForslagSida = lat(() => import('./Forslag').then((m) => m.ForslagSida))
const BesiktningarSida = lat(() => import('./Besiktningar').then((m) => m.BesiktningarSida))
const ForvaltningSida = lat(() => import('./Forvaltning').then((m) => m.ForvaltningSida))
const StyrelsearSida = lat(() => import('./Styrelsear').then((m) => m.StyrelsearSida))
const TyckTillSida = lat(() => import('./TyckTill').then((m) => m.TyckTillSida))
const Kontrollrapport = lat(() => import('./Kontroll').then((m) => m.Kontrollrapport))
const Visning = lazy(() => import('./visning/Visning').then((m) => ({ default: m.Visning })))
import { Lamna } from '../screens/Lamna'
import { HUSETS_FONSTER, Kvallshus } from './Kvallshus'
import { arNu as budgetar, arsnamn, period } from './budget'
import type { Arbete } from './offert'
import { pagar as pagarNu, SLAG, statusText, utanBesked, vantar as vantarPaBeslut, type Ansokan } from './ansokan'
import { rumFor } from './rum'
import { Sidomeny, useBred } from './Sidomeny'
import { KommandeSida, Framover } from './Kommande'
import {
  arLasLage, iRespit, hamtaAttestregler, arAttesterad, hamtaUppdragUtanfor, type UppdragUtanfor, finnsAvslutat, hamtaAvslutadeArenden, oppnaArende, taHandOmArende, nyFormularNyckel, attestera, avvisaFaktura, arOrdinarie, harRoll, fakturaStatus, hamtaAvtal, hamtaBeslut, laddaUpp, laggInFaktura, STYRELSEROLLER, svaraArende, taBortFil, type LiveAvtal, type LiveBeslut, avslutaArende, hamtaAbonnemang, registreraBesok, type Abonnemang, bekraftaBankgiro, farBjudaIn, inbjudanGammal, inbjudanUte, Fel, forberedKonto, formularForening,
  BETALDA_DAGAR, hamtaArenden, hamtaAttestgrans, hamtaFakturor, hamtaFormularNyckel, hamtaInbjudningar, hamtaMig, sparaValdForening, hamtaVantarI, type VantarDar, hamtaNamn, hamtaStyrelsen,
  hamtaMoten, type Mote, hamtaOanvandaForslag, hamtaMotesdokumentAttTaBort, protokollForMote, hamtaInforMotet, type InforMotet, hamtaHandelser, type Handelse, hamtaRevisorsfragor, type Revisorsfraga,
  arAvvikelse, hamtaAvstamning, hamtaBesiktningar, hamtaForslag, senasteBesiktningar, type Avstamning, type Bankrad, type Besiktning, type Forslag,
  hamtaForeningsuppgifter, hamtaHandelseuppgifter, hamtaLan, hamtaArbeten, hamtaAnsokningar, hamtaPlatser, skickaAnsokan, hamtaBudgetlage, hamtaStammor, type Lan, type Stamma, hamtaDokument, type Dok, inbjudanInfo, lamnaArende, hamtaArendemeddelanden, skrivTillMedlem, nyMedlemslank, ARENDEN_TAK, type Arendemeddelande, tackaJa, fakturaBetald, hamtaVemBetalar, hamtaLeverantorer, hamtaEgetOrgnr, hamtaAret, type Leverantor, type Arsuppgift, type Inbjudan, type Ledamot, type LiveArende, type LiveFaktura, type Mig, lokalIdag, hamtaRapporter, type Rapport, hamtaJav, hamtaBehorigheter, hamtaUppdrag, hamtaRutinLasningar, harUppdragIdag, type Behorighet, type Uppdrag, type Jav, type Javsdeklaration, type RutinLasning,
} from './data'
import { Kontakt } from './Kontakt'
import { Filval, harVal, tomtVal, valFel, valTillFil, type Val } from './Filval'

import { arendeNr, dag, dagOchTid, dagarText, dagarTill, felText, gemen, kr, datumMedAr } from './text'
import { taHitta, useHitta, visaAnsokan, visaPlats } from './nyhetforslag'
import { MOMSDAG, momslage, platsnamn, SLAG as PLATSSLAG, vantarPaStyrelsen, type Allt as Platser } from './platser'
import { startaFormularvakt } from '../formularvakt'
import { startaVersionskoll } from './nyversion'
import { hamtaIgen, startaOmhamtning, useBorta, useVersion } from './nat'
import { hamtaKopia, oppnaKopia, slangKopia, sparaAppen, sparaKopia } from './utannat'
import { LasRuta, ProvKort, type BestallRatt } from './AbRuta'
import { FelRad } from './FelRad'
import { AttBetala } from './Betala'
import { KomIgangKort } from './KomIgang'
import { omradeFor } from './omraden'
import { kanAttestera } from './paminnelse'
import { FRAGA_OM, moteRubrik, nySedd, OPPNA_PROTOKOLL, veckodag } from './genvag'
import { beslutsforText, svarslage } from './infor'
import { Handelselogg, NyttArende } from './Handelselogg'
import { bestallt } from './bestallning'
import { arStyrsamAdmin, forvaldFelsida, lyssnaEfterFel, sattFelsida } from './drift'

// Fel som uppstår i appen skickas till Styrsam, tvättade från e-post, id, nycklar och siffror.
lyssnaEfterFel()
import { boendeLank, formularLank, POPUP_STOPP_ANSLAG, skrivUtAnslag } from './anslag'
import { krTal } from './belopp'
import { FalskFaktura, GrundSvarFormular, GrundVal, grundSaknas, grundText, RadVidBedrageri, skrivUtBestridande, useGrundListor, Varningstecken } from './Bedrageri'
import styrelserum from './rum/styrelserum.webp'
import { REGISTERNAMN, varningstecken, type Tecken } from './bedrageri'
import type { GrundSvar } from './data'
import { avtalsdag, bankgiroForm, kanGallras, oppnaFil, uppfoljText, uppsagningText, type Uppgift } from './hjalp'
import { pappersark, skrivUtPapper } from './papper.ts'
const KATEGORI: Record<string, string> = {
  felanmalan: 'Felanmälan', fraga: 'Fråga', ovrigt: 'Meddelande', andrahand: 'Andrahand',
  renovering: 'Ombyggnad', storning: 'Störning', overlatelse: 'Överlåtelse',
}
// Varför fakturorna på Idag är spärrade, så att rätt sak görs: ringa, svara på vad den gäller, eller inte betala alls.
// "A", "A och B", "A, B och C"
const uppraknat = (namn: string[]) => {
  const unika = [...new Set(namn)]
  return unika.length <= 1 ? (unika[0] ?? '') : `${unika.slice(0, -1).join(', ')} och ${unika[unika.length - 1]}`
}
const sparrText = (f: LiveFaktura[]) => {
  const typer = new Set(f.map((x) => x.sparrTyp ?? 'nytt_bankgiro'))
  if (typer.size > 1) return 'De är spärrade av olika skäl. Ingen av dem kan attesteras förrän det är löst.'
  const t = [...typer][0]
  return t === 'okand_grund' ? 'Ingen i styrelsen har sagt vad fakturan gäller. Svara på det innan den kan attesteras.'
    : t === 'blockerad' ? 'Styrelsen har spärrat leverantören som misstänkt bedrägeri. Betala inte.'
    : t === 'varnat_bankgiro' ? 'Bankgirot har stoppats som misstänkt bedrägeri i en annan förening. Ring leverantören på numret i avtalet, inte numret på fakturan.'
    : 'Bankgirot är nytt för Styrsam. Ring leverantören på numret i avtalet, inte numret på fakturan, innan den kan attesteras.'
}
// Hur länge ett ärende har väntat, så som man säger det.
const vantat = (iso: string) => {
  const d = -dagarTill(iso)
  if (d <= 0) return 'Kom in i dag'
  if (d === 1) return 'Kom in i går'
  return `Har väntat i ${d} dagar`
}
// Kontaktuppgiften kommer från medlemmarnas formulär och kan vara vad som helst. Bara en riktig e-postadress
// blir en e-postlänk, och bara något som ser ut som ett telefonnummer blir en ringlänk.
const somEpost = (k: string | null) => k && /^[^\s@?&,;:<>"'/]+@[^\s@?&,;:<>"'/]+\.[^\s@?&,;:<>"'/]+$/.test(k.trim()) ? k.trim() : null
const somTelefon = (k: string | null) => k && /^[\d\s+()-]{6,20}$/.test(k.trim()) ? k.trim() : null
// Hemsidan ligger en nivå upp när appen ligger under app/. Med ?hem visas den också för den som är inloggad.
const HEMSIDA = typeof location !== 'undefined' && /\/app\/$/.test(location.pathname) ? '../?hem' : ''
const NY_LANK = 'inline-flex min-h-12 items-center text-ink underline decoration-brass decoration-1 underline-offset-4 hover:decoration-2'
const arendeLank = (nyckel: string) => `${location.origin}${location.pathname}?arende=${nyckel}`
const ROLL: Record<string, string> = {
  ordforande: 'Ordförande', sekreterare: 'Sekreterare', kassor: 'Kassör', ledamot: 'Ledamot', suppleant: 'Suppleant',
  revisor: 'Revisor', forvaltare: 'Förvaltare', valberedning: 'Valberedning',
}
const rollnamn = (r: string) => ROLL[r] ?? 'Ledamot'
// Ärendenumret som medlemmen fick i formuläret: de sex första tecknen i ärendets id.
// Tråden med medlemmen. Databasen tar högst 500 ärenden per fråga.
const hamtaTradar = async (l: LiveArende[]) => {
  const ids = l.filter((x) => x.harLank).map((x) => x.id), delar: string[][] = []
  for (let i = 0; i < ids.length; i += 500) delar.push(ids.slice(i, i + 500))
  return (await Promise.all(delar.map((d) => hamtaArendemeddelanden(d).catch(() => [] as Arendemeddelande[])))).flat()
}
const traffar = (a: LiveArende, sok: string) => {
  const q = sok.trim().toLowerCase().replace(/^#/, '')
  if (!q) return true
  return [arendeNr(a.id), a.rubrik, a.avsandare ?? '', a.kontakt ?? '', a.meddelande ?? ''].some((x) => x.toLowerCase().includes(q))
}
const SIDOR = ['idag', 'nyheter', 'platser', 'ekonomi', 'arenden', 'meny', 'dokument', 'beslut', 'styrelsen', 'foreningen', 'abonnemang', 'overlamning', 'leverantorer', 'aret', 'underlag', 'kontroll', 'installningar', 'stamma', 'behorigheter', 'jav', 'rutin', 'protokoll', 'moten', 'underhall', 'sok', 'avstamning', 'forslag', 'besiktningar', 'forvaltning', 'styrelsear', 'revisorsfragor', 'ny', 'tycktill', 'kommande', 'lan', 'handelse', 'budget', 'offerter', 'ansokningar']
// Huvudvalen, alltid i samma ordning. Allt annat nås från Meny.
const HUVUDVAL = [
  { id: 'idag', namn: 'Idag', ikon: 'idag' },
  { id: 'ekonomi', namn: 'Fakturor', ikon: 'faktura' },
  { id: 'arenden', namn: 'Ärenden', ikon: 'inkorg' },
  { id: 'meny', namn: 'Meny', ikon: 'meny' },
]
const huvudval = (sida: string) => (HUVUDVAL.some((v) => v.id === sida) ? sida : SIDOR.includes(sida) ? 'meny' : 'idag')
const NAMN_NYCKEL = 'valv-inbjudan-namn'

/* Den som hämtar koden i mejlappen kan komma tillbaka till en app som har startat om. Därför minns enheten i en timme,
   så länge koden gäller, att en kod är på väg och till vilken adress. */
const VANTAR_NYCKEL = 'valv-vantar-kod'
type Vantar = { epost: string; nar: number; inbjudan?: string }
const sparaVantar = (epost: string, inbjudan?: string) => {
  if (arVisning) return
  try { localStorage.setItem(VANTAR_NYCKEL, JSON.stringify({ epost, nar: Date.now(), inbjudan })) } catch { /* utan lagring skriver man adressen igen */ }
}
const slangVantar = () => { try { localStorage.removeItem(VANTAR_NYCKEL) } catch { /* inget att städa */ } }
const hamtaVantar = (inbjudan?: string): Vantar | null => {
  if (arVisning) return null
  try {
    const v = JSON.parse(localStorage.getItem(VANTAR_NYCKEL) ?? 'null') as Vantar | null
    if (v && Date.now() - v.nar < 36e5) return v.inbjudan === inbjudan ? v : null
    if (v) slangVantar()
  } catch { /* oläsligt räknas som inget */ }
  return null
}
const sekunderKvar = (v: Vantar | null) => (v ? Math.max(0, 60 - Math.floor((Date.now() - v.nar) / 1000)) : 0)
// Når appen inte fram säger den det, och skyller inte på koden.
const kodfel = (error: { name?: string; status?: number }) =>
  // Inloggningen kallar också serverns egna fel för nätfel, så statuskoden läses först.
  (error.status ?? 0) >= 500 ? 'Styrsam kan inte logga in någon just nu. Vänta en stund och försök igen. Koden gäller i en timme.'
    : error.name === 'AuthRetryableFetchError' || error.status === 0 || !navigator.onLine
    ? 'Det går inte att nå Styrsam just nu. Kontrollera uppkopplingen och försök igen. Koden gäller fortfarande.'
    : error.status === 429 ? 'Det har blivit för många försök på kort tid. Vänta några minuter och försök igen.'
    : 'Koden stämmer inte, eller så är den för gammal. Be om en ny kod.'

/* Utloggningen gäller den här enheten. Med alla=true loggas personen ut överallt, till exempel när en telefon är borta. */
let loggarUtSjalv = false
async function loggaUtHar(alla = false): Promise<boolean> {
  loggarUtSjalv = true
  const { error } = await supabase.auth.signOut({ scope: alla ? 'global' : 'local' })
  if (alla && error) { loggarUtSjalv = false; return false }
  rensaUtkast(); slangKopia()
  return true
}

// Supabases vanliga mejl har en länk i stället för en kod. Länken leder tillbaka hit med inloggningen
// i adressen efter #. Den läses här och tas sedan bort ur adressen, så att den inte sparas i historiken.
async function lasLankFranMejl(): Promise<string> {
  const h = new URLSearchParams(location.hash.slice(1))
  const rensa = () => history.replaceState(history.state, '', location.pathname + location.search)
  const access = h.get('access_token'), refresh = h.get('refresh_token')
  if (access && refresh) {
    rensa()
    const { error } = await supabase.auth.setSession({ access_token: access, refresh_token: refresh })
    return error ? 'Länken i mejlet fungerade inte. Be om ett nytt mejl.' : h.get('type') === 'email_change' ? 'Klart. Nu loggar du in med din nya adress.' : ''
  }
  if (h.get('error_code') || h.get('error')) {
    rensa()
    return 'Länken i mejlet är för gammal eller redan använd. Be om ett nytt mejl.'
  }
  // Den första av två länkar när någon byter adress. Bytet blir klart först med den andra.
  if (h.get('message')) {
    rensa()
    return 'Den ena adressen är bekräftad. Öppna nu länken i mejlet som gick till den andra adressen, så är bytet klart.'
  }
  return ''
}

// Riktigt läge: inloggning, Idag, attest och ärenden mot föreningens egen databas. Inget här är påhittat.
// Med ?formular=<nyckel> i adressen visas medlemmarnas formulär, utan inloggning.
// Med ?inbjudan=<nyckel> tackar en ny ledamot ja till styrelsen.
// Med ?arende=<nyckel> följer en medlem sitt eget ärende, utan inloggning.
// Med ?ko=<nyckel> ställer sig en boende i kön till en plats, och med ?plats=<nyckel> följer hen sin plats i kön.
export function LiveApp() {
  if (arVisning) return <Suspense fallback={null}><Visning /></Suspense>
  return <RiktigApp />
}

function RiktigApp() {
  const q = new URLSearchParams(location.search)
  forvaldFelsida(['formular', 'inbjudan', 'arende', 'boende', 'nyheter', 'ko', 'plats'].find((k) => q.has(k)) ?? 'inloggning')
  const formular = q.get('formular')
  const inbjudan = q.get('inbjudan')
  const arende = q.get('arende')
  const boende = q.get('boende')
  const nyheter = q.get('nyheter')
  const ko = q.get('ko')
  const plats = q.get('plats')
  useEffect(() => { if (formular || inbjudan || arende || boende || nyheter || ko || plats) startKlar() }, [formular, inbjudan, arende, boende, nyheter, ko, plats])
  if (arende) return <Suspense fallback={null}><MittArende nyckel={arende} /></Suspense>
  if (boende) return <Suspense fallback={null}><Boendesidan nyckel={boende} /></Suspense>
  if (nyheter) return <Suspense fallback={null}><Nyhetsmejl nyckel={nyheter} /></Suspense>
  if (plats) return <Suspense fallback={null}><MinPlatsko nyckel={plats} /></Suspense>
  if (ko) return <Suspense fallback={null}><StallIKo nyckel={ko} slag={q.get('slag') ?? undefined} /></Suspense>
  if (formular) return <LiveFormular nyckel={formular} />
  if (inbjudan) return <LiveInbjudan nyckel={inbjudan} />
  return <Styrelsen />
}

/* Utan täckning, eller när svaret dröjer, finns det viktigaste ändå: Om något händer, som sparades på enheten senast
   appen var öppen. Hela sidan får inte hänga på att inloggningen hinner fram. */
function useNodlage(vantar: boolean) {
  const borta = useBorta()
  const [lange, setLange] = useState(false)
  useEffect(() => {
    if (!vantar) { setLange(false); return }
    const id = window.setTimeout(() => setLange(true), 5000)
    return () => clearTimeout(id)
  }, [vantar])
  return borta || lange
}
function NodRad({ vantar = false, visa }: { vantar?: boolean; visa: () => void }) {
  const nod = useNodlage(vantar)
  const [kopia] = useState(hamtaKopia)
  if (!nod || !kopia) return null
  return (
    <div className="mx-auto mb-6 max-w-[65rem]" data-test="nod-rad">
      <Lankkort ikon="telefon" titel="Om något händer" text={`Jouren, vem man ringer och var saker sitter i ${kopia.foreningNamn}. Sparat på enheten, så det går att läsa utan täckning.`} onClick={visa} />
    </div>
  )
}

export function Styrelsen() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [lankfel, setLankfel] = useState('')
  const [lankbesked, setLankbesked] = useState('')
  const [utloggad, setUtloggad] = useState(false)
  const [nodsida, setNodsida] = useState(false)
  const droja = useNodlage(session === undefined)
  const kopia = nodsida || (session === undefined && droja) ? hamtaKopia() : null
  const nodKlar = !!kopia
  useEffect(() => { if (nodKlar) startKlar() }, [nodKlar])
  useEffect(() => {
    let borta = false
    lasLankFranMejl().then(async (f) => {
      const { data } = await supabase.auth.getSession()
      // Den som redan är inloggad får beskedet inne i appen, den andra vid inloggningen.
      if (!borta) { if (data.session) setLankbesked(f); else setLankfel(f); setSession(data.session) }
    })
    const { data } = supabase.auth.onAuthStateChange((h, s) => {
      if (borta) return
      // Har inloggningen gått ut av sig själv ska det stå varför man plötsligt ser inloggningen.
      if (h === 'SIGNED_OUT' && !loggarUtSjalv) { setUtloggad(true); slangKopia() }
      if (s) { loggarUtSjalv = false; setUtloggad(false) }
      setSession(s)
    })
    return () => { borta = true; data.subscription.unsubscribe() }
  }, [])
  useEffect(() => {
    if (session !== undefined) startKlar()
    if (session) { slangVantar(); try { localStorage.setItem('valv-har-loggat-in', '1') } catch { /* utan lagring visas starten nästa gång */ } }
  }, [session])
  const visaNod = () => { setNodsida(true); scrollTo(0, 0) }
  if (nodsida && kopia) {
    return <Ram><Suspense fallback={<Skelett rader={3} />}><HandelseSida foreningId={kopia.foreningId} foreningNamn={kopia.foreningNamn} farSkriva={false} kopia={kopia} tillbaka={() => setNodsida(false)} /></Suspense></Ram>
  }
  if (session === undefined) return <Ram ovanfor={<NodRad vantar visa={visaNod} />}><Skelett rader={3} /></Ram>
  if (!session) return <Ram ovanfor={<NodRad visa={visaNod} />}><LoggaInMedKod lankfel={lankfel} utloggad={utloggad} /></Ram>
  sattUtkastagare(session.user.id)
  return <Inloggad userId={session.user.id} visaNod={visaNod} lankbesked={lankbesked} />
}

// Kontakten är borta. Beskedet kommer direkt på alla sidor, så att en tom lista inte läses som att inget väntar.
function NatBesked() {
  const borta = useBorta()
  return (
    <div role="status" className="utskrift-dold ovanfor">
      {borta && (
        <div data-test="nat-borta" className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-card border border-err bg-card p-4">
          <p className="min-w-0 flex-1 basis-64"><span className="font-bold">Styrsam får inget svar.</span> Något på sidan kan saknas eller vara gammalt. Kontrollera att du är uppkopplad.</p>
          <Knapp onClick={() => { if (farLamna()) hamtaIgen() }}>Hämta igen</Knapp>
        </div>
      )}
    </div>
  )
}

function Ram({ children, hoger, meny, sidomeny, brevhuvud, bred, ovanfor }: { children: ReactNode; hoger?: ReactNode; meny?: ReactNode; sidomeny?: ReactNode; brevhuvud?: string; bred?: boolean; ovanfor?: ReactNode }) {
  const dator = useBred()
  const sida = (
    <div className="min-w-0">
      {!(dator && sidomeny) && (
        <div className="utskrift-dold flex items-center justify-between gap-4 border-b border-line bg-card px-5 py-3 md:min-h-[4.5rem] md:px-10 md:py-0">
          <Logo />
          {meny}
          {hoger}
        </div>
      )}
      {/* Brevhuvudet syns bara på papper: vem utskriften kommer från och vilken dag den togs ut. */}
      <div className="bara-utskrift brevhuvud">
        <Logo />
        <span>{brevhuvud ? `${brevhuvud}, ` : ''}{datumMedAr(lokalIdag())}</span>
      </div>
      {/* Ett möte som spelas in, eller skrivs ut, syns på alla sidor. */}
      {meny && <Suspense fallback={null}><InspelningsRad /></Suspense>}
      <main id="innehall" tabIndex={-1} className={`innehall focus:outline-none ${meny ? 'pb-64 md:pb-24' : 'pb-24'}`}>
        <NatBesked />
        {ovanfor && <div className="ovanfor">{ovanfor}</div>}
        {children}
      </main>
    </div>
  )
  return sidomeny
    ? <div className={`app min-h-dvh${bred ? ' app-bred' : ''}`}>{dator && sidomeny}{sida}</div>
    : <div className="min-h-dvh">{sida}</div>
}

// Mässingslinjen vid det valda. En enda linje, som glider dit när man byter.
function Linje({ vid, className }: { vid: string; className: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const linje = ref.current, ram = linje?.parentElement
    if (!linje || !ram) return
    const fast = /\bw-/.test(className)
    const lagg = () => {
      const val = ram.querySelector('[aria-current=page]')?.getBoundingClientRect()
      if (!val?.width) return
      if (!fast) linje.style.width = `${val.width - 24}px`
      linje.style.transform = `translateX(${val.left - ram.getBoundingClientRect().left + (val.width - (fast ? linje.offsetWidth : val.width - 24)) / 2}px)`
      linje.style.opacity = '1'
    }
    lagg()
    const o = new ResizeObserver(lagg)
    o.observe(ram)
    // Första gången ligger den redan på plats. Först därefter glider den.
    const id = requestAnimationFrame(() => linje.classList.add('glider'))
    return () => { o.disconnect(); cancelAnimationFrame(id) }
  }, [vid, className])
  return <span ref={ref} aria-hidden="true" className={`linje absolute left-0 h-0.5 bg-brass opacity-0 ${className}`} />
}

// Samma fyra val på alla skärmar: i sidomenyn på en dator, uppe i listen på en surfplatta och längst ner på telefonen.
function Huvudmeny({ plats }: { plats: 'uppe' | 'nere' }) {
  const { sida, ga } = useApp()
  const aktiv = huvudval(sida)
  if (plats === 'uppe') {
    return (
      <nav aria-label="Huvudmeny" className="relative hidden flex-1 justify-center gap-3 self-stretch md:flex">
        <Linje vid={aktiv} className="bottom-[-1px]" />
        {HUVUDVAL.map((v) => (
          <button key={v.id} onClick={() => ga(v.id)} aria-current={aktiv === v.id ? 'page' : undefined}
            className="relative min-h-[4.5rem] px-4 font-serif text-[1.1875rem] font-semibold tracking-[0.01em] text-muted transition-colors duration-200 hover:text-ink aria-[current=page]:text-ink">{v.namn}</button>
        ))}
      </nav>
    )
  }
  return (
    <nav aria-label="Huvudmeny" className="utskrift-dold safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card md:hidden">
      <Linje vid={aktiv} className="top-0 w-12 rounded-full" />
      <ul className="grid grid-cols-4">
        {HUVUDVAL.map((v) => (
          <li key={v.id}>
            <button onClick={() => ga(v.id)} aria-current={aktiv === v.id ? 'page' : undefined}
              className={`relative flex min-h-20 w-full flex-col items-center justify-center gap-1 ${aktiv === v.id ? 'font-bold' : 'text-muted'}`}>
              <Ikon namn={v.ikon} className="size-7" />
              {/* Orden får inte gå ihop på en liten telefon med stor text. */}
              <span className="text-help" style={{ fontSize: 'min(var(--text-help), 5.4vw)' }}>{v.namn}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/* ---------------------------------------------------------------- medlemmarnas formulär */

export function LiveFormular({ nyckel, oppnaArende, vill = new URLSearchParams(location.search).get('vill') ?? undefined }: { nyckel: string; oppnaArende?: (nyckel: string) => void; vill?: string }) {
  const [info, setInfo] = useState<{ namn: string; samfallighet: boolean; jour: string | null; svarar: boolean } | null | undefined>(undefined)
  const [fel, setFel] = useState('')
  const hamta = useCallback(() => { setFel(''); formularForening(nyckel).then(setInfo, (e) => setFel(felText(e))) }, [nyckel])
  useEffect(() => { hamta() }, [hamta])
  if (fel || info === null) {
    return (
      <Ram>
        <Sidhuvud titel={fel ? 'Formuläret kunde inte öppnas' : 'Formuläret hittades inte'} ingress={fel || 'Länken kan vara felskriven eller gammal. Skanna QR-koden på anslagstavlan igen, eller lägg en lapp i styrelsens brevlåda.'} />
        {fel && <Knapp variant="primar" onClick={hamta}>Försök igen</Knapp>}
      </Ram>
    )
  }
  if (info === undefined) return <Ram><Skelett rader={3} /></Ram>
  return (
    <Lamna nyckel={nyckel} vill={vill} foreningNamn={info.namn} samfallighet={info.samfallighet} svarar={info.svarar}
      oppnaArende={oppnaArende ? (lank) => oppnaArende(new URL(lank).searchParams.get('arende') ?? '') : undefined}
      jour={info.jour ? { visas: info.jour, tel: info.jour.replace(/[^\d+]/g, '') } : null} skicka={async (d) => {
      try {
        const k = d.ansokan ? await skickaAnsokan(nyckel, { ...d, ansokan: d.ansokan }) : await lamnaArende(nyckel, d)
        return { ...k, lank: k.lank ? `${location.origin}${location.pathname}?arende=${k.lank}` : null }
      } catch (e) { throw new Error(felText(e)) }
    }} />
  )
}

/* ---------------------------------------------------------------- inloggning */

// Kod till e-posten tills BankID är kopplat. Personen måste redan finnas i en styrelse för att se något.
function LoggaInMedKod({ lankfel = '', utloggad = false }: { lankfel?: string; utloggad?: boolean }) {
  // Den som kommer hit första gången får först veta vad Styrsam är. Den som har loggat in förut, kommer från
  // hemsidans knapp Logga in eller från en inloggningslänk som inte fungerade går direkt till e-postadressen.
  const [vantar] = useState(() => (lankfel ? null : hamtaVantar()))
  const [steg, setSteg] = useState<'start' | 'epost' | 'kod'>(() => {
    if (vantar) return 'kod'
    if (lankfel || utloggad || /^#logga-in$/.test(location.hash)) return 'epost'
    try { if (localStorage.getItem('valv-har-loggat-in')) return 'epost' } catch { /* utan lagring visas starten */ }
    return 'start'
  })
  const [epost, setEpost] = useState(vantar?.epost ?? '')
  const [kod, setKod] = useState('')
  const [fel, setFel] = useState(lankfel)
  const [skickar, setSkickar] = useState(false)
  const [nyKodOm, setNyKodOm] = useState(() => sekunderKvar(vantar))
  const [nyBegard, setNyBegard] = useState(false)
  // När koden är på väg står markören redan i rutan där den ska skrivas.
  const kodruta = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (nyKodOm <= 0) return
    const t = window.setTimeout(() => setNyKodOm((n) => n - 1), 1000)
    return () => clearTimeout(t)
  }, [nyKodOm])

  // Samma svar oavsett om adressen finns hos en styrelse eller inte, så att ingen kan pröva vilka som använder Styrsam.
  // Bara fel som inte avslöjar något visas: för många försök och ingen uppkoppling.
  const begarKod = async () => {
    setFel(''); setSkickar(true)
    const { error } = await supabase.auth.signInWithOtp({
      email: epost.trim(), options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname },
    })
    setSkickar(false)
    if (error && (error.status === 429 || /rate|too many/i.test(error.message))) {
      setFel('Du har bett om många koder på kort tid. Vänta en stund och försök igen.')
      return false
    }
    // Går mejlet inte iväg ska ingen sitta och vänta på det.
    if (error && (error.status ?? 0) >= 500) {
      setFel('Styrsam kunde inte skicka koden just nu. Vänta en stund och försök igen.')
      return false
    }
    if (error && (error.name === 'AuthRetryableFetchError' || error.status === 0 || !navigator.onLine)) {
      setFel('Det går inte att nå Styrsam just nu. Kontrollera uppkopplingen och försök igen.')
      return false
    }
    setNyKodOm(60)
    sparaVantar(epost.trim())
    return true
  }
  const skickaKod = async (e: React.FormEvent) => {
    e.preventDefault()
    if (await begarKod()) { setSteg('kod'); setNyBegard(false); setTimeout(() => kodruta.current?.focus(), 60) }
  }
  const loggaIn = async (e: React.FormEvent) => {
    e.preventDefault()
    setFel(''); setSkickar(true)
    const { error } = await supabase.auth.verifyOtp({ email: epost.trim(), token: kod.replace(/\s/g, ''), type: 'email' })
    setSkickar(false)
    if (error) setFel(kodfel(error)); else slangVantar()
  }

  if (steg === 'start') return <Valkommen loggaIn={() => setSteg('epost')} />

  return (
    <div className="porten mx-auto">
      <div className="porten-kort overflow-hidden rounded-card border border-line bg-card px-5 pb-7 pt-6 sm:px-8 sm:pb-9 sm:pt-8">
      <Kvallshus className="-mx-5 -mt-6 mb-6 sm:-mx-8 sm:-mt-8" />
      <Sidhuvud titel="Logga in" ingress={steg === 'epost'
        ? 'Skriv din e-postadress. Du får ett mejl med en kod med sex siffror eller en länk.'
        : `Har du använt Styrsam förut med ${epost.trim()} kommer ett mejl inom några minuter. Står det en kod i mejlet skriver du den här. Står det en länk klickar du på den. Båda gäller i en timme.`} />
      {utloggad && steg === 'epost' && !fel && (
        <p role="status" data-test="utloggad" className="mb-6 rounded-card border border-line bg-bg px-4 py-3">Du har blivit utloggad. Logga in igen, så fortsätter du där du var.</p>
      )}
      {steg === 'epost' ? (
        <form onSubmit={skickaKod} className="space-y-5">
          <label className="block">
            <span className="block font-bold">E-postadress</span>
            <input type="email" required autoComplete="email" value={epost} onChange={(e) => setEpost(e.target.value)}
              className="mt-2 min-h-12 w-full rounded-[8px] border-2 border-kontroll bg-card px-4 text-body" />
          </label>
          <Knapp variant="primar" type="submit" full disabled={skickar}>{skickar ? 'Skickar koden' : 'Skicka koden'}</Knapp>
        </form>
      ) : (
        <form onSubmit={loggaIn} className="space-y-5">
          <label className="block">
            <span className="block font-bold">Koden från mejlet</span>
            <input ref={kodruta} inputMode="numeric" autoComplete="one-time-code" required value={kod} onChange={(e) => setKod(e.target.value)}
              className="mt-2 min-h-12 w-full rounded-[8px] border-2 border-kontroll bg-card px-4 text-body tracking-[0.3em] tabular-nums" />
          </label>
          <Knapp variant="primar" type="submit" full disabled={skickar}>{skickar ? 'Loggar in' : 'Logga in'}</Knapp>
          <div className="flex flex-wrap gap-x-6">
            <Knapp variant="lank" disabled={skickar || nyKodOm > 0} onClick={async () => { setKod(''); if (await begarKod()) setNyBegard(true) }}>
              {nyKodOm > 0 ? `Skicka ny kod om ${nyKodOm} sekunder` : 'Skicka ny kod'}
            </Knapp>
            <Knapp variant="lank" onClick={() => { setSteg('epost'); setKod(''); setFel(''); setNyBegard(false); slangVantar() }}>Skriv en annan adress</Knapp>
          </div>
          {nyBegard && !fel && <p role="status">Du har bett om en ny kod. Använd den senaste, den förra fungerar inte längre.</p>}
        </form>
      )}
      {fel && <p role="alert" className="mt-5 flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel}</p>}
      </div>
      <div className="porten-mer mt-8 px-1 text-muted sm:px-8">
        <p>Inget mejl? Titta i skräpposten. Har du ingen inbjudan? Be ordföranden eller en firmatecknare bjuda in dig.</p>
        <Kontakt />
        <p className="mt-5">
          Är du ny här? <a href="./?visning" className={NY_LANK}>Prova utan konto</a>
          {HEMSIDA && <> eller <a href={HEMSIDA} className={NY_LANK}>läs mer om Styrsam</a></>}.
        </p>
        <p><a href="../integritet/" target="_blank" rel="noopener" className={NY_LANK}>Så hanterar Styrsam personuppgifter</a></p>
      </div>
    </div>
  )
}

// Första bilden för den som inte är inloggad: vad Styrsam är, en knapp till inloggningen och vägar vidare.
const STARTPUNKTER = [
  'Ett nytt bankgiro stoppas tills någon i styrelsen har ringt leverantören.',
  'Fakturor attesteras av rätt personer, och revisorn ser allt i efterhand.',
  'Ärenden, beslut och dokument sparas hos föreningen och följer med när styrelsen byts.',
]
function Valkommen({ loggaIn }: { loggaIn: () => void }) {
  return (
    <div className="porten mx-auto" data-test="valkommen">
      <div className="porten-kort overflow-hidden rounded-card border border-line bg-card px-5 pb-7 pt-6 sm:px-8 sm:pb-9 sm:pt-8">
        <Kvallshus className="-mx-5 -mt-6 mb-6 sm:-mx-8 sm:-mt-8" />
        {/* Knappen står före punkterna, så att den syns på en telefon utan att man rullar. */}
        <Sidhuvud titel="Välkommen till Styrsam" ingress="Fakturor, möten, ärenden från medlemmarna och dokument i en app, med stor text och en sak i taget." />
        <Knapp variant="primar" full onClick={loggaIn}>Logga in</Knapp>
        <p className="mt-3 text-center text-help text-muted">Med en kod till din e-post. Inget lösenord att komma ihåg.</p>
        <ul className="mt-7 space-y-3 border-t border-line pt-6">
          {STARTPUNKTER.map((t) => (
            <li key={t} className="flex items-start gap-3"><Ikon namn="klar" className="mt-1 size-5 shrink-0 text-ok" />{t}</li>
          ))}
        </ul>
      </div>
      <div className="porten-mer mt-8 px-1 text-muted sm:px-8">
        <p>
          Är du ny här? <a href="./?visning" className={NY_LANK}>Prova utan konto</a>
          {HEMSIDA && <> eller <a href={HEMSIDA} className={NY_LANK}>läs mer om Styrsam</a></>}.
        </p>
        <p><a href="../integritet/" target="_blank" rel="noopener" className={NY_LANK}>Så hanterar Styrsam personuppgifter</a></p>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- inloggad */

function Inloggad({ userId, visaNod, lankbesked }: { userId: string; visaNod?: () => void; lankbesked?: string }) {
  const { sida, ga, meddela, meddelaFel, tystna } = useApp()
  // eslint-disable-next-line react-hooks/exhaustive-deps -- beskedet gäller länken som öppnade sidan och sägs en gång
  useEffect(() => { if (lankbesked) meddela(lankbesked) }, [lankbesked])
  useEffect(() => flikFranRubrik(sida), [sida])
  useEffect(() => () => { document.title = 'Styrsam' }, [])
  const [mig, setMig] = useState<Mig | null | undefined>(undefined)
  // När allt är hämtat sparas appen på enheten, så att den går att öppna utan täckning.
  useEffect(() => { if (mig) hamtaResten(() => { const bild = rumFor('handelse')?.bild; if (mig.forening) void sparaAppen(bild ? [bild] : []) }) }, [mig])
  // Den som driver Styrsam ser sidan Styrsams drift. Databasen släpper bara fram administratörer.
  const [admin, setAdmin] = useState(false)
  useEffect(() => { let borta = false; arStyrsamAdmin().then((a) => { if (!borta) setAdmin(a) }); return () => { borta = true } }, [userId])
  useEffect(() => { sattFelsida(sida) }, [sida])
  const [fel, setFel] = useState('')
  const [forsok, setForsok] = useState(0)
  const [ab, setAb] = useState<Abonnemang | null>(null)
  const [farHantera, setFarHantera] = useState(false)
  const [suppleanterAttesterar, setSuppleanterAttesterar] = useState(false)
  const [abVersion, setAbVersion] = useState(0)
  const [abOkant, setAbOkant] = useState(false)
  useEffect(() => {
    setFel('')
    hamtaMig(userId).then(setMig, (e) => setFel(felText(e)))
  }, [userId, forsok])
  useEffect(startaOmhamtning, [])
  useEffect(startaFormularvakt, [])
  useEffect(() => startaVersionskoll(vantarPaAttSparas), [])
  // Uppdraget kan ändras medan appen ligger öppen: någon väljs in, byter uppdrag eller slutar. Då läses det om med allt annat.
  const [ark] = useVersion()
  const lastArk = useRef(ark)
  useEffect(() => {
    if (lastArk.current === ark) return
    lastArk.current = ark
    let borta = false
    hamtaMig(userId).then((m) => { if (!borta) setMig((f) => JSON.stringify(f) === JSON.stringify(m) ? f : m) }, () => {})
    return () => { borta = true }
  }, [ark, userId])
  const foreningId = mig?.forening?.id
  // Abonnemanget avgör om Styrsam är i läsläge. Besöket räknas en gång per dag, bara för pilotens skull.
  useEffect(() => {
    if (!foreningId) return
    let borta = false
    hamtaAbonnemang(foreningId)
      .then((a) => { if (!borta) setAb(a) })
      // Utan abonnemanget visas sidorna som vanligt, och databasen skyddar ändå.
      .catch(() => { if (!borta) setAbOkant(true) })
    farBjudaIn(foreningId).then((far) => { if (!borta) setFarHantera(far) }, () => {})
    hamtaAttestregler(foreningId).then((r) => { if (!borta) setSuppleanterAttesterar(r.suppleanter) }, () => {})
    return () => { borta = true }
  }, [foreningId, abVersion, ark])
  useEffect(() => { if (foreningId) registreraBesok(foreningId) }, [foreningId])
  // Uppgifterna som behövs när något händer sparas på enheten varje gång appen öppnas.
  const foreningNamn = mig?.forening?.namn
  useEffect(() => {
    if (arVisning || mig === undefined) return
    if (!foreningId || !foreningNamn) { slangKopia(); return }
    oppnaKopia()
    let borta = false
    const id = window.setTimeout(() => {
      Promise.all([hamtaHandelseuppgifter(foreningId), hamtaForeningsuppgifter(foreningId)])
        .then(([lista, u]) => { if (!borta) sparaKopia({ foreningId, foreningNamn, jour: u.jourTelefon, lista }) }, () => {})
    }, 3000)
    return () => { borta = true; clearTimeout(id) }
  }, [mig, foreningId, foreningNamn])
  // Den som har uppdrag i flera föreningar byter här. Allt som hör till den förra föreningen töms, så att
  // inget från den visas eller går att trycka på medan den nya läses in.
  const bytForening = (id: string) => {
    const ny = mig?.foreningar.find((f) => f.id === id)
    if (!mig || !ny || ny.id === mig.forening?.id) return
    sparaValdForening(ny.id)
    setAb(null); setAbOkant(false); setFarHantera(false); setSuppleanterAttesterar(false)
    setMig({ ...mig, forening: { id: ny.id, namn: ny.namn, samfallighet: ny.samfallighet }, roll: ny.roll, roller: ny.roller })
    ga('idag')
    meddela(`Nu visas ${ny.namn}.`)
  }
  const gaUt = async () => {
    if (!farLamna()) return
    tystna()   // ett gammalt besked ska inte ligga kvar för nästa person
    await sparaVantande()
    await loggaUtHar()
    ga('idag')
  }
  const gaUtOverallt = async () => {
    if (!farLamna()) return
    tystna()
    await sparaVantande()
    if (await loggaUtHar(true)) ga('idag')
    else meddelaFel('Styrsam får inget svar, så ingen enhet är utloggad. Försök igen när du är uppkopplad.')
  }
  const loggaUt = (
    <button onClick={gaUt} className="inline-flex min-h-12 items-center rounded-knapp px-3 font-bold underline decoration-1 underline-offset-4">Logga ut</button>
  )
  // På telefonen ligger Logga ut under Meny, så att ingen råkar trycka på den. Överst står föreningens namn i stället.
  const loggaUtBred = (
    <button onClick={gaUt} className="hidden min-h-12 items-center rounded-knapp px-3 font-bold underline decoration-1 underline-offset-4 md:inline-flex">Logga ut</button>
  )

  if (fel) {
    return (
      <Ram hoger={loggaUt} ovanfor={visaNod && <NodRad vantar visa={visaNod} />}>
        <Kort ton="varning">
          <p className="font-bold">{fel}</p>
          <div className="mt-4"><Knapp onClick={() => setForsok((n) => n + 1)}>Försök igen</Knapp></div>
        </Kort>
      </Ram>
    )
  }
  if (mig === undefined) return <Ram hoger={loggaUt} ovanfor={visaNod && <NodRad vantar visa={visaNod} />}><Skelett rader={3} /></Ram>
  if (!mig || !mig.forening) {
    return (
      <Ram hoger={loggaUt}>
        {admin && sida === 'drift' ? <DriftSida /> : (
          <>
            <UtanUppdrag />
            {admin && <div className="mt-6"><Lankkort ikon="verktyg" titel="Styrsams drift" text="Det som saknas, nya registreringar, fel i appen och synpunkter." onClick={() => ga('drift')} /></div>}
          </>
        )}
      </Ram>
    )
  }
  const forening = mig.forening
  const las = ab ? arLasLage(ab.lage) : false
  // Medan abonnemanget läses in visas inga knappar som skriver, så att inget hinner tryckas innan läsläget är känt.
  const farSkriva = (!!ab || abOkant) && !las && !!mig.roll && STYRELSEROLLER.includes(mig.roll)
  // I läsläge fungerar attest och svar till medlemmar 30 dagar till, så att inget fastnar. Databasen kontrollerar samma sak.
  const respit = iRespit(ab)
  const farSvara = farSkriva || (respit && !!mig.roll && STYRELSEROLLER.includes(mig.roll))
  // Suppleanter attesterar bara om styrelsen har beslutat det. Det kontrollerar databasen också.
  const farAttestera = farSvara && (mig.roll !== 'suppleant' || suppleanterAttesterar)
  const ordinarie = !!mig.roll && ['ordforande', 'sekreterare', 'kassor', 'ledamot'].includes(mig.roll)
  const bestallRatt: BestallRatt = farHantera ? 'fri' : ordinarie ? 'beslut' : 'nej'
  return (
    <Ram brevhuvud={forening.namn} meny={<Huvudmeny plats="uppe" />} bred={!SIDOR.includes(sida) || sida === 'idag'}
      sidomeny={<Sidomeny sida={sida} aktiv={huvudval(sida)} val={HUVUDVAL} mig={mig} admin={admin} loggaUt={gaUt} />}
      ovanfor={<>{ab && <LasRuta ab={ab} bestallRatt={bestallRatt} />}{admin && sida === 'idag' && <Suspense fallback={null}><DriftPaIdag /></Suspense>}</>}
      hoger={<span className="flex min-w-0 items-center gap-2">
      {mig.foreningar.length > 1
        ? <button data-test="byt-forening" onClick={() => { ga('meny'); setTimeout(() => document.getElementById('dina-foreningar')?.scrollIntoView({ block: 'start' }), 60) }}
            className="inline-flex min-h-12 min-w-0 items-center gap-1.5 rounded-knapp px-2 text-help font-bold underline decoration-1 underline-offset-4">
            <span className="min-w-0 truncate">{forening.namn}</span><span className="sr-only">. Byt förening</span><Ikon namn="pil" className="size-4 shrink-0" />
          </button>
        : <span className="min-w-0 truncate text-help text-muted md:hidden lg:inline">{forening.namn}</span>}
      {loggaUtBred}</span>}>
      <OmradeCtx.Provider key={forening.id} value={omradeFor(sida)}>
      <RumCtx.Provider value={rumFor(sida)}>
      <Suspense fallback={<Skelett rader={4} />}>
      {sida === 'ekonomi' ? <Attest mig={mig} foreningId={forening.id} farSkriva={farSkriva} farAttestera={farAttestera} farBetala={farSvara} />
        : sida === 'arenden' ? <Arenden mig={mig} foreningId={forening.id} foreningNamn={forening.namn} farSvara={farSvara} farSkriva={farSkriva} />
        : sida === 'meny' ? <Meny namn={mig.namn} mejl={!!mig.roll && STYRELSEROLLER.includes(mig.roll)} roll={mig.roll} roller={mig.roller} foreningar={mig.foreningar} nu={forening.id} byt={bytForening} admin={admin} samfallighet={forening.samfallighet} />
        : sida === 'drift' && admin ? <DriftSida />
        : sida === 'installningar' ? <Installningssida loggaUt={gaUt} loggaUtOverallt={gaUtOverallt} mig={mig} bytte={() => setForsok((n) => n + 1)} mejl={!!mig.roll && STYRELSEROLLER.includes(mig.roll)} />
        : sida === 'leverantorer' ? <LeverantorSida mig={mig} foreningId={forening.id} farSkriva={farSkriva} farGodkanna={farSkriva && farAttestera} />
        : sida === 'aret' ? <AretSida mig={mig} foreningId={forening.id} farSkriva={farSkriva} />
        : sida === 'dokument' ? <DokumentSida mig={mig} foreningId={forening.id} farSkriva={farSkriva} />
        : sida === 'beslut' ? <BeslutSida mig={mig} foreningId={forening.id} farSkriva={farSkriva} />
        : sida === 'styrelsen' ? <StyrelseSida mig={mig} foreningId={forening.id} foreningNamn={forening.namn} />
        : sida === 'foreningen' ? <Foreningen foreningId={forening.id} foreningNamn={forening.namn} farSkriva={farSkriva} mig={mig} />
        : sida === 'abonnemang' ? <AbonnemangSida ab={ab} bestallRatt={bestallRatt} foreningNamn={forening.namn} uppdatera={() => setAbVersion((v) => v + 1)} />
        : sida === 'stamma' ? <StammaSida foreningId={forening.id} foreningNamn={forening.namn} samfallighet={!!forening.samfallighet} farSkriva={farSkriva} />
        : sida === 'behorigheter' ? <BehorighetSida mig={mig} foreningId={forening.id} farSkriva={farSkriva} />
        : sida === 'jav' ? <JavSida mig={mig} foreningId={forening.id} farSkriva={farSkriva} />
        : sida === 'protokoll' ? <ProtokollSida mig={mig} foreningId={forening.id} farSkriva={farSkriva} />
        : sida === 'rutin' ? <RutinSida mig={mig} foreningId={forening.id} foreningNamn={forening.namn} farSkriva={farSkriva} />
        : sida === 'moten' ? <MotenSida mig={mig} foreningId={forening.id} foreningNamn={forening.namn} farSkriva={farSkriva} />
        : sida === 'underhall' ? <UnderhallSida foreningId={forening.id} foreningNamn={forening.namn} farSkriva={farSkriva} />
        : sida === 'kommande' ? <KommandeSida mig={mig} foreningId={forening.id} foreningNamn={forening.namn} farSkriva={farSkriva} />
        : sida === 'lan' ? <LanSida foreningId={forening.id} foreningNamn={forening.namn} farSkriva={farSkriva} ordinarie={ordinarie} />
        : sida === 'budget' ? <BudgetSida foreningId={forening.id} foreningNamn={forening.namn} farSkriva={farSkriva} ordinarie={ordinarie} />
        : sida === 'offerter' ? <OfferterSida mig={mig} foreningId={forening.id} foreningNamn={forening.namn} farSkriva={farSkriva} ordinarie={ordinarie} />
        : sida === 'platser' ? <PlatserSida mig={mig} foreningId={forening.id} foreningNamn={forening.namn} farSkriva={farSkriva} />
        : sida === 'ansokningar' ? <AnsokningarSida mig={mig} foreningId={forening.id} foreningNamn={forening.namn} farSkriva={farSkriva} ordinarie={ordinarie} />
        : sida === 'handelse' ? <HandelseSida foreningId={forening.id} foreningNamn={forening.namn} farSkriva={farSkriva} />
        : sida === 'sok' ? <SokSida foreningId={forening.id} />
        : sida === 'avstamning' ? <AvstamningSida foreningId={forening.id} foreningNamn={forening.namn} farSkriva={farSkriva} />
        : sida === 'forslag' ? <ForslagSida mig={mig} foreningId={forening.id} foreningNamn={forening.namn} farSkriva={farSkriva} />
        : sida === 'besiktningar' ? <BesiktningarSida foreningId={forening.id} foreningNamn={forening.namn} farSkriva={farSkriva} />
        : sida === 'styrelsear' ? <StyrelsearSida foreningId={forening.id} foreningNamn={forening.namn} farSkriva={farSkriva} />
        : sida === 'forvaltning' ? <ForvaltningSida foreningId={forening.id} foreningNamn={forening.namn} />
        : sida === 'revisorsfragor' ? <RevisorSida mig={mig} foreningId={forening.id} foreningNamn={forening.namn} las={las || (!ab && !abOkant)} />
        : sida === 'ny' ? <NySida mig={mig} foreningId={forening.id} foreningNamn={forening.namn} />
        : sida === 'tycktill' ? <TyckTillSida foreningId={forening.id} />
        : sida === 'nyheter' ? <FranStyrelsen mig={mig} foreningId={forening.id} foreningNamn={forening.namn} farSkriva={farSkriva} />
        : sida === 'underlag' ? <Underlag foreningId={forening.id} foreningNamn={forening.namn} />
        : sida === 'kontroll' ? <Kontrollrapport foreningId={forening.id} foreningNamn={forening.namn} mittNamn={mig.namn} />
        : sida === 'overlamning' ? <Overlamning foreningId={forening.id} foreningNamn={forening.namn} ab={ab} />
        : <Idag mig={mig} foreningId={forening.id} foreningNamn={forening.namn} ab={ab} las={las} farSkriva={farSkriva} farAttestera={farAttestera} farBetala={farSvara} bytForening={bytForening} />}
      </Suspense>
      </RumCtx.Provider>
      </OmradeCtx.Provider>
      <Huvudmeny plats="nere" />
    </Ram>
  )
}

// Den som är inloggad men inte har något uppdrag i dag: uppdraget är slut, har inte börjat, eller så har ingen bjudit in personen än.
function UtanUppdrag() {
  const [u, setU] = useState<UppdragUtanfor | null | undefined>(undefined)
  useEffect(() => { let borta = false; hamtaUppdragUtanfor().catch(() => null).then((x) => { if (!borta) setU(x) }); return () => { borta = true } }, [])
  if (u === undefined) return <Skelett rader={2} />
  const som = u ? `${gemen(rollnamn(u.roll))} i ${u.forening}` : ''
  if (u && u.fran > lokalIdag()) return (
    <>
      <Sidhuvud titel="Snart är det dags" ingress={`Ditt uppdrag som ${som} börjar den ${datumMedAr(u.fran)}.`} />
      <Kort><p>Då öppnas föreningen här. Stämmer inte dagen, säg till ordföranden.</p></Kort>
    </>
  )
  if (u) return (
    <>
      <Sidhuvud titel="Ditt uppdrag är avslutat" ingress={`Uppdraget som ${som} tog slut den ${datumMedAr(u.till ?? u.fran)}.`} />
      <Kort>
        <p>Har du blivit omvald? Be ordföranden eller en firmatecknare bjuda in dig igen, så öppnas föreningen här.</p>
        <p className="mt-3 text-muted">Det du har gjort finns kvar hos föreningen med ditt namn. Ditt konto tas bort tolv månader efter uppdraget.</p>
      </Kort>
    </>
  )
  return (
    <>
      <Sidhuvud titel="Du är inloggad" ingress="Ditt konto är inte kopplat till någon förening." />
      <Kort><p>Be ordföranden eller en firmatecknare bjuda in dig till styrelsen i Styrsam. När du har tackat ja syns föreningen här.</p></Kort>
    </>
  )
}

// Det som behöver någon i styrelsen, i den ordning det brådskar. Bara en knapp är primär.
function Idag({ mig, foreningId, foreningNamn, ab, las, farSkriva, farAttestera, farBetala, bytForening }: { mig: Mig; foreningId: string; foreningNamn: string; ab: Abonnemang | null; las: boolean; farSkriva: boolean; farAttestera: boolean; farBetala: boolean; bytForening: (id: string) => void }) {
  const { ga } = useApp()
  const [allt, setAllt] = useState(false)
  // Steg kvar i Kom igång. Så länge något är kvar säger Idag inte att allt är i ordning.
  const [komKvar, setKomKvar] = useState<number | null>(null)
  const [data, setData] = useState<{ f: LiveFaktura[]; a: LiveArende[]; b: LiveBeslut[]; av: LiveAvtal[]; d: Dok[]; sjalv: boolean | null; lev: Leverantor[]; ar: Arsuppgift[]; rap: Rapport[]
    beh: Behorighet[]; upp: Uppdrag[]; jav: { jav: Jav[]; deklarationer: Javsdeklaration[] } | null; rut: RutinLasning[] | null; regler: { grans: number; suppleanter: boolean } | null; inb: Inbjudan[] | null; mo: Mote[]
    fs: Forslag[]; bes: Besiktning[]; bank: { avstamningar: Avstamning[]; rader: Bankrad[] } | null; infor: InforMotet | null; sty: Ledamot[]; rf: Revisorsfraga[]
    ofo: { moteId: string }[]; mtb: string[]; lan: Lan[]; st: Stamma[]; of: Arbete[]; ans: Ansokan[]; pl: Platser | null; bu: { start: number; ar: { ar: number; antagen: boolean }[] } | null } | null>(null)
  const [fel, setFel] = useState('')
  const [version] = useVersion()
  useEffect(() => {
    let borta = false
    Promise.all([hamtaFakturor(foreningId), hamtaArenden(foreningId), hamtaBeslut(foreningId).catch(() => []), hamtaAvtal(foreningId).catch(() => []),
      hamtaDokument(foreningId).catch(() => []), hamtaVemBetalar(foreningId).catch(() => null), hamtaLeverantorer(foreningId).catch(() => []), hamtaAret(foreningId).catch(() => []),
      hamtaRapporter(foreningId).catch(() => [] as Rapport[]), hamtaBehorigheter(foreningId).catch(() => [] as Behorighet[]), hamtaUppdrag(foreningId).catch(() => [] as Uppdrag[]),
      hamtaJav(foreningId).catch(() => null), hamtaRutinLasningar(foreningId).catch(() => null), hamtaAttestregler(foreningId).catch(() => null),
      // Bara den som får bjuda in ser inbjudningarna. Andra får ingen påminnelse.
      farBjudaIn(foreningId).then((far) => far ? hamtaInbjudningar(foreningId) : null).catch(() => null), hamtaMoten(foreningId).catch(() => [] as Mote[]),
      hamtaForslag(foreningId).catch(() => [] as Forslag[]), hamtaBesiktningar(foreningId).catch(() => [] as Besiktning[]), hamtaAvstamning(foreningId).catch(() => null),
      hamtaInforMotet(foreningId).catch(() => null), hamtaStyrelsen(foreningId).catch(() => [] as Ledamot[]), hamtaRevisorsfragor(foreningId).catch(() => [] as Revisorsfraga[]),
      // Inspelade möten: förslag som väntar på att användas, och utskrifter som kan tas bort. Bara styrelsen får några svar.
      hamtaOanvandaForslag(foreningId).catch(() => [] as { moteId: string }[]), hamtaMotesdokumentAttTaBort(foreningId).catch(() => [] as string[]),
      hamtaLan(foreningId).catch(() => [] as Lan[]), hamtaStammor(foreningId).catch(() => [] as Stamma[]), hamtaArbeten(foreningId).catch(() => [] as Arbete[]), hamtaBudgetlage(foreningId).catch(() => null), hamtaAnsokningar(foreningId).catch(() => [] as Ansokan[]), hamtaPlatser(foreningId).catch(() => null)])
      .then(([f, a, b, av, d, sjalv, lev, ar, rap, beh, upp, jav, rut, regler, inb, mo, fs, bes, bank, infor, sty, rf, ofo, mtb, lan, st, of, bu, ans, pl]) => { if (!borta) { setFel(''); setData({ f, a, b, av, d, sjalv, lev, ar, rap, beh, upp, jav, rut, regler, inb, mo, fs, bes, bank, infor, sty, rf, ofo, mtb, lan, st, of, bu, ans, pl }) } },
        // Det som redan visas står kvar om omläsningen inte gick.
        (e) => { if (!borta) setData((d) => { if (!d) setFel(felText(e)); return d }) })
    return () => { borta = true }
  }, [foreningId, version])

  const uppgifter: Uppgift[] = []
  if (data) {
    const sparrade = data.f.filter((f) => f.status === 'sparrad')
    const mittJav = new Set((data.jav?.jav ?? []).filter((j) => !j.upphort && j.personId === mig.personId).map((j) => j.leverantorId))
    const attVanta = data.f.filter((f) => f.status === 'att_attestera' && !f.attesterare.includes(mig.personId) && f.inlagdAv !== mig.personId && !mittJav.has(f.leverantorId))
    // Ett ärende som prövas som ansökan står en gång, som ansökan, och inte också bland ärendena.
    const provas = new Map(data.ans.filter((x) => x.arendeId && (vantarPaBeslut(x) || utanBesked(x))).map((x) => [x.arendeId!, x]))
    const obesvarade = data.a.filter((a) => a.vantar && !provas.has(a.id))
    const besvarade = data.a.filter((a) => !a.vantar && !provas.has(a.id))
    // Ansökningar som styrelsen kan göra något åt: nya, och de där medlemmen har svarat på frågorna.
    const ansokningar = data.ans.filter((x) => x.status === 'ny' || (x.status === 'kompletteras' && data.a.some((a) => a.id === x.arendeId && a.vantar)))
    const beslut = data.b.filter((b) => (b.ansvarigId === mig.personId || !b.ansvarigId) && b.uppfoljning && dagarTill(b.uppfoljning) <= 14)
    const avtal = data.av.filter((a) => { const n = avtalsdag(a); return !!n && dagarTill(n) <= 90 && dagarTill(n) >= -30 }).sort((x, y) => avtalsdag(x)!.localeCompare(avtalsdag(y)!))
    if (sparrade.length > 0) uppgifter.push({
      id: 'sparrad', varning: true, sida: 'ekonomi', faktura: sparrade[0].id, knapp: sparrade.length === 1 ? 'Se varför den är spärrad' : 'Se varför de är spärrade',
      titel: sparrade.length === 1 ? `Fakturan från ${sparrade[0].leverantor} är spärrad`
        : sparrade.length <= 3 ? `Fakturorna från ${uppraknat(sparrade.map((f) => f.leverantor))} är spärrade`
        : `${sparrade.length} fakturor är spärrade`,
      text: sparrText(sparrade),
    })
    // En misstanke om bedrägeri bekräftas av en annan ordinarie ledamot. Då varnas andra föreningar för bankgirot.
    const attBekrafta = farSkriva && arOrdinarie(mig.roll) ? data.rap.filter((r) => !r.bekraftad && r.rapporteradAv !== mig.personId) : []
    if (attBekrafta.length > 0) uppgifter.push({
      id: 'bedrageri', varning: true, sida: 'leverantorer', knapp: 'Se misstanken',
      titel: `Bekräfta misstanken om fakturan från ${attBekrafta[0].leverantor}`,
      text: 'En annan i styrelsen har avvisat fakturan som misstänkt bedrägeri. Håller du med, bekräfta det. Då stoppas bankgirot i alla föreningar i Styrsam.',
    })
    // Den som har lämnat styrelsen ska inte längre kunna betala, ha kortet eller nycklarna. En annan ledamot bekräftar.
    const idagD = lokalIdag()
    const kvar = farSkriva && arOrdinarie(mig.roll)
      ? data.beh.filter((b) => !b.borttagen && b.personId !== mig.personId && !harUppdragIdag(data.upp, b.personId, idagD)) : []
    if (kvar.length > 0) {
      const vem = data.upp.find((u) => u.personId === kvar[0].personId)?.namn ?? 'En tidigare ledamot'
      const fler = new Set(kvar.map((b) => b.personId)).size > 1
      uppgifter.push({
        id: 'behorigheter', varning: true, sida: 'behorigheter', knapp: 'Se behörigheterna',
        titel: fler ? 'Tidigare ledamöter har kvar behörigheter' : `${vem} har kvar ${kvar.length === 1 ? 'en behörighet' : `${kvar.length} behörigheter`}`,
        text: `${fler ? 'De' : vem.split(' ')[0]} har inte längre något uppdrag i föreningen. Ta bort ${kvar.length === 1 ? 'den' : 'dem'} i banken eller hos förvaltaren och bekräfta här.`,
      })
    }
    // Utbetalningar som inte stämmer med de attesterade fakturorna och som ingen har förklarat.
    const avviker = farSkriva ? (data.bank?.rader ?? []).filter((r) => arAvvikelse(r) && !r.forklarad) : []
    if (avviker.length > 0) uppgifter.push({
      id: 'avstamning', varning: true, sida: 'avstamning', knapp: avviker.length === 1 ? 'Se utbetalningen' : 'Se utbetalningarna',
      titel: avviker.length === 1 ? 'En utbetalning stämmer inte med de attesterade fakturorna' : `${avviker.length} utbetalningar stämmer inte med de attesterade fakturorna`,
      text: `Den senaste är ${kr(avviker[0].belopp)} den ${dag(avviker[0].datum)}. Gå igenom ${avviker.length === 1 ? 'den' : 'dem'} och skriv vad ${avviker.length === 1 ? 'den' : 'de'} gäller. Kontakta banken om något är fel.`,
    })
    // En fråga mellan möten väntar på svar från varje ordinarie ledamot.
    const attSvara = farSkriva && arOrdinarie(mig.roll) ? data.fs.filter((x) => x.status === 'oppet' && !x.svar.some((v) => v.personId === mig.personId)) : []
    if (attSvara.length > 0) {
      const forst = [...attSvara].sort((a, b) => a.svaraSenast.localeCompare(b.svaraSenast))[0].svaraSenast
      const d = dagarTill(forst)
      uppgifter.push({
        id: 'forslag', egen: true, sida: 'forslag', knapp: attSvara.length === 1 ? 'Läs frågan och svara' : 'Läs frågorna och svara', varning: d < 0,
        titel: attSvara.length === 1 ? `Svara på frågan: ${attSvara[0].text}` : `${attSvara.length} frågor mellan möten väntar på ditt svar`,
        text: `${d < 0 ? 'Svaret skulle ha lämnats' : 'Svara senast'} ${dag(forst)}. Det blir ett beslut först när alla ordinarie ledamöter har svarat och ingen har sagt nej. Säger någon nej tas frågan på nästa möte.`,
      })
    }
    // Styrelsemötet: i dag, en kallelse som inte har gått ut, eller ett protokoll som inte är skrivet.
    const planerade = data.mo.filter((m) => m.planerat)
    const klartProtokoll = (m: Mote) => m.protokollStatus === 'for_justering' || m.protokollStatus === 'justerat'
    const moteIdag = planerade.find((m) => dagarTill(m.datum) === 0 && !klartProtokoll(m))
    const utanKallelse = farSkriva ? planerade.find((m) => dagarTill(m.datum) > 0 && dagarTill(m.datum) <= 10 && (!m.kallelseSkickad || m.andratEfterKallelse)) : undefined
    const utanProtokoll = farSkriva ? planerade.filter((m) => dagarTill(m.datum) < 0 && dagarTill(m.datum) >= -30 && !klartProtokoll(m)).pop() : undefined
    // Ett möte i dag kan inte vänta. Det står direkt efter varningarna om fakturor, före det övriga.
    if (moteIdag) uppgifter.splice(uppgifter.filter((u) => u.id === 'sparrad' || u.id === 'bedrageri').length, 0, {
      id: 'mote-idag', sida: 'moten', knapp: 'Gå till mötet',
      titel: `Styrelsemöte i dag klockan ${moteIdag.tid.replace(':', '.')}`, anslut: moteIdag.plats,
      text: `${moteIdag.plats ? `${platsText(moteIdag.plats)}. ` : ''}Dagordningen och underlaget finns under Styrelsemöten${farSkriva ? '. Där spelar du in mötet och börjar på protokollet' : ''}.`,
    })
    if (utanKallelse) uppgifter.push({
      id: 'mote-kallelse', sida: 'moten', knapp: 'Gå till mötet',
      titel: utanKallelse.andratEfterKallelse ? `Mötet ${dag(utanKallelse.datum)} har ändrats sedan kallelsen skickades` : `Skicka kallelsen till styrelsemötet ${dag(utanKallelse.datum)}`,
      text: `Mötet är ${dagarTill(utanKallelse.datum) === 1 ? 'i morgon' : `om ${dagarText(dagarTill(utanKallelse.datum))}`}. ${utanKallelse.andratEfterKallelse ? 'Skicka den ändrade kallelsen' : 'Dagordningen är klar att skicka'} från din egen e-post.`,
    })
    // Svar på kallelsen: den som inte har svarat påminns, och ordföranden och sekreteraren ser om för få kommer.
    const kallat = data.infor ? planerade.find((m) => !!m.kallelseSkickad && new Date(`${m.datum}T${m.tid}`).getTime() > Date.now() && !klartProtokoll(m)) : undefined
    if (kallat && data.infor) {
      const svaren = data.infor.svar.filter((x) => x.moteId === kallat.id)
      const n = dagarTill(kallat.datum)
      const nar = n === 0 ? 'i dag' : n === 1 ? 'i morgon' : `om ${dagarText(n)}`
      if (farSkriva && !svaren.some((x) => x.personId === mig.personId)) uppgifter.push({
        id: 'mote-svar', egen: true, sida: 'moten', knapp: 'Svara',
        titel: `Svara om du kommer på styrelsemötet ${dag(kallat.datum)}`,
        text: `Mötet är ${nar}${kallat.plats ? `, ${platsText(kallat.plats)}` : ''}. Hela styrelsen ser svaret, så att ni vet i god tid om mötet blir beslutsfört.`,
      })
      const lage = svarslage(data.sty, svaren)
      if (farSkriva && harRoll(mig, 'ordforande', 'sekreterare') && n <= 3 && lage.ordinarie > 0 && !lage.beslutsfort) uppgifter.push({
        id: 'mote-beslutsfort', sida: 'moten', knapp: 'Gå till mötet',
        titel: lage.allaSvarat ? `Styrelsemötet ${dag(kallat.datum)} blir inte beslutsfört` : `För få har svarat att de kommer på mötet ${dag(kallat.datum)}`,
        text: `${beslutsforText(lage)}${lage.allaSvarat ? ' Flytta mötet eller kalla in en suppleant.' : ` Har inte svarat: ${uppraknat(lage.inteSvarat.map((l) => l.namn))}.`}`,
      })
    }
    // Ett inspelat möte: förslaget till protokoll är klart. Det ersätter påminnelsen om protokollet för samma möte.
    const medForslag = farSkriva ? data.mo.filter((m) => data.ofo.some((x) => x.moteId === m.id) && !klartProtokoll(m)) : []
    for (const m of medForslag.slice(-1)) uppgifter.push({
      id: 'forslag-klart', sida: 'protokoll', mote: m.id, knapp: 'Öppna protokollet',
      titel: `Förslaget till protokoll från mötet ${dag(m.datum)} är klart`,
      text: 'Styrsam har skrivit ner vad som sades och gjort ett förslag till protokoll efter dagordningen. Förslaget är skrivet av AI. Granska det innan du för in det i protokollet, eller skriv protokollet själv.',
    })
    if (utanProtokoll && !medForslag.some((m) => m.id === utanProtokoll.id)) uppgifter.push({
      id: 'mote-protokoll', sida: 'moten', knapp: 'Gå till mötet',
      titel: `Protokollet från mötet ${dag(utanProtokoll.datum)} är inte klart`,
      text: utanProtokoll.protokollId ? 'Det finns ett utkast. När protokollet är klart läggs besluten in under Beslut att följa upp, med ansvarig och datum.' : 'Dagordningen blir punkterna i protokollet, så att du bara fyller i vad som sades och beslutades.',
    })
    if (attVanta.length > 0) uppgifter.push({
      id: 'attest', egen: farAttestera, sida: 'ekonomi', knapp: farAttestera ? 'Granska och attestera' : 'Se fakturorna',
      titel: !farAttestera ? (attVanta.length === 1 ? 'En faktura väntar på attest' : `${attVanta.length} fakturor väntar på attest`)
        : attVanta.length === 1 ? 'En faktura väntar på din attest' : `${attVanta.length} fakturor väntar på din attest`,
      text: `Den första förfaller ${dag(attVanta[0].forfaller)}. ${data.sjalv === false ? 'Förvaltaren betalar en faktura först när den är attesterad.' : 'En faktura ska inte betalas förrän den är attesterad.'}`,
    })
    // Betalar styrelsen själv får kassören och ordföranden veta vad som är attesterat och ska betalas.
    const attBetala = data.sjalv === true && farBetala && harRoll(mig, 'kassor', 'ordforande')
      ? data.f.filter((f) => f.status === 'attesterad' && !f.betald && !f.blockerad) : []
    if (attBetala.length > 0) {
      const sen = dagarTill(attBetala[0].forfaller) < 0
      uppgifter.push({
        id: 'betala', egen: harRoll(mig, 'kassor'), sida: 'ekonomi', flik: 'betala', knapp: 'Se vad som ska betalas', varning: sen,
        titel: attBetala.length === 1 ? `Fakturan från ${attBetala[0].leverantor} ska betalas` : `${attBetala.length} attesterade fakturor ska betalas`,
        text: `${sen ? `Den första förföll ${dag(attBetala[0].forfaller)}` : `Den första förfaller ${dag(attBetala[0].forfaller)}`}. Betala i banken och markera fakturan som betald här.`,
      })
    }
    if (obesvarade.length > 0) uppgifter.push({
      id: 'arenden', egen: obesvarade.some((a) => a.ansvarigId === mig.personId), sida: 'arenden', knapp: 'Gå till ärenden',
      titel: obesvarade.length === 1 ? 'En medlem väntar på svar' : `${obesvarade.length} medlemmar väntar på svar`,
      text: `${vantat(obesvarade[0].skapad)}: ${obesvarade[0].rubrik.charAt(0).toLowerCase() + obesvarade[0].rubrik.slice(1)}.`,
    })
    else if (besvarade.length > 0) uppgifter.push({
      id: 'arenden', egen: besvarade.some((a) => a.ansvarigId === mig.personId), sida: 'arenden', knapp: 'Gå till ärenden',
      titel: besvarade.length === 1 ? 'Ett besvarat ärende är inte avslutat' : `${besvarade.length} besvarade ärenden är inte avslutade`,
      text: 'Markera ärendet som klart när det är löst.',
    })
    if (farSkriva) {
      const utan = data.ans.filter(utanBesked), sena = ansokningar.filter((x) => x.svarSenast && dagarTill(x.svarSenast) <= 7)
      if (utan.length > 0) uppgifter.push({
        id: 'besked', sida: 'ansokningar', ansokan: utan.length === 1 ? utan[0].id : undefined, knapp: utan.length === 1 ? 'Lämna beskedet' : 'Gå till ansökningarna',
        titel: utan.length === 1 ? `${utan[0].sokande} har inte fått besked` : `${utan.length} som har ansökt har inte fått besked`,
        text: `Styrelsens beslut är inskrivet${utan.length === 1 ? ` ${dag(utan[0].beslutDatum!)}` : ''}, och texten är klar att läsa igenom och skicka.`,
      })
      if (ansokningar.length > 0) uppgifter.push({
        id: 'ansokan', sida: 'ansokningar', ansokan: ansokningar.length === 1 ? ansokningar[0].id : undefined, knapp: ansokningar.length === 1 ? 'Öppna ansökan' : 'Gå till ansökningarna', varning: sena.some((x) => dagarTill(x.svarSenast!) < 0),
        titel: ansokningar.length === 1 ? `${SLAG[ansokningar[0].slag].namn}, ${lgh(ansokningar[0].lagenhet)}: ansökan väntar på er` : `${ansokningar.length} ansökningar väntar på styrelsen`,
        text: sena.length > 0 ? `Svar ska ges ${dagarTill(sena[0].svarSenast!) < 0 ? `och skulle ha getts ${dag(sena[0].svarSenast!)}` : `senast ${dag(sena[0].svarSenast!)}`}.`
          : ansokningar.length === 1 ? `${ansokningar[0].sokande} ansökte ${dag(ansokningar[0].skapad)}. Styrsam visar vad som brukar behöva kollas innan ni beslutar.` : `Den äldsta kom in ${dag(ansokningar.map((x) => x.skapad).sort()[0])}.`,
      })
      // En uthyrning som snart tar slut eller redan har gjort det, och ett bygge som skulle vara klart.
      const slut = data.ans.filter((x) => pagarNu(x) && x.till && dagarTill(x.till) <= (x.slag === 'andrahand' ? 21 : -1)).sort((x, y) => x.till!.localeCompare(y.till!))
      if (slut.length > 0) uppgifter.push({
        id: 'ansokan-slut', sida: 'ansokningar', ansokan: slut.length === 1 ? slut[0].id : undefined, knapp: slut.length === 1 ? 'Följ upp' : 'Gå till ansökningarna',
        titel: slut.length > 1 ? `${slut.length} tillstånd att följa upp` : slut[0].slag === 'andrahand' ? `Uthyrningen av ${lgh(slut[0].lagenhet)} ${dagarTill(slut[0].till!) < 0 ? 'har tagit slut' : 'tar slut'}` : `Ombyggnaden i ${lgh(slut[0].lagenhet)} skulle vara klar`,
        text: slut.length > 1 ? 'Tiden har gått ut, eller gör det snart. Kolla om medlemmen har flyttat hem och om intygen är lämnade.'
          : slut[0].slag === 'andrahand' ? `Tillståndet ${dagarTill(slut[0].till!) < 0 ? 'gällde' : 'gäller'} till och med ${dag(slut[0].till!)}. ${dagarTill(slut[0].till!) < 0 ? 'Kolla att medlemmen har flyttat hem.' : 'Vill medlemmen hyra ut längre behövs en ny ansökan.'}`
          : `Den skulle vara klar ${dag(slut[0].till!)}. Be om intygen och spara dem här.`,
      })
    }
    // Platser: någon har tackat ja, svarstiden har gått ut, eller en plats är ledig fast någon står i kö.
    const platser = farSkriva && data.pl ? vantarPaStyrelsen(data.pl, lokalIdag()) : []
    if (platser.length > 0) {
      const { typ, plats, ko } = platser[0], namn = platsnamn(plats)
      uppgifter.push({
        id: 'platser', sida: 'platser', plats: platser.length === 1 ? plats.id : undefined, knapp: platser.length > 1 ? 'Gå till platserna' : typ === 'ja' ? 'Lämna över platsen' : typ === 'sent' ? 'Följ upp' : 'Erbjud platsen',
        titel: platser.length > 1 ? `${platser.length} platser väntar på styrelsen` : typ === 'ja' ? `${ko.namn} har tackat ja till ${gemen(namn)}` : typ === 'sent' ? `${ko.namn} har inte svarat om ${gemen(namn)}` : `${namn} är ledig`,
        text: platser.length > 1 ? `${typ === 'ja' ? `${ko.namn} har tackat ja till ${gemen(namn)}` : typ === 'sent' ? `${ko.namn} har inte svarat om ${gemen(namn)}` : `${namn} är ledig, och ${ko.namn} står på tur`}.`
          : typ === 'ja' ? 'Skriv avtalet, lämna nycklarna och för in platsen.' : typ === 'sent' ? `Svaret skulle ha kommit ${dag(ko.svaraSenast!)}. Ge längre tid eller erbjud nästa i kön.` : `${ko.namn} står först i kön till ${PLATSSLAG[plats.slag].flera}.`,
      })
    }
    // Momsen på p-platser: avtalen behöver gås igenom innan dagen kommer. Bara hos dem som sköter ekonomin.
    const moms = farSkriva && data.pl && !mig.forening?.samfallighet && harRoll(mig, 'ordforande', 'kassor') && lokalIdag() < MOMSDAG && dagarTill(MOMSDAG) <= 120 ? momslage(data.pl, lokalIdag()) : null
    if (moms && moms.okollade.length > 0) uppgifter.push({
      id: 'platsmoms', sida: 'platser', knapp: 'Gå igenom avtalen',
      titel: `Moms på p-platser från ${dag(MOMSDAG)}`,
      text: `Momsen går bara att lägga på avgiften om det står i avtalet. ${moms.okollade.length === 1 ? 'Ett avtal är inte kollat' : `${moms.okollade.length} avtal är inte kollade`}.`,
    })
    // Ett bankgiro som en ledamot har lagt in gäller först när en annan har godkänt det.
    const attGodkanna = farSkriva && farAttestera ? data.lev.filter((l) => l.foreslagetBankgiro && l.foreslagetAv !== mig.personId) : []
    if (attGodkanna.length > 0) uppgifter.push({
      id: 'leverantor', egen: true, sida: 'leverantorer', knapp: 'Gå till leverantörerna',
      titel: attGodkanna.length === 1 ? `Bankgirot till ${attGodkanna[0].namn} väntar på ditt godkännande` : `${attGodkanna.length} leverantörer väntar på ditt godkännande`,
      text: 'En annan ledamot har lagt in bankgirot. Jämför det med avtalet eller en faktura som redan är betald, och godkänn det om det stämmer.',
    })
    for (const b of beslut.slice(0, 2)) uppgifter.push({
      id: 'beslut-' + b.id, egen: b.ansvarigId === mig.personId, sida: 'beslut', knapp: 'Gå till besluten', varning: dagarTill(b.uppfoljning!) < 0,
      titel: `Följ upp: ${b.text}`, text: uppfoljText(b),
    })
    for (const a of avtal.slice(0, 2)) uppgifter.push({
      id: 'avtal-' + a.id, sida: 'dokument', knapp: 'Gå till avtalen', varning: dagarTill(avtalsdag(a)!) <= 30,
      titel: `Avtalet med ${a.motpart}`, text: `${uppsagningText(a)} ${a.forlangs ? 'Bestäm om ni vill säga upp det eller låta det löpa vidare.' : 'Behöver ni ett nytt avtal är det dags att begära in offerter.'}`,
    })
    // Årets uppgifter syns en månad innan, för den som är ansvarig eller om ingen är det.
    const aret = data.ar.filter((u) => (u.ansvarigId === mig.personId || !u.ansvarigId) && dagarTill(u.datum) <= 30)
    for (const u of aret.slice(0, 2)) uppgifter.push({
      id: 'aret-' + u.id, egen: u.ansvarigId === mig.personId, sida: 'aret', knapp: 'Gå till årets uppgifter', varning: dagarTill(u.datum) < 0,
      titel: u.text, text: dagarTill(u.datum) < 0 ? `Skulle ha varit klart ${dag(u.datum)}. Markera det som klart när det är gjort.` : dagarTill(u.datum) === 0 ? 'Ska vara klart i dag.' : `Ska vara klart ${dag(u.datum)}.`,
    })
    // Husets besiktningar: den som är försenad eller ska göras inom två månader, och anmärkningar som står kvar.
    const besikta = senasteBesiktningar(data.bes).filter((x) => x.nasta && dagarTill(x.nasta) <= 60).sort((x, y) => x.nasta!.localeCompare(y.nasta!))
    if (besikta.length > 0) {
      const forst = besikta[0]; const sen = dagarTill(forst.nasta!) < 0
      uppgifter.push({
        id: 'besiktning', sida: 'besiktningar', knapp: 'Gå till besiktningarna', varning: sen,
        titel: sen ? `${forst.namn} skulle ha besiktats senast ${dag(forst.nasta!)}` : `${forst.namn} ska besiktas senast ${dag(forst.nasta!)}`,
        text: `${besikta.length > 1 ? `${besikta.length - 1 === 1 ? 'En besiktning till' : `${besikta.length - 1} besiktningar till`} ska göras inom två månader. ` : ''}Boka besiktningen och lägg in den här när den är gjord.`,
      })
    }
    const anm = farSkriva ? data.bes.flatMap((x) => x.anmarkningar.filter((y) => !y.atgardad).map((y) => ({ y, x }))).filter(({ x }) => dagarTill(x.utford) <= -30) : []
    if (anm.length > 0) uppgifter.push({
      id: 'anmarkningar', sida: 'besiktningar', knapp: 'Gå till besiktningarna', varning: anm.some(({ x }) => x.resultat === 'underkand'),
      titel: anm.length === 1 ? `${anm[0].x.namn}: en anmärkning från besiktningen är inte åtgärdad` : `${anm.length} anmärkningar från besiktningarna är inte åtgärdade`,
      text: `${anm[0].y.text.replace(/\.$/, '')}. Märk ${anm.length === 1 ? 'den' : 'dem'} som åtgärdade när det är gjort.`,
    })
    // Den som har börjat stämma av mot banken påminns när det har gått mer än sex veckor sedan den senaste perioden.
    const senastAvstamd = (data.bank?.avstamningar ?? []).map((x) => x.till).sort().pop()
    if (farSkriva && harRoll(mig, 'kassor', 'ordforande') && senastAvstamd && dagarTill(senastAvstamd) < -45 && avviker.length === 0) uppgifter.push({
      id: 'avstamning-dags', sida: 'avstamning', knapp: 'Stäm av mot banken',
      titel: 'Dags att stämma av mot banken',
      text: `Den senaste avstämningen gick till och med ${dag(senastAvstamd)}. Hämta kontoutdraget för tiden efter det, så jämför Styrsam utbetalningarna med de attesterade fakturorna.`,
    })
    // En jävsdeklaration om året för den som sitter i styrelsen.
    const arNu = Number(idagD.slice(0, 4))
    if (farSkriva && data.jav && !data.jav.deklarationer.some((d) => d.personId === mig.personId && d.ar === arNu)) uppgifter.push({
      id: 'jav', egen: true, sida: 'jav', knapp: 'Lämna jävsdeklarationen',
      titel: `Lämna din jävsdeklaration för ${arNu}`,
      text: 'Svara på om du har en koppling till någon av föreningens leverantörer. Det tar en minut och skyddar dig som ledamot.',
    })
    // Rutinen läses om när attestreglerna ändras.
    if (farSkriva && data.rut && data.regler && !data.rut.some((r) => r.personId === mig.personId && r.version === rutinVersion(data.regler!))) uppgifter.push({
      id: 'rutin', egen: true, sida: 'rutin', knapp: 'Läs rutinen',
      titel: data.rut.some((r) => r.personId === mig.personId) ? 'Rutinen mot bedrägerier har ändrats' : 'Läs föreningens rutin mot bedrägerier',
      text: 'Den beskriver hur er styrelse hanterar fakturor, bankgiron och mejl om betalningar. Revisorn ser vilka som har läst den.',
    })
    // Att radera ett dokument för gott kräver två. Den andra får veta det här.
    const vantarJa = farSkriva && arOrdinarie(mig.roll) ? data.d.filter((d) => d.borttagen && d.raderingBegardAv && d.raderingBegardAv !== mig.personId
      && d.raderingBegard && Date.now() - new Date(d.raderingBegard).getTime() < 30 * 24 * 3600 * 1000) : []
    if (vantarJa.length > 0) uppgifter.push({
      id: 'radera', sida: 'dokument', knapp: 'Gå till papperskorgen',
      titel: vantarJa.length === 1 ? `Ska ”${vantarJa[0].titel}” raderas för gott?` : `${vantarJa.length} dokument väntar på ditt ja eller nej`,
      text: vantarJa.length === 1 ? 'En annan ordinarie ledamot har bett om att radera dokumentet ur papperskorgen. Det raderas bara om två ordinarie ledamöter säger ja. Lägg tillbaka det om det ska sparas.' : 'En annan ordinarie ledamot har bett om att radera dokumenten ur papperskorgen. De raderas bara om två ordinarie ledamöter säger ja. Lägg tillbaka det som ska sparas.',
    })
    const utanSvar = farSkriva ? (data.inb ?? []).filter((i) => inbjudanGammal(i)) : []
    if (utanSvar.length > 0) uppgifter.push({
      id: 'inbjudan', sida: 'styrelsen', knapp: 'Gå till styrelsen',
      titel: utanSvar.length === 1 ? `${utanSvar[0].epost ?? 'En inbjuden'} har inte tackat ja` : `${utanSvar.length} inbjudna har inte tackat ja`,
      text: utanSvar.every((i) => inbjudanUte(i))
        ? `${utanSvar.length === 1 ? 'Länken har' : 'Länkarna har'} gått ut efter 14 dagar. Skapa en ny med Ny länk, eller ta bort inbjudan om den inte behövs.`
        : 'Inbjudan skapades för mer än tre dagar sedan. Fråga om mejlet kom fram, eller skapa en ny länk med Ny länk och skicka den.',
    })
    if (farSkriva && data.mtb.length > 0) uppgifter.push({
      id: 'motesdokument', sida: 'dokument', knapp: 'Gå till dokumenten',
      titel: data.mtb.length === 1 ? 'Ett dokument från ett inspelat möte kan tas bort' : `${data.mtb.length} dokument från inspelade möten kan tas bort`,
      text: 'Protokollet är justerat, så utskriften och förslaget behövs inte längre. De återger ordagrant det som sades. Styrsam föreslår att ni lägger dem i papperskorgen, men tar aldrig bort något själv.',
    })
    // Räntan på ett lån som ska bindas om: tre månader innan, så att styrelsen hinner fråga banken och bestämma.
    const lan = farSkriva ? data.lan.filter((l) => l.bundenTill && dagarTill(l.bundenTill) <= 90) : []
    if (lan.length > 0) uppgifter.push({
      id: 'lan', sida: 'lan', knapp: 'Se lånen',
      titel: lan.length === 1 ? `Räntan på ${lan[0].namn} är bunden till ${dag(lan[0].bundenTill!)}` : `Räntan på ${lan.length} lån ska snart bindas om`,
      text: lan.some((l) => dagarTill(l.bundenTill!) < 0) ? 'Dagen har passerat. Skriv in den ränta och den dag som gäller nu.' : 'Bestäm i styrelsen vad som ska gälla sedan, och fråga banken i god tid.',
    })
    // En offert som snart går ut, innan styrelsen har valt.
    const garUt = farSkriva ? data.of.filter((x) => !x.valdId).flatMap((x) => x.offerter.filter((o) => o.giltigTill && dagarTill(o.giltigTill) >= 0 && dagarTill(o.giltigTill) <= 14).map((o) => ({ x, o }))).sort((p, q) => p.o.giltigTill!.localeCompare(q.o.giltigTill!)) : []
    if (garUt.length > 0) uppgifter.push({
      id: 'offert', sida: 'offerter', knapp: 'Jämför offerterna',
      titel: garUt.length === 1 ? `Offerten från ${garUt[0].o.firma} gäller till ${dag(garUt[0].o.giltigTill!)}` : `${garUt.length} offerter går snart ut`,
      text: `${garUt[0].x.rubrik}. Välj, eller be firman att förlänga offerten.`,
    })
    // Budgeten för nästa år, från två månader innan året börjar. Bara för den som redan arbetar med budget i Styrsam.
    if (farSkriva && harRoll(mig, 'ordforande', 'kassor') && data.bu && data.bu.ar.length > 0) {
      const nasta = budgetar(idagD, data.bu.start) + 1, finns = data.bu.ar.find((x) => x.ar === nasta)
      if (!finns?.antagen && dagarTill(period(nasta, data.bu.start).fran) <= 60) uppgifter.push({
        id: 'budget', sida: 'budget', knapp: finns ? 'Öppna budgeten' : 'Börja på budgeten',
        titel: finns ? `Budgeten för ${arsnamn(nasta, data.bu.start)} är inte antagen` : `Dags att göra budgeten för ${arsnamn(nasta, data.bu.start)}`,
        text: finns ? `Året börjar ${dag(period(nasta, data.bu.start).fran)}. Ta upp budgeten på nästa möte.` : `Året börjar ${dag(period(nasta, data.bu.start).fran)}. Styrsam fyller i det som redan är känt, och visar om årsavgiften räcker.`,
      })
    }
    const gallra = farSkriva ? data.d.filter(kanGallras) : []
    if (gallra.length > 0) uppgifter.push({
      id: 'gallra', sida: 'dokument', knapp: 'Gå till dokumenten',
      titel: gallra.length === 1 ? 'En gammal ansökan kan gallras' : `${gallra.length} gamla ansökningar kan gallras`,
      text: gallra.length === 1 ? 'Den är äldre än två år och innehåller personuppgifter. Styrsam föreslår att den läggs i papperskorgen om ni inte behöver den.' : 'De är äldre än två år och innehåller personuppgifter. Styrsam föreslår att de läggs i papperskorgen om ni inte behöver dem.',
    })
    // Revisorns frågor: en ordinarie ledamot svarar, och revisorn får veta när svaret har kommit.
    // Frågan står efter fakturorna och medlemmarna, och svaret står överst hos revisorn, efter varningarna.
    const efterVarningar = () => { let i = 0; while (i < uppgifter.length && (uppgifter[i].varning || uppgifter[i].id === 'mote-idag')) i++; return i }
    const efterDetDagliga = () => Math.max(efterVarningar(), ...['attest', 'betala', 'arenden', 'besked', 'ansokan', 'platser'].map((id) => uppgifter.findIndex((u) => u.id === id) + 1))
    const obesvaradeFragor = data.rf.filter((q) => !q.svar)
    if (farSkriva && arOrdinarie(mig.roll) && obesvaradeFragor.length > 0) uppgifter.splice(efterDetDagliga(), 0, {
      id: 'revisor', sida: 'revisorsfragor', knapp: obesvaradeFragor.length === 1 ? 'Läs frågan och svara' : 'Läs frågorna och svara',
      titel: obesvaradeFragor.length === 1 ? 'Revisorn har ställt en fråga till styrelsen' : `Revisorn har ställt ${obesvaradeFragor.length} frågor till styrelsen`,
      text: `${obesvaradeFragor.length === 1 ? 'Frågan' : 'Den äldsta'} ställdes ${dag(obesvaradeFragor[0].stalld)}. En ordinarie ledamot svarar, och svaret sparas vid frågan.`,
    })
    const nyaSvar = mig.roll === 'revisor' ? data.rf.filter((q) => q.stalldAv === mig.personId && q.svarad && Date.now() - new Date(q.svarad).getTime() < 14 * 24 * 3600 * 1000) : []
    if (nyaSvar.length > 0) uppgifter.splice(efterVarningar(), 0, {
      id: 'revisor-svar', egen: true, sida: 'revisorsfragor', knapp: nyaSvar.length === 1 ? 'Läs svaret' : 'Läs svaren',
      titel: nyaSvar.length === 1 ? 'Styrelsen har svarat på din fråga' : `Styrelsen har svarat på ${nyaSvar.length} av dina frågor`,
      text: `Det senaste svaret kom ${dag(nyaSvar.map((q) => q.svarad!).sort().pop()!)}.`,
    })
    // Den som har fått sitt uppdrag den senaste månaden får en genomgång, tills sidan har öppnats en gång.
    const nyligen = data.sty.some((l) => l.personId === mig.personId && dagarTill(l.mandatFran) >= -30)
    if (nyligen && !nySedd(mig.personId)) uppgifter.splice(efterVarningar(), 0, {
      id: 'ny', egen: true, sida: 'ny', knapp: 'Börja här',
      titel: 'Ny i styrelsen eller i Styrsam? Börja här',
      text: 'En kort genomgång av din roll, de andra i styrelsen, det du gör först och hur en faktura går till betalning.',
    })
  }

  // En helt ny förening ställer först in Styrsam. Det som väntar på den enskilda ledamoten kommer efter.
  const nystart = !!data && farSkriva && !las && komKvar !== 0 && data.f.length === 0 && data.sty.length > 0
    && data.sty.filter((l) => !['revisor', 'forvaltare', 'valberedning'].includes(l.roll)).length < 3

  // Nästa möte står som en lugn rad under listan, om det inte redan är en uppgift i dag.
  const nastaMote = data?.mo.find((m) => m.planerat && dagarTill(m.datum) > 0 && m.protokollStatus !== 'for_justering' && m.protokollStatus !== 'justerat')

  const resten = uppgifter.slice(FORST), egna = uppgifter.filter((u) => u.egen).length
  const oppna = (u: Uppgift) => {
    if (u.flik) oppnaFlik = u.flik; oppnaFaktura = u.faktura ?? null
    if (u.ansokan) visaAnsokan(u.ansokan)
    if (u.plats) visaPlats(u.plats)
    // Protokollet för mötet öppnas direkt. Finns det inget utkast än börjar Styrsam på ett.
    if (u.mote) protokollForMote(u.mote).then((id) => { try { sessionStorage.setItem(OPPNA_PROTOKOLL, id) } catch { /* utan lagring visas listan */ } ga(u.sida) }, () => ga(u.sida))
    else ga(u.sida)
  }

  return (
    <div>
      {/* Kvällsbandet: Styrsams hus i skymningen. Ett släckt fönster är något som väntar, och när inget väntar lyser
          alla. Siffran står också i text, så att ingen behöver tolka bilden. */}
      <header className="idagsband kvallsband text-pa-natt">
        <Kvallshus slackta={data ? Math.min(HUSETS_FONSTER, nystart ? komKvar ?? 0 : uppgifter.length) : 0} className="kvallshus-ton" />
        <div className="bandinne idagstext">
          <p className="text-help">{veckodag(lokalIdag()).replace(/^./, (c) => c.toUpperCase())}</p>
          <h1 className="mt-1 text-[2.25rem] font-light leading-[1.05] md:text-[3.25rem]">{`Hej ${mig.namn.split(' ')[0]}`}</h1>
          <p className="mt-3 max-w-[10em] font-serif text-h3 font-normal min-[480px]:max-w-none md:text-h2" data-test="idag-antal">{data && nystart ? (komKvar ? (komKvar === 1 ? 'Ett steg kvar till start' : `${komKvar} steg kvar till start`) : '\u00a0') : data ? (uppgifter.length === 0 ? 'Inget väntar' : `${uppgifter.length} ${uppgifter.length === 1 ? 'sak väntar' : 'saker väntar'}${uppgifter.length > FORST && egna > 0 && egna < uppgifter.length ? `, ${egna}\u00a0på\u00a0dig` : ''}`) : '\u00a0'}</p>
          {/* Meningen står bara när den säger något mer än siffran: i läsläge och innan Styrsam är inställt. */}
          {(las || (data && (nystart || uppgifter.length === 0) && farSkriva && !!komKvar)) && (
            <p className="mt-2 max-w-[24ch] min-[480px]:max-w-[46ch]">{las && iRespit(ab) ? `Styrsam är i läsläge, men du kan fortfarande attestera och svara medlemmar till och med ${dag(ab?.respitTill ?? '')}.`
              : las ? `Styrsam är i läsläge, så du kan läsa men inte attestera eller svara.` : `Börja med att ställa in Styrsam för ${foreningNamn}.`}</p>
          )}
        </div>
      </header>
      <div className="idagsytor">
      <div className="min-w-0">
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {!data && !fel && <Skelett rader={2} />}
      {data && (nystart || uppgifter.length === 0) && farSkriva && <KomIgangKort foreningId={foreningId} onKvar={setKomKvar} forst />}
      {data && uppgifter.length === 0 && (komKvar === 0 || !farSkriva) && (
        <div className="flex items-center gap-5 py-6">
          <Sigill className="size-20 shrink-0" />
          <div>
            <h2 className="text-h3">Allt är i ordning</h2>
            <p className="mt-1 text-muted">Inga fakturor att attestera, inga medlemmar som väntar på svar och inget annat som brådskar.</p>
            <p className="mt-1"><Knapp variant="lank" onClick={() => ga('styrelsear')}>Se vad ni har gjort i år</Knapp></p>
          </div>
        </div>
      )}
      {nystart && uppgifter.length > 0 && <h2 className="mb-4 mt-10 text-h3">Väntar också på dig</h2>}
      {uppgifter.length > 0 && (
        <ol className="space-y-4">
          {uppgifter.slice(0, FORST).map((u, i) => (
            <li key={u.id}>
              <Kort ton={u.varning ? 'varning' : undefined}>
                <div className="flex gap-4">
                  <span aria-hidden="true" className={`font-serif text-h3 font-semibold tabular-nums ${u.varning ? 'text-err' : 'text-muted'}`}>{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{u.varning && <span className="sr-only">Varning: </span>}{u.titel}</p>
                    <p className="mt-1 text-muted">{u.text}</p>
                    <div className="mt-4"><Knapp variant={i === 0 && !nystart && (!las || iRespit(ab)) ? 'primar' : undefined} onClick={() => oppna(u)}>{u.knapp}</Knapp></div>
                    <Motesknapp plats={u.anslut} />
                  </div>
                </div>
              </Kort>
            </li>
          ))}
        </ol>
      )}
      {/* Resten är en lugn lista. Det som bara den här personen kan göra står för sig, så att det andra kan delas upp. */}
      {allt && [{ id: 'dig', rubrik: 'Väntar på dig', rader: resten.filter((u) => u.egen) }, { id: 'alla', rubrik: mig.roll === 'revisor' ? 'Väntar på styrelsen' : 'Kan göras av någon i styrelsen', rader: resten.filter((u) => !u.egen) }].filter((g) => g.rader.length > 0).map((g) => (
        <section key={g.id} aria-labelledby={`idag-${g.id}`} className="mt-10" data-test={`idag-${g.id}`}>
          <h2 id={`idag-${g.id}`} className="text-h3">{g.rubrik}</h2>
          <ol className="ark mt-3">
            {g.rader.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-x-6">
                <div className="min-w-0 flex-1 basis-80">
                  <p className="font-bold">{u.varning && <><Ikon namn="varning" className="mr-2 inline size-5 align-[-.2em] text-err" /><span className="sr-only">Varning: </span></>}{u.titel}</p>
                  <p className="mt-0.5 text-muted">{u.text}</p>
                </div>
                <span className="max-sm:-mb-2"><Knapp variant="lank" onClick={() => oppna(u)}>{u.knapp}</Knapp></span>
              </li>
            ))}
          </ol>
        </section>
      ))}
      {!allt && uppgifter.length > FORST && (
        <div className="mt-4"><Knapp variant="lank" onClick={() => setAllt(true)}>{uppgifter.length - FORST === 1 ? 'En sak till kan vänta. Visa den' : `${uppgifter.length - FORST} saker till kan vänta. Visa dem`}</Knapp></div>
      )}
      <AndraForeningar mig={mig} foreningId={foreningId} byt={bytForening} />
      {data && farSkriva && !nystart && uppgifter.length > 0 && <KomIgangKort foreningId={foreningId} />}
      {ab && <div className="mt-4"><ProvKort ab={ab} /></div>}
      </div>
      {data && (
        <aside aria-label="Framöver" className="idagssida">
          {nastaMote && (
            <section aria-labelledby="idag-mote" className="ark-ruta" data-test="idag-mote">
              <h2 id="idag-mote" className="text-h4">Nästa styrelsemöte</h2>
              <p className="mt-1">{moteRubrik(nastaMote)}{nastaMote.plats ? `, ${platsText(nastaMote.plats)}` : ''}.</p>
              <Motesknapp plats={nastaMote.plats} rad />
              <button className="min-h-12 font-bold underline decoration-brass decoration-2 underline-offset-4" onClick={() => ga('moten')}>Se dagordningen</button>
            </section>
          )}
          <Framover mig={mig} kallor={{ f: data.f, b: data.b, av: data.av, ar: data.ar, mo: [], st: data.st, bes: data.bes, fs: data.fs, lan: data.lan, of: data.of, ans: data.ans, pl: data.pl, sjalv: data.sjalv }} />
          <section aria-labelledby="idag-handelse" className="ark-ruta">
            <h2 id="idag-handelse" className="text-h4">Om något händer</h2>
            <p className="mt-1 text-muted">Vattenläcka, brand eller hisstopp: vem man ringer och vad man gör först.</p>
            <button className="min-h-12 font-bold underline decoration-brass decoration-2 underline-offset-4" onClick={() => ga('handelse')}>Se vad som gäller</button>
          </section>
        </aside>
      )}
      </div>
    </div>
  )
}

// Den som har uppdrag i flera föreningar ser på Idag vad som väntar i de andra, så att inget blir liggande
// bara för att en annan förening visas. Räkningen gäller fakturor som inte är attesterade och ärenden utan svar.
function vantarText(v: VantarDar | undefined): string {
  if (!v) return ''
  const f = v.fakturor === 0 ? '' : v.fakturor === 1 ? 'en faktura som inte är attesterad' : `${v.fakturor} fakturor som inte är attesterade`
  const a = v.arenden === 0 ? '' : v.arenden === 1 ? 'ett ärende utan svar' : `${v.arenden} ärenden utan svar`
  if (!f && !a) return ' Där finns inga fakturor att attestera och inga ärenden utan svar.'
  return ` Där finns ${[f, a].filter(Boolean).join(' och ')}.`
}
function AndraForeningar({ mig, foreningId, byt }: { mig: Mig; foreningId: string; byt: (id: string) => void }) {
  const andra = mig.foreningar.filter((f) => f.id !== foreningId)
  const nyckel = andra.map((f) => f.id).join(',')
  const [vantar, setVantar] = useState<Record<string, VantarDar>>({})
  useEffect(() => {
    let borta = false
    // Går det inte att räkna står bara föreningens namn och knappen, utan siffror.
    for (const id of nyckel ? nyckel.split(',') : []) hamtaVantarI(id).then((v) => { if (!borta) setVantar((x) => ({ ...x, [id]: v })) }, () => {})
    return () => { borta = true }
  }, [nyckel])
  if (!andra.length) return null
  return (
    <ul className="mt-6 max-w-prose space-y-3" data-test="andra-foreningar">
      {andra.map((f) => (
        <li key={f.id}>
          Du har också uppdrag i {f.namn}.{vantarText(vantar[f.id])}{' '}
          <button className="py-3 font-bold underline decoration-brass decoration-2 underline-offset-4" onClick={() => byt(f.id)}>Byt till {f.namn}</button>
        </li>
      ))}
    </ul>
  )
}

// Ett långt meddelande från en medlem visas kort först, så att listan går att överblicka.
function Meddelande({ text }: { text: string }) {
  const [hel, setHel] = useState(false)
  const lang = text.length > 240
  return (
    <>
      <p className="mt-3 max-w-prose whitespace-pre-line">{lang && !hel ? `${text.slice(0, 200).replace(/\s+\S*$/, '')} …` : text}</p>
      {lang && <Knapp variant="lank" onClick={() => setHel(!hel)}>{hel ? 'Visa mindre' : 'Läs hela meddelandet'}</Knapp>}
    </>
  )
}

/* ---------------------------------------------------------------- attest */

type Vantande = { typ: 'attest' | 'bankgiro' | 'betald'; timer: number }
// Fakturorna har två flikar. Idag kan be om att den andra ska vara öppen när man kommer dit.
type Flik = 'attestera' | 'betala'
let oppnaFlik: Flik | null = null
// Fakturan som Idag pekade på. Sidan Fakturor rullar dit när listan har laddats.
let oppnaFaktura: string | null = null
// Idag visar de tre första uppgifterna. Resten finns bakom en länk, så att sidan börjar lugnt.
const FORST = 3

function Attest({ mig, foreningId, farSkriva, farAttestera, farBetala }: { mig: Mig; foreningId: string; farSkriva: boolean; farAttestera: boolean; farBetala: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  // Revisorn frågar styrelsen om en faktura. Sidan Revisorns frågor öppnas med fakturan vald.
  const fragaOm = (id: string) => { try { sessionStorage.setItem(FRAGA_OM, 'faktura:' + id) } catch { /* formuläret öppnas ändå */ } ga('revisorsfragor') }
  const [ny, setNy] = useState(false)
  // En avvisad faktura som läggs in igen med rättade uppgifter.
  const [rattas, setRattas] = useState<LiveFaktura | null>(null)
  // Fakturan som håller på att avvisas, och skälet.
  const [avvisas, setAvvisas] = useState<{ id: string; orsak: string; fel: string; sparar: boolean } | null>(null)
  const [flik, setFlik] = useState<Flik>(() => oppnaFlik ?? 'attestera')
  useEffect(() => { oppnaFlik = null }, [])
  const [sokt, setSokt] = useState('')
  const [fakturor, setFakturor] = useState<LiveFaktura[] | null>(null)
  const [grans, setGrans] = useState(25000)
  // Vem som betalar fakturorna: styrelsen själv, förvaltaren, eller inte besvarat.
  const [sjalv, setSjalv] = useState<boolean | null>(null)
  const [namn, setNamn] = useState<Record<string, string>>({})
  const [fel, setFel] = useState('')
  const [vantar, setVantar] = useState<Record<string, Vantande['typ']>>({})
  const timers = useRef(new Map<string, Vantande>())
  // Samtalet om ett nytt bankgiro: vilket nummer som ringdes och vem som svarade.
  const [samtal, setSamtal] = useState<{ id: string; nummer: string; person: string; fel: string } | null>(null)
  const samtalet = useRef(new Map<string, { nummer: string; person: string }>())
  // Det som en faktura kan gälla: avtal, beslut och styrelsen.
  const listor = useGrundListor(foreningId)
  // Fakturan som någon tror är falsk, medan formuläret är öppet, och den som just avvisades som misstänkt bedrägeri.
  const [falsk, setFalsk] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [misstankt, setMisstankt] = useState<LiveFaktura | null>(null)
  const [svararGrund, setSvararGrund] = useState<string | null>(null)
  // Numret från avtalet för varje leverantör, och leverantörer som jag har anmält jäv mot.
  const [telefoner, setTelefoner] = useState<Record<string, string>>({})
  const [mittJav, setMittJav] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (!fakturor) return
    const id = oppnaFaktura ?? taHitta('ekonomi'), f = fakturor.find((x) => x.id === id)
    oppnaFaktura = null
    if (!f) return
    if (f.status === 'attesterad') setFlik('betala')
    setSokt(f.id)
  }, [fakturor])
  // Fakturan man valde på Idag eller i Sök visas när rätt flik har öppnats.
  useEffect(() => {
    if (!sokt) return
    requestAnimationFrame(() => {
      const el = document.getElementById('faktura-' + sokt)
      if (!el) return
      el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      el.focus({ preventScroll: true })
    })
  }, [sokt])
  // Läses om efter varje sparad attest, så att det som visas alltid är det som står i databasen.
  const [version, setVersion] = useVersion()
  const ladda = useCallback(() => setVersion((v) => v + 1), [])
  useEffect(() => {
    let borta = false
    Promise.all([hamtaFakturor(foreningId), hamtaAttestgrans(foreningId), hamtaVemBetalar(foreningId).catch(() => null),
      hamtaLeverantorer(foreningId).catch(() => []), hamtaJav(foreningId).catch(() => ({ jav: [], deklarationer: [] }))])
      .then(async ([f, g, s, lev, j]) => {
        const n = await hamtaNamn([...new Set(f.flatMap((x) => [...x.attesterare, ...(x.betaldAv ? [x.betaldAv] : [])]))])
        if (borta) return
        setNamn(n); setGrans(g); setFakturor(f); setSjalv(s); setFel('')
        setTelefoner(Object.fromEntries(lev.filter((l) => l.telefon).map((l) => [l.id, l.telefon as string])))
        setMittJav(new Set(j.jav.filter((x) => !x.upphort && x.personId === mig.personId).map((x) => x.leverantorId)))
        // Markeringen "attesterad av dig" ligger kvar tills listan visar det som sparats, så att knappen inte hinner komma tillbaka.
        setVantar((v) => Object.fromEntries(Object.entries(v).filter(([id]) => timers.current.has(id))))
      })
      .catch((e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version, mig.personId])

  // Det som ska sparas när ångra-tiden har gått. Lämnar man sidan sparas det ändå.
  const spara = useCallback(async (id: string, typ: Vantande['typ']) => {
    timers.current.delete(id)
    const f = fakturor?.find((x) => x.id === id)
    try {
      if (typ === 'attest') {
        await attestera(foreningId, id)
        // En kollega kan ha attesterat medan sidan låg öppen. Då räckte den här attesten, och det sägs.
        if (f && f.attesterare.length === 0 && tvaKravs(f) && await arAttesterad(id)) meddela(`Din attest är sparad. En kollega hann före, så fakturan från ${f.leverantor} är nu färdigattesterad.`)
      }
      else if (typ === 'betald') await fakturaBetald(id)
      else if (f) await bekraftaBankgiro(f, samtalet.current.get(id) ?? { nummer: 'avtalets nummer', person: 'leverantören' })
    } catch (e) {
      // Markeringen tas bort direkt, så att det aldrig ser ut som att något sparades när det inte gjorde det.
      setVantar((v) => { const n = { ...v }; delete n[id]; return n })
      meddelaFel(typ === 'attest'
        ? `Attesten på fakturan${f ? ` från ${f.leverantor}` : ''} sparades inte. ${felText(e)}`
        : typ === 'betald' ? `Fakturan${f ? ` från ${f.leverantor}` : ''} markerades inte som betald. ${felText(e)}`
        : `Bankgirot bekräftades inte. ${felText(e)}`)
    }
    ladda()
  }, [fakturor, foreningId, ladda, meddela])

  const borja = (f: LiveFaktura, typ: Vantande['typ'], text: string) => {
    setVantar((v) => ({ ...v, [f.id]: typ }))
    const timer = skjutUpp(() => spara(f.id, typ))
    timers.current.set(f.id, { typ, timer })
    meddela(text, () => {
      const t = timers.current.get(f.id)
      if (!t) { meddela('Det var redan sparat och kan inte tas bort här. Säg till kassören om det blev fel.'); return false }
      avbrytUppskjutet(t.timer); timers.current.delete(f.id)
      setVantar((v) => { const n = { ...v }; delete n[f.id]; return n })
    })
  }

  const avvisa = async (f: LiveFaktura, ratta: boolean) => {
    if (!avvisas) return
    if (avvisas.orsak.trim().length < 3) { setAvvisas({ ...avvisas, fel: 'Skriv varför fakturan avvisas, till exempel fel belopp eller inte vår.' }); return }
    setAvvisas({ ...avvisas, fel: '', sparar: true })
    try {
      await avvisaFaktura(f.id, avvisas.orsak)
      setAvvisas(null)
      if (ratta) {
        setRattas(f); setNy(true)
        meddela(`Fakturan från ${f.leverantor} är avvisad. Rätta uppgifterna och spara, så läggs den in igen.`)
      } else {
        meddela(`Fakturan från ${f.leverantor} är avvisad och attesteras inte. Skälet står i kontrollrapporten.`)
      }
      ladda()
    } catch (e) {
      setAvvisas({ ...avvisas, fel: `Fakturan avvisades inte. ${felText(e)}`, sparar: false })
    }
  }

  // Varningstecknen räknas på alla fakturor som syns, så att uppdelade fakturor och dubbletter hittas.
  const tecken = useMemo(() => new Map<string, Tecken[]>((fakturor ?? []).filter((f) => f.status !== 'attesterad').map((f) => [f.id, varningstecken(f, fakturor ?? [], grans)])), [fakturor, grans])
  const tvaKravs = (f: LiveFaktura) => f.belopp > grans || f.bankgiroBekraftat || !!tecken.get(f.id)?.some((t) => t.id === 'uppdelad')
  const synas = fakturor?.filter((f) => f.status !== 'attesterad' || vantar[f.id] === 'attest') ?? []
  // Betalar förvaltaren markeras ingen faktura som betald här. Då står den kvar i tre månader efter förfallodagen.
  const attBetala = fakturor?.filter((f) => f.status === 'attesterad' && !f.betald && vantar[f.id] !== 'attest' && (sjalv !== false || dagarTill(f.forfaller) >= -BETALDA_DAGAR)) ?? []
  const betalda = (fakturor?.filter((f) => !!f.betald) ?? []).sort((a, b) => b.betald!.localeCompare(a.betald!))
  // Vad som händer med fakturan efter attesten. Styrsam säger bara det den vet.
  const sedan = sjalv === true ? ' Sedan står den under Att betala.' : sjalv === false ? ' Sedan kan förvaltaren betala den.' : ''

  return (
    <div>
      <Sidhuvud titel="Fakturor" ingress="Varje faktura kontrolleras och attesteras innan den betalas i banken."
        forklaring={<>
          <p>Upp till {kr(grans)} räcker en attest. Över det, och första gången till ett nytt bankgiro, krävs två olika ledamöter.</p>
          <p>Den som har lagt in en faktura kan inte attestera den själv. Styrsam flyttar aldrig pengar: betalningen görs i banken.</p>
          <p>En äldre faktura hittar du alltid med Sök, också när den är betald.</p>
          <Ordlista ord={['attest', 'bankgiro', 'ocr']} />
        </>} />
      {farSkriva && fakturor && (ny
        ? <NyFaktura key={rattas?.id ?? 'ny'} foreningId={foreningId} fran={rattas} klar={(text) => { setNy(false); setRattas(null); if (text) { setFlik('attestera'); meddela(text); ladda() } }} />
        : <div className="mb-8"><Knapp ikon="dokument" onClick={() => setNy(true)}>{hamtaUtkast(`faktura:${foreningId}`) ? 'Fortsätt med fakturan du började på' : 'Lägg in en faktura'}</Knapp></div>)}
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {misstankt && (
        <div className="mb-8">
          <RadVidBedrageri forening={mig.forening?.namn ?? 'Föreningen'} f={misstankt} meddela={meddela} />
          <p className="mt-3"><Knapp variant="lank" onClick={() => setMisstankt(null)}>Stäng</Knapp></p>
        </div>
      )}
      {!fakturor && !fel && <Skelett rader={3} />}
      {fakturor && (
        <div role="tablist" aria-label="Fakturor" className="flikar mb-6"
          onKeyDown={(e) => {
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
            const nasta: Flik = flik === 'attestera' ? 'betala' : 'attestera'
            setFlik(nasta); document.getElementById('flik-' + nasta)?.focus()
          }}>
          {([['attestera', 'Att attestera', synas.length], ['betala', sjalv === false ? 'Attesterade' : 'Att betala', attBetala.filter((f) => !f.blockerad).length]] as const).map(([id, text, antal]) => (
            <button key={id} id={'flik-' + id} role="tab" type="button" aria-selected={flik === id} aria-controls="flikpanel" tabIndex={flik === id ? 0 : -1}
              onClick={() => setFlik(id)} className="flik">{text}<span className="antal">{antal}</span></button>
          ))}
        </div>
      )}
      <div role="tabpanel" id="flikpanel" aria-labelledby={'flik-' + flik}>
      {flik === 'attestera' && fakturor && fakturor.length === 0 && farSkriva && (
        <Kort><p className="font-bold">Inga fakturor än</p><p className="mt-1 max-w-prose text-muted">Fotografera fakturan eller välj en pdf, så läser Styrsam av belopp, bankgiro och förfallodag. Du kontrollerar uppgifterna, och en annan ledamot attesterar.</p></Kort>
      )}
      {flik === 'attestera' && fakturor && synas.length === 0 && !(fakturor.length === 0 && farSkriva) && (
        <p className="flex items-center gap-2 py-4 font-bold"><Ikon namn="klar" className="size-5 text-ok" />{fakturor.length === 0 ? 'Inga fakturor väntar' : 'Alla fakturor är attesterade'}</p>
      )}
      {flik === 'attestera' && synas.length > 0 && (() => {
        // Samma räkning som på Idag, så att siffrorna går att känna igen.
        const din = synas.filter((f) => f.status === 'att_attestera' && !f.attesterare.includes(mig.personId) && f.inlagdAv !== mig.personId && !mittJav.has(f.leverantorId) && !vantar[f.id]).length
        const sparr = synas.filter((f) => f.status === 'sparrad').length
        const ovriga = synas.length - din - sparr
        const delar = [
          farAttestera && din > 0 ? `${din === 1 ? 'en väntar' : `${din} väntar`} på din attest` : '',
          !farAttestera && din > 0 ? `${din === 1 ? 'en väntar' : `${din} väntar`} på attest` : '',
          sparr > 0 ? `${sparr === 1 ? 'en är spärrad' : `${sparr} är spärrade`}` : '',
          ovriga > 0 ? `${ovriga === 1 ? 'en väntar' : `${ovriga} väntar`} på någon annan` : '',
        ].filter(Boolean)
        return delar.length > 1 ? <p className="mb-4 text-muted" data-test="fakturaraknare">{delar.join(', ').replace(/^./, (c) => c.toUpperCase())}.</p> : null
      })()}
      {flik === 'attestera' && synas.length > 0 && (
        <ul className="ark">
          {synas.map((f) => {
            const jag = f.attesterare.includes(mig.personId)
            const inlagdAvMig = f.inlagdAv === mig.personId
            const andra = f.attesterare.filter((p) => p !== mig.personId).map((p) => namn[p]?.split(' ')[0] ?? 'en ledamot')
            const pagar = vantar[f.id]
            return (
              <li key={f.id} id={'faktura-' + f.id} tabIndex={-1} className="scroll-mt-24 focus:outline-none">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-start sm:gap-x-6">
                  <span className="font-bold hyphens-auto">{f.leverantor}</span>
                  <span className="text-right font-serif text-h3 font-semibold tabular-nums sm:row-span-2 sm:pt-2.5">{kr(f.belopp)}</span>
                  <span className="col-span-2 sm:col-span-1 sm:col-start-1 sm:row-start-2">
                    <span className="block">Förfaller {dag(f.forfaller)}</span>
                    <span className="block text-muted">Faktura {f.fakturanummer}. <span className="whitespace-nowrap">Bankgiro <span className="tabular-nums">{f.bankgiro}</span>.</span></span>
                    {f.sparrTyp !== 'okand_grund' && <span className="block text-muted" data-test="grund">{grundText(f, listor, namn)}</span>}
                    {f.underlag && <span className="mt-1 block"><Knapp variant="lank" onClick={() => oppnaFil(f.underlag!, meddela)}>Visa fakturan</Knapp></span>}
                    {mig.roll === 'revisor' && <span className="block"><Knapp variant="lank" onClick={() => fragaOm(f.id)}>Fråga styrelsen om fakturan<span className="sr-only"> från {f.leverantor}</span></Knapp></span>}
                    {/* Varningarna står före knappen, så att den som attesterar har läst dem. */}
                    {f.status !== 'attesterad' && <Varningstecken tecken={tecken.get(f.id) ?? []} />}
                    {andra.length > 0 && f.status === 'att_attestera' && !jag && (
                      <span className="mt-2 block text-help text-muted">{andra.join(' och ')} har attesterat. {farAttestera && !inlagdAvMig ? 'Din attest är den andra.' : 'En attest till behövs.'}</span>
                    )}
                  </span>
                  <span className="col-span-2 mt-3 flex [&>button]:w-full sm:col-span-1 sm:col-start-3 sm:row-span-2 sm:row-start-1 sm:mt-0 sm:min-h-[3.25rem] sm:items-center sm:justify-end sm:[&>button]:w-auto">
                  {pagar === 'attest' ? <Stampel ny>Attesterad av dig</Stampel>
                    : f.status === 'sparrad' ? <Stampel ton="varning">Spärrad</Stampel>
                    : jag ? <Markning ton="mässing">Väntar på en attest till</Markning>
                    : !farAttestera ? <Markning>Väntar på attest</Markning>
                    : inlagdAvMig ? <Markning>Du lade in den</Markning>
                    : mittJav.has(f.leverantorId) ? <Markning>Du har anmält jäv</Markning>
                    : <Knapp variant="primar" onClick={() => borja(f, 'attest', andra.length > 0
                        ? `Attesterad av ${andra.join(' och ')} och dig. Sparas om ${angraTid()}.${sedan}`
                        : tvaKravs(f)
                          ? `Din attest sparas om ${angraTid()}. Sedan behövs en ledamot till.`
                          : `Fakturan är attesterad och sparas om ${angraTid()}.${sedan}`)}>Attestera</Knapp>}
                  </span>
                </div>
                {inlagdAvMig && f.status === 'att_attestera' && !jag && (
                  <p className="mt-2 text-help text-muted">Du lade in fakturan, så en annan ledamot attesterar den.</p>
                )}
                {farSkriva && f.status === 'att_attestera' && !pagar && (jag || inlagdAvMig || !farAttestera || mittJav.has(f.leverantorId)) && (
                  <Suspense fallback={<div className="h-12" />}>
                    <Paminn foreningId={foreningId} minNamn={mig.namn} etikett="Påminn om attesten" skal={`från ${f.leverantor}`}
                      om={{ typ: 'faktura', leverantor: f.leverantor, belopp: kr(f.belopp), forfaller: dag(f.forfaller), forfallen: dagarTill(f.forfaller) < 0 }}
                      vem={async () => {
                        const [sty, jav, regler] = await Promise.all([hamtaStyrelsen(foreningId), hamtaJav(foreningId), hamtaAttestregler(foreningId)])
                        return kanAttestera(f, sty, jav.jav, regler.suppleanter, mig.personId)
                      }}
                      ingen="Ingen annan i styrelsen kan attestera fakturan just nu. Bjud in en ledamot till under Styrelsen, eller låt styrelsen besluta att suppleanter får attestera." />
                  </Suspense>
                )}
                {farSkriva && f.status === 'att_attestera' && (f.grund == null || f.grund === 'okand') && !pagar && (svararGrund === f.id ? (
                  <div className="mt-3 kort rounded-card border border-ink bg-card p-4">
                    <GrundSvarFormular f={f} listor={listor} klar={(text) => { setSvararGrund(null); meddela(text); ladda() }} />
                    <p className="mt-3"><Knapp variant="lank" onClick={() => setSvararGrund(null)}>Avbryt</Knapp></p>
                  </div>
                ) : (
                  <p className="mt-2"><Knapp variant="lank" onClick={() => setSvararGrund(f.id)}>Säg vad fakturan gäller<span className="sr-only"> från {f.leverantor}</span></Knapp></p>
                ))}
                {farSkriva && (farAttestera || inlagdAvMig) && !pagar && (avvisas?.id === f.id ? (
                  <form noValidate className="mt-3 kort space-y-4 rounded-card border border-ink bg-card p-4" onSubmit={(e) => { e.preventDefault(); avvisa(f, false) }}>
                    <Falt etikett="Varför avvisas fakturan?" hjalp="Till exempel fel belopp, redan betald eller inte vår. Skälet sparas och syns för revisorn.">
                      <input required value={avvisas.orsak} onChange={(e) => setAvvisas({ ...avvisas, orsak: e.target.value })} maxLength={300} autoComplete="off" className={inmatning} />
                    </Falt>
                    <FelRad text={avvisas.fel} />
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                      <Knapp type="submit" disabled={avvisas.sparar}>Avvisa fakturan</Knapp>
                      {farSkriva && <Knapp variant="lank" disabled={avvisas.sparar} onClick={() => avvisa(f, true)}>Avvisa och lägg in en rättad faktura</Knapp>}
                      <Knapp variant="lank" onClick={() => setAvvisas(null)}>Avbryt</Knapp>
                    </div>
                  </form>
                ) : null)}
                {farSkriva && !pagar && avvisas?.id !== f.id && (falsk === f.id ? (
                  <FalskFaktura f={f} avbryt={() => setFalsk(null)} klar={() => {
                    setFalsk(null); setMisstankt(f)
                    meddela(`Fakturan från ${f.leverantor} är avvisad som misstänkt bedrägeri. Läs vad ni gör nu, överst på sidan.`)
                    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
                    ladda()
                  }} />
                ) : null)}
                {f.status === 'sparrad' && f.sparrTyp === 'okand_grund' && (
                  <div className="mt-3 kort rounded-card border border-err/60 bg-card p-4" data-test="sparr-grund">
                    <p className="flex items-start gap-2"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0 text-err" /><span>{f.sparrSkal}</span></p>
                    {farSkriva && <div className="mt-4"><GrundSvarFormular f={f} listor={listor} klar={(text) => { meddela(text); ladda() }} /></div>}
                  </div>
                )}
                {f.status === 'sparrad' && f.sparrTyp === 'blockerad' && (
                  <div className="mt-3 kort rounded-card border border-err/60 bg-card p-4" data-test="sparr-blockerad">
                    <p className="flex items-start gap-2"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0 text-err" /><span>{f.sparrSkal}</span></p>
                    <p className="mt-2 text-muted">Var spärren fel kan en annan ordinarie ledamot än den som spärrade häva den under Leverantörer.</p>
                    <div className="mt-4"><Knapp ikon="dokument" onClick={() => skrivUtBestridande(mig.forening?.namn ?? 'Föreningen', f, meddela)}>Skriv ut bestridandet</Knapp></div>
                  </div>
                )}
                {f.status === 'sparrad' && f.sparrTyp !== 'okand_grund' && f.sparrTyp !== 'blockerad' && falsk !== f.id && (
                  <div className="mt-3 kort rounded-card border border-err/60 bg-card p-4">
                    {/* Databasens skäl slutar med en uppmaning att ringa. Den står en gång, i stycket under. */}
                    <p className="flex items-start gap-2"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0 text-err" /><span>{(f.sparrSkal ?? '').split(/\s(?=Ring )/)[0]}</span></p>
                    {!(f.sparrSkal ?? '').includes(f.bankgiro) && <p className="mt-2">Bankgiro på fakturan: <span className="whitespace-nowrap font-bold tabular-nums">{f.bankgiro}</span></p>}
                    {telefoner[f.leverantorId]
                      ? <p className="mt-2" data-test="avtalets-nummer">Ring <a href={`tel:${telefoner[f.leverantorId].replace(/[^0-9+]/g, '')}`} className="whitespace-nowrap py-3 font-bold underline">{telefoner[f.leverantorId]}</a>, numret från avtalet, och fråga vilket bankgiro de har. Ring aldrig numret på fakturan.</p>
                      : <p className="mt-2">Ring leverantören på numret i avtalet eller på deras webbplats, aldrig på numret på fakturan, och fråga vilket bankgiro de har. Spara numret under Leverantörer, så står det här nästa gång.</p>}
                    <div className="mt-4">
                      {pagar === 'bankgiro'
                        ? <Markning ton="klar"><Ikon namn="klar" className="size-4" />Bankgirot bekräftas</Markning>
                        : !farAttestera || !farSkriva ? null
                        : inlagdAvMig ? <p className="text-muted">Du lade in fakturan, så en annan ledamot ringer och kontrollerar bankgirot.</p>
                        : samtal?.id === f.id ? (
                          <form noValidate className="space-y-4" onSubmit={(e) => {
                            e.preventDefault()
                            const saknas = [!samtal.nummer.trim() && 'Skriv numret du ringde.', !samtal.person.trim() && 'Skriv vem du talade med.'].filter(Boolean)
                            if (saknas.length) { setSamtal({ ...samtal, fel: saknas.join(' ') }); return }
                            samtalet.current.set(f.id, { nummer: samtal.nummer, person: samtal.person })
                            setSamtal(null)
                            borja(f, 'bankgiro', `Bankgirot ${f.bankgiro} bekräftas om ${angraTid()}. Samtalet sparas i loggen, och fakturan behöver sedan två attester. Det nya bankgirot gäller för nästa faktura när en annan ledamot har godkänt det under Leverantörer.`)
                          }}>
                            <Falt etikett="Numret du ringde"><input required value={samtal.nummer} onChange={(e) => setSamtal({ ...samtal, nummer: e.target.value })} inputMode="tel" autoComplete="off" maxLength={40} className={inmatning} /></Falt>
                            <Falt etikett="Vem du talade med" hjalp="Namn eller funktion, till exempel kundtjänst."><input required value={samtal.person} onChange={(e) => setSamtal({ ...samtal, person: e.target.value })} autoComplete="off" maxLength={100} className={inmatning} /></Falt>
                            <FelRad text={samtal.fel} />
                            <div className="flex flex-wrap items-center gap-4">
                              <Knapp type="submit">Bankgirot stämmer</Knapp>
                              <Knapp variant="lank" onClick={() => setSamtal(null)}>Avbryt</Knapp>
                            </div>
                          </form>
                        )
                        : <Knapp onClick={() => setSamtal({ id: f.id, nummer: '', person: '', fel: '' })}>Jag har ringt och det stämmer</Knapp>}
                    </div>
                  </div>
                )}
                {(() => {
                  // En länk i stället för två: den som trycker får välja mellan fel faktura och misstänkt bedrägeri.
                  if (pagar || !farSkriva || avvisas?.id === f.id || falsk === f.id) return null
                  const fel = (farAttestera || inlagdAvMig) && (
                    <Knapp key="fel" variant="lank" onClick={() => { setProblem(null); setAvvisas({ id: f.id, orsak: '', fel: '', sparar: false }) }}>Fakturan är fel<span className="sr-only"> från {f.leverantor}</span></Knapp>)
                  const bluff = <Knapp key="falsk" variant="lank" onClick={() => { setProblem(null); setFalsk(f.id) }}>Jag tror att fakturan är falsk<span className="sr-only">, från {f.leverantor}</span></Knapp>
                  if (!fel) return <p className="mt-2">{bluff}</p>
                  if (problem === f.id) return (
                    <div className="mt-2 rounded-card border border-line bg-bg px-4 py-2" data-test="problem-val">
                      <p className="pt-1 text-help text-muted">Vad stämmer inte?</p>
                      <div className="flex flex-wrap gap-x-6">{fel}{bluff}<Knapp variant="lank" onClick={() => setProblem(null)}>Avbryt</Knapp></div>
                    </div>
                  )
                  return <p className="mt-2"><Knapp variant="lank" onClick={() => setProblem(f.id)}>Något stämmer inte med fakturan<span className="sr-only">, från {f.leverantor}</span></Knapp></p>
                })()}
              </li>
            )
          })}
        </ul>
      )}
      {flik === 'attestera' && synas.length > 0 && <div className="mt-6"><Etikett>Jämför bankgirot här med det på fakturan. Stämmer det inte ska fakturan inte attesteras. Säg till {mig.roll === 'kassor' ? 'ordföranden' : 'kassören'} eller förvaltaren.</Etikett></div>}
      {flik === 'betala' && fakturor && (
        <AttBetala visa={sokt} fakturor={attBetala} betalda={betalda} sjalv={sjalv} satSjalv={setSjalv} namn={namn} mig={mig} foreningId={foreningId} foreningNamn={mig.forening?.namn ?? ''}
          farBetala={farBetala} farSkriva={farSkriva} vantar={vantar} ladda={ladda}
          farAvvisa={(f) => farAttestera || f.inlagdAv === mig.personId}
          avvisad={(f, ratta) => {
            if (ratta) { setRattas(f); setNy(true); window.scrollTo({ top: 0 }) }
            meddela(ratta ? `Fakturan från ${f.leverantor} är avvisad. Rätta uppgifterna och spara, så läggs den in igen.` : `Fakturan från ${f.leverantor} är avvisad och ska inte betalas. Skälet står i kontrollrapporten.`)
            ladda()
          }}
          falsk={(f) => {
            setMisstankt(f)
            meddela(f.betald ? `Fakturan från ${f.leverantor} är märkt som misstänkt bedrägeri. Ring banken direkt. Läs vad ni gör nu, överst på sidan.` : `Fakturan från ${f.leverantor} är avvisad som misstänkt bedrägeri. Läs vad ni gör nu, överst på sidan.`)
            window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
            ladda()
          }}
          markera={(f) => borja(f, 'betald', `Fakturan från ${f.leverantor} på ${kr(f.belopp)} markeras som betald om ${angraTid()}.`)} />
      )}
      </div>
    </div>
  )
}

// Kronor med högst två decimaler, som 12 450, 12.450 eller 1 234,50. Allt annat blir NaN och avvisas.
const beloppTal = (v: string) => krTal(v) ?? NaN

const FALT = ['leverantor', 'orgnr', 'fakturanummer', 'belopp', 'bankgiro', 'ocr', 'forfaller'] as const
type Falt = typeof FALT[number]

// För föreningar där fakturorna inte kommer från förvaltaren. Bilden sparas så att den som attesterar ser fakturan.
function NyFaktura({ foreningId, klar, fran }: { foreningId: string; klar: (text: string) => void; fran?: LiveFaktura | null }) {
  const [val, setVal] = useState<Val>(tomtVal)
  // En avvisad faktura som ska läggas in igen börjar med de gamla uppgifterna. Bilden väljs på nytt.
  const utkast = `faktura:${foreningId}`
  const [forra, setForra] = useState(() => (fran ? null : hamtaUtkast<{ f: Record<Falt, string>; avlast: Falt[]; grund: GrundSvar | null }>(utkast)))
  const tom = { leverantor: '', orgnr: '', fakturanummer: '', belopp: '', bankgiro: '', forfaller: '', ocr: '' }
  const [f, setF] = useState(() => fran
    ? { leverantor: fran.leverantor, orgnr: '', fakturanummer: fran.fakturanummer, belopp: String(fran.belopp).replace('.', ','), bankgiro: fran.bankgiro, forfaller: fran.forfaller, ocr: fran.ocr ?? '' }
    : { ...tom, ...forra?.f })
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  // Avläsningen: Styrsam läser fakturan i webbläsaren och föreslår vad som ska stå i de tomma fälten.
  const [avlasning, setAvlasning] = useState<'vilar' | 'laser' | 'klar' | 'inget'>('vilar')
  const formRef = useRef<HTMLFormElement>(null)
  const [felfalt, setFelfalt] = useState<Falt | 'grund' | null>(null)
  const felVid = (k: Falt | 'grund') => (felfalt === k ? fel : '')
  const [avlast, setAvlast] = useState<Set<Falt>>(() => new Set(forra?.avlast))
  // Vad fakturan gäller, och ord i fakturans text som tyder på ett erbjudande i stället för en skuld.
  const listor = useGrundListor(foreningId)
  const [grund, setGrund] = useState<GrundSvar | null>(forra?.grund ?? null)
  // Det som är ifyllt ligger kvar om telefonen ringer eller sidan laddas om. Bilden väljs om, den sparas aldrig på enheten.
  const slang = useUtkast(utkast, { f, avlast: [...avlast], grund }, !fran && (Object.values(f).some((v) => v.trim() !== '') || grund !== null))
  const [ord, setOrd] = useState<string[]>([])
  const satt = (k: Falt) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setF((nu) => ({ ...nu, [k]: e.target.value }))
    setAvlast((nu) => { if (!nu.has(k)) return nu; const n = new Set(nu); n.delete(k); return n })
  }
  // Läses om när en annan fil väljs, eller när första eller sista fotot byts.
  const filnyckel = val.pdf ? `pdf:${val.pdf.name}:${val.pdf.size}` : val.sidor.length > 0 ? `${val.sidor[0].id}:${val.sidor[val.sidor.length - 1].id}` : ''
  const senasteVal = useRef(val)
  senasteVal.current = val
  const senasteF = useRef(f)
  senasteF.current = f
  const avlasta = useRef(avlast)
  avlasta.current = avlast
  const forstaFil = useRef(true)
  useEffect(() => {
    // En annan fil är en annan faktura. Det som lästes av från den förra tas bort, det ledamoten själv har skrivit står kvar.
    if (forstaFil.current) forstaFil.current = false
    else if (avlasta.current.size > 0) {
      const bort = Object.fromEntries([...avlasta.current].map((k) => [k, '']))
      senasteF.current = { ...senasteF.current, ...bort }
      setF((nu) => ({ ...nu, ...bort })); setAvlast(new Set())
    }
    if (!filnyckel || valFel(senasteVal.current)) { setAvlasning('vilar'); setOrd([]); return }
    let avbruten = false
    setAvlasning('laser')
    Promise.all([import('./avlas/las'), hamtaLeverantorer(foreningId).catch(() => []), hamtaEgetOrgnr(foreningId).catch(() => null)]).then(async ([las, kanda, eget]) => {
      const ut = await las.lasFaktura(senasteVal.current, { orgnr: eget }, () => avbruten)
      if (avbruten) return
      // En leverantör som styrelsen redan har lagt in känns igen på bankgirot eller organisationsnumret.
      // Pekar de på olika leverantörer gissar Styrsam inte. Då står namnet som på fakturan.
      const paNummer = ut.orgnr ? kanda.find((l) => l.orgnr === ut.orgnr) : undefined, paGiro = ut.bankgiro ? kanda.find((l) => l.bankgiro === ut.bankgiro) : undefined
      const kand = paNummer && paGiro && paNummer.id !== paGiro.id ? undefined : paNummer ?? paGiro
      if (kand) ut.leverantor = kand.namn
      // Bara tomma fält fylls i. Det ledamoten själv har skrivit rörs aldrig.
      const fyllda = FALT.filter((k) => !!ut[k] && !senasteF.current[k].trim())
      setF((nu) => ({ ...nu, ...Object.fromEntries(fyllda.filter((k) => !nu[k].trim()).map((k) => [k, ut[k]])) }))
      setAvlast(new Set(fyllda))
      setOrd(ut.varningsord ?? [])
      setAvlasning(Object.keys(ut).length > 0 ? 'klar' : 'inget')
    }, () => { if (!avbruten) setAvlasning('inget') })
    return () => { avbruten = true }
  }, [filnyckel, foreningId])
  const koll = (k: Falt, annars?: string) => (avlast.has(k) ? `Avläst från fakturan. Kontrollera att det stämmer.${annars ? ' ' + annars : ''}` : annars)
  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    const belopp = beloppTal(f.belopp)
    // Gäller felet ett fält står det under fältet och markören flyttas dit. Annars står det ovanför knappen.
    const stopp = (text: string, falt?: Falt | 'grund') => {
      setFel(text); setFelfalt(falt ?? null)
      if (falt) requestAnimationFrame(() => {
        const ruta = formRef.current?.querySelector<HTMLElement>(falt === 'grund' ? '[data-falt="grund-val"]' : `[data-falt="${falt}"]`)
          ?? formRef.current?.querySelector<HTMLElement>('input[name="grund"]')
        ruta?.focus()
        // Webbläsaren rullar bara så långt att fältet syns. Förklaringen ska också synas.
        formRef.current?.querySelector('[data-falt-fel], label [role="alert"]')?.scrollIntoView({ block: 'center' })
      })
    }
    if (!harVal(val)) { stopp('Ta ett foto av fakturan eller välj pdf:en, så att den som attesterar ser den.'); return }
    if (valFel(val)) { stopp(valFel(val)); return }
    if (!f.leverantor.trim()) { stopp('Skriv leverantörens namn.', 'leverantor'); return }
    if (!f.fakturanummer.trim()) { stopp('Skriv fakturanumret.', 'fakturanummer'); return }
    if (!(belopp > 0)) { stopp('Skriv beloppet att betala, till exempel 12 450,00.', 'belopp'); return }
    if (!/^\d{3,4}-\d{4}$/.test(bankgiroForm(f.bankgiro))) { stopp('Skriv bankgirot från fakturan, sju eller åtta siffror, till exempel 5512-0937.', 'bankgiro'); return }
    if (!f.forfaller) { stopp('Skriv förfallodagen.', 'forfaller'); return }
    const saknas = grundSaknas(grund)
    if (saknas) { stopp(saknas, 'grund'); return }
    setFel(''); setFelfalt(null); setSparar(true)
    let vag = ''
    try {
      vag = await laddaUpp(foreningId, 'fakturor', await valTillFil(val))
      const id = await laggInFaktura(foreningId, { ...f, belopp, bankgiro: bankgiroForm(f.bankgiro), underlag: vag, grund: grund! })
      vag = ''
      slang()
      const lage = await fakturaStatus(id).catch(() => null)
      const vem = f.leverantor.trim()
      klar(lage?.status !== 'sparrad' ? `Fakturan från ${vem} är sparad. En annan ledamot än du attesterar den.`
        : lage.sparrTyp === 'okand_grund' ? `Fakturan från ${vem} är sparad men spärrad, eftersom ingen har sagt vad den gäller. Den släpps när någon i styrelsen svarar på det under Fakturor.`
        : lage.sparrTyp === 'blockerad' ? `Fakturan från ${vem} är sparad men spärrad, eftersom styrelsen har spärrat leverantören som misstänkt bedrägeri. Betala inte.`
        : lage.sparrTyp === 'varnat_bankgiro' ? `Fakturan från ${vem} är sparad men spärrad. Bankgirot har stoppats som misstänkt bedrägeri tidigare. Ring leverantören på numret i avtalet.`
        : `Fakturan från ${vem} är sparad men spärrad, eftersom bankgirot är nytt för Styrsam. Ring leverantören på numret i avtalet. Sedan behövs två attester.`)
    } catch (err) {
      if (vag) await taBortFil(vag, err)
      setFel(`Fakturan sparades inte. ${felText(err)}`)
      setSparar(false)
    }
  }
  return (
    <form ref={formRef} onSubmit={spara} noValidate className="mb-10 space-y-5 kort rounded-card border border-ink bg-card p-5 sm:p-6">
      <h2 className="text-h3">Lägg in en faktura</h2>
      {forra && <UtkastRad borjaOm={() => { slang(); setF(tom); setAvlast(new Set()); setGrund(null); setForra(null) }}>Det du fyllde i förra gången finns kvar. Välj fakturans foto eller pdf igen.</UtkastRad>}
      <p className="text-muted">Välj fakturan först, så läser Styrsam av det den kan. Styrsam jämför bankgirot med det leverantören hade förut, och ett nytt bankgiro spärras tills någon har ringt.</p>
      <Filval etikett="Foto eller pdf av fakturan" val={val} satt={setVal}
        hjalp="På telefonen kan du fotografera direkt. Har fakturan flera sidor, ta ett foto av varje. De blir en pdf. Högst 20 MB." />
      <div role="status" aria-live="polite">
        {avlasning === 'laser' && <p className="flex items-start gap-2 text-muted"><Ikon namn="klocka" className="mt-1 size-5 shrink-0" />Styrsam läser av fakturan. Ett foto kan ta upp till en minut. Du kan fylla i själv under tiden.</p>}
        {avlasning === 'klar' && avlast.size > 0 && <p className="flex items-start gap-2 font-bold"><Ikon namn="klar" className="mt-1 size-5 shrink-0 text-ok" />Styrsam har fyllt i {avlast.size === 1 ? 'en uppgift' : `${avlast.size} uppgifter`} från fakturan. Kontrollera {avlast.size === 1 ? 'den' : 'dem'} mot fakturan innan du sparar.</p>}
        {avlasning === 'inget' && <p className="text-muted">Styrsam kunde inte läsa av fakturan. Skriv av uppgifterna för hand.</p>}
      </div>
      {(ord.length > 0 || REGISTERNAMN.test(f.leverantor)) && (
        <div className="flex items-start gap-2 rounded-card border border-err/60 bg-card p-4" data-test="varningsord">
          <Ikon namn="varning" className="mt-0.5 size-5 shrink-0 text-err" />
          <p>Läs fakturan noga{ord.length > 0 ? `: ${ord.join(', ')}` : ''}{ord.length === 0 ? '. Namnet låter som ett register, en katalog eller en annons' : ''}. Bluffakturor ser ofta ut så. Betala bara om någon i styrelsen vet att föreningen har beställt det.</p>
        </div>
      )}
      <p className="text-help text-muted">Avläsningen görs i din telefon eller dator. Fakturan skickas inte till någon annan för att läsas av.</p>
      <Falt etikett="Leverantör" hjalp={koll('leverantor')} fel={felVid('leverantor')}><input required data-falt="leverantor" value={f.leverantor} onChange={satt('leverantor')} maxLength={200} autoComplete="off" className={inmatning} /></Falt>
      <Falt etikett="Leverantörens organisationsnummer" hjalp={koll('orgnr', 'Frivilligt. Står ofta längst ner på fakturan.')}>
        <input value={f.orgnr} onChange={satt('orgnr')} maxLength={11} inputMode="numeric" autoComplete="off" className={inmatning} />
      </Falt>
      <Falt etikett="Fakturanummer" hjalp={koll('fakturanummer')} fel={felVid('fakturanummer')}><input required data-falt="fakturanummer" value={f.fakturanummer} onChange={satt('fakturanummer')} maxLength={60} autoComplete="off" className={inmatning} /></Falt>
      <Falt etikett="Belopp att betala, i kronor" hjalp={koll('belopp')} fel={felVid('belopp')}><input required data-falt="belopp" value={f.belopp} onChange={satt('belopp')} inputMode="decimal" autoComplete="off" className={inmatning} /></Falt>
      <Falt etikett="Bankgiro" hjalp={koll('bankgiro', 'Det ska vara bankgirot som står på fakturan. Stämmer det inte med det leverantören hade förut spärras fakturan.')} fel={felVid('bankgiro')}>
        <input required data-falt="bankgiro" value={f.bankgiro} onChange={satt('bankgiro')} inputMode="numeric" maxLength={9} autoComplete="off" className={inmatning} />
      </Falt>
      <Falt etikett="OCR-nummer eller meddelande" hjalp={koll('ocr', 'Frivilligt. Det som ska stå på betalningen. Står på fakturan, ofta längst ner.')}>
        <input value={f.ocr} onChange={satt('ocr')} maxLength={60} autoComplete="off" className={inmatning} />
      </Falt>
      <Falt etikett="Förfallodag" hjalp={koll('forfaller')} fel={felVid('forfaller')}><input type="date" required data-falt="forfaller" value={f.forfaller} onChange={satt('forfaller')} className={inmatning} /></Falt>
      {felfalt === 'grund' && <div data-falt-fel><FelRad text={fel} /></div>}
      <GrundVal listor={listor} varde={grund} satt={setGrund} />
      <FelRad text={felfalt ? '' : fel} />
      <div className="flex flex-wrap items-center gap-4">
        <Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Sparar fakturan' : 'Spara fakturan'}</Knapp>
        <Knapp variant="lank" onClick={() => { slang(); klar('') }}>Avbryt</Knapp>
      </div>
    </form>
  )
}

/* ---------------------------------------------------------------- ärenden */

const VIA: Record<string, string> = { epost: 'med e-post', telefon: 'i telefon', brev: 'med brev i brevlådan', styrsam: 'i Styrsam, på medlemmens sida' }
// Styrsam ser inte om ett mejl skickades, bara att svaret skrevs. Därför står det så.
const svarRubrik = (a: LiveArende, vem: string | null) => {
  const nar = a.besvarad ? ` ${dag(a.besvarad)}` : ''
  const av = vem ? ` av ${vem}` : ''
  return a.svarVia === 'epost' ? `Svaret skrevs som mejl${nar}${av}` : `Besvarat ${VIA[a.svarVia ?? 'brev']}${nar}${av}`
}

// De första 30 dagarna i läsläget går det fortfarande att svara medlemmarna, men inte att lägga upp något nytt.
function Arenden({ mig, foreningId, foreningNamn, farSvara, farSkriva }: { mig: Mig; foreningId: string; foreningNamn: string; farSvara: boolean; farSkriva: boolean }) {
  const { ga, meddela, meddelaFel } = useApp()
  const [svarar, setSvarar] = useState<string | null>(null)
  const [loggar, setLoggar] = useState<string | null>(null)
  const [bestaller, setBestaller] = useState<string | null>(null)
  const [namn, setNamn] = useState<Record<string, string>>({})
  const [arenden, setArenden] = useState<LiveArende[] | null>(null)
  const [nyckel, setNyckel] = useState<string | null>(null)
  const [fel, setFel] = useState('')
  const [klara, setKlara] = useState<Set<string>>(new Set())
  // Kom man hit från Sök står ärendets nummer redan i sökfältet.
  const [avslutade, setAvslutade] = useState<LiveArende[] | null>(null)
  const oppet = (ord: string) => !!arenden?.some((a) => traffar(a, ord))
  const [rubrik, setRubrik] = useState('')
  const franSok = useHitta('arenden', rubrik, rubrik !== '')
  const [sok, setSok] = useState(franSok)
  const [handelser, setHandelser] = useState<Handelse[]>([])
  const [dokument, setDokument] = useState<Dok[]>([])
  const [ansokningar, setAnsokningar] = useState<Ansokan[]>([])
  const [lagger, setLagger] = useState(false)
  const [trad, setTrad] = useState<Arendemeddelande[]>([])
  const [skriver, setSkriver] = useState<string | null>(null)
  const [nyLank, setNyLank] = useState<{ id: string; lank: string } | null>(null)
  const [tappat, setTappat] = useState<string | null>(null)
  // En stor förening kan ha hundratals öppna ärenden. Filtren och sidorna gör listan hanterbar.
  const [bara, setBara] = useState<'alla' | 'vantar' | 'mina'>('alla')
  const [ledamoter, setLedamoter] = useState<Ledamot[]>([])
  const [ansvar, setAnsvar] = useState<{ id: string; person: string } | null>(null)
  const [kategori, setKategori] = useState('')
  const [antal, setAntal] = useState(25)
  const vem = (id: string | null) => (id ? (id === mig.personId ? mig.namn : namn[id] ?? 'en ledamot') : 'en tidigare ledamot')
  const timers = useRef(new Map<string, number>())

  const [version, setVersion] = useVersion()
  useEffect(() => {
    let borta = false
    Promise.all([hamtaArenden(foreningId), hamtaFormularNyckel(foreningId), hamtaHandelser(foreningId).catch(() => [] as Handelse[]), hamtaDokument(foreningId).catch(() => [] as Dok[]), hamtaAnsokningar(foreningId).catch(() => [] as Ansokan[]), hamtaStyrelsen(foreningId).catch(() => [] as Ledamot[])])
      .then(async ([a, k, h, d, ans, led]) => {
        const t = await hamtaTradar(a)
        const n = await hamtaNamn([...new Set([...a.flatMap((x) => [x.besvaradAv, x.ansvarigId]), ...h.map((x) => x.av), ...t.map((x) => x.personId)].filter((x): x is string => !!x))]).catch(() => ({}))
        if (!borta) { setArenden(a); setNyckel(k); setHandelser(h); setDokument(d); setAnsokningar(ans); setLedamoter(led); setTrad(t); setNamn((m) => ({ ...m, ...n })); setFel('') }
      })
      .catch((e) => { if (!borta) setFel(felText(e)) })
    return () => { borta = true }
  }, [foreningId, version])

  const avsluta = (a: LiveArende) => {
    setKlara((k) => new Set(k).add(a.id))
    const timer = skjutUpp(async () => {
      timers.current.delete(a.id)
      try { await avslutaArende(a.id) } catch (e) { meddelaFel(`Ärendet kunde inte avslutas. ${felText(e)}`) }
      setKlara((k) => { const n = new Set(k); n.delete(a.id); return n })
      setVersion((v) => v + 1)
    })
    timers.current.set(a.id, timer)
    meddela(`Ärendet är klart och sparas om ${angraTid()}. Du hittar det sedan under Avslutade ärenden.`, () => {
      const t = timers.current.get(a.id)
      if (t === undefined) { meddela('Det var redan sparat och kan inte ångras här.'); return false }
      avbrytUppskjutet(t); timers.current.delete(a.id)
      setKlara((k) => { const n = new Set(k); n.delete(a.id); return n })
    })
  }

  const kopiera = async () => {
    if (!nyckel) return
    try { await navigator.clipboard.writeText(boendeLank(nyckel)); meddela('Länken är kopierad. Klistra in den i nästa utskick.') }
    catch { meddela('Det gick inte att kopiera. Markera länken och kopiera den själv.') }
  }
  const oppnaIgen = async (a: LiveArende) => {
    try { await oppnaArende(a.id); meddela(`Ärende ${arendeNr(a.id)} är öppet igen och står bland de andra ärendena.`); setVersion((v) => v + 1); visaAvslutade() }
    catch (e) { meddelaFel(`Ärendet öppnades inte. ${felText(e)}`) }
  }
  const sparaAnsvar = async (e: React.FormEvent, a: LiveArende) => {
    e.preventDefault()
    if (!ansvar) return
    try {
      await taHandOmArende(a.id, ansvar.person || null)
      meddela(!ansvar.person ? `Ingen särskild tar hand om ärende ${arendeNr(a.id)}.` : ansvar.person === mig.personId ? `Du tar hand om ärende ${arendeNr(a.id)}.` : `${tarHand.find(([id]) => id === ansvar.person)?.[1] ?? 'Ledamoten'} tar hand om ärende ${arendeNr(a.id)} och ser det på Idag.`)
      setAnsvar(null); setVersion((v) => v + 1)
    } catch (err) { meddelaFel(`Det sparades inte. ${felText(err)}`) }
  }
  const [byterLank, setByterLank] = useState(false)
  const bytLank = async () => {
    try {
      setNyckel(await nyFormularNyckel(foreningId))
      setByterLank(false)
      meddela('Formuläret har fått en ny länk. Den gamla länken och QR-koden fungerar inte längre. Skriv ut ett nytt anslag.')
    } catch (e) { meddelaFel(`Länken byttes inte. ${felText(e)}`) }
  }
  const geLank = async (a: LiveArende) => {
    try { setNyLank({ id: a.id, lank: arendeLank(await nyMedlemslank(a.id)) }); setTappat(null); setVersion((v) => v + 1) }
    catch (e) { meddelaFel(`Länken skapades inte. ${felText(e)}`) }
  }
  const [visarAvslutade, setVisarAvslutade] = useState(false)
  const vantarAntal = arenden?.filter((a) => a.vantar).length ?? 0
  const kategorier = [...new Set((arenden ?? []).map((a) => a.kategori))]
  const minaAntal = arenden?.filter((a) => a.ansvarigId === mig.personId).length ?? 0
  const tarHand = [...new Map(ledamoter.filter((l) => STYRELSEROLLER.includes(l.roll)).map((l) => [l.personId, l.namn])).entries()]
  const synliga = (arenden ?? []).filter((a) => traffar(a, sok) && (bara === 'alla' || (bara === 'mina' ? a.ansvarigId === mig.personId : a.vantar)) && (!kategori || a.kategori === kategori))
  const [finnsAvslutade, setFinnsAvslutade] = useState(false)
  useEffect(() => {
    let slut = false
    void finnsAvslutat('arenden', foreningId).then((v) => { if (!slut) setFinnsAvslutade(v) })
    return () => { slut = true }
  }, [foreningId, arenden])
  const visaAvslutade = () => {
    setVisarAvslutade(true)
    hamtaAvslutadeArenden(foreningId).then(async (a) => {
      const t = await hamtaTradar(a)
      const n = await hamtaNamn([...new Set([...a.map((x) => x.besvaradAv), ...t.map((x) => x.personId)].filter((x): x is string => !!x))]).catch(() => ({}))
      setNamn((m) => ({ ...m, ...n })); setTrad((g) => [...g.filter((x) => !t.some((y) => y.id === x.id)), ...t]); setAvslutade(a)
    }, (e) => { setVisarAvslutade(false); meddelaFel(`De avslutade ärendena kunde inte visas. ${felText(e)}`) })
  }

  // Är ärendet man sökte avslutat öppnas de avslutade direkt.
  useEffect(() => {
    if (!franSok || !arenden || rubrik) return
    if (oppet(franSok)) setRubrik('arende-lista')
    else if (avslutade) setRubrik('avslutade')
    else if (finnsAvslutade && !visarAvslutade) visaAvslutade()
  }, [arenden, avslutade, finnsAvslutade]) // eslint-disable-line react-hooks/exhaustive-deps
  const klaraSyns = (avslutade ?? []).filter((a) => traffar(a, sok))
  const klaraLista = useFler(klaraSyns.length)

  return (
    <div>
      <Sidhuvud titel="Ärenden från medlemmarna"
        ingress="Det äldsta står först."
        forklaring={<>
          <p>Det här har kommit in via formuläret på anslagstavlan, eller lagts upp av styrelsen. Svara medlemmen och markera ärendet som klart när det är löst.</p>
          <p>Den som skrev i formuläret fick en egen länk till ärendet. Det ni skriver till medlemmen i Styrsam läser medlemmen där, och medlemmen kan svara. Medlemmen ser att det kommer från styrelsen, inte vem av er som skrev. Har medlemmen bett om mejl skickar Styrsam ett kort mejl med länken, aldrig själva texten. Svarar ni med e-post öppnas den i ditt eget mejlprogram, och ett brev skrivs ut.</p>
          <p>Är något trasigt väljer ni Beställ hjälp. Styrsam skriver ett färdigt mejl till hissfirman, låssmeden eller förvaltaren, med ärendets nummer som ska stå på fakturan. Ni skickar det själva.</p>
          <p>I händelseloggen skriver styrelsen vad som sägs och görs, dag för dag. En rad går inte att ändra i efterhand, så loggen visar vad styrelsen har gjort om ett ärende drar ut på tiden. Styrsam ger inga juridiska råd.</p>
        </>} />
      {!farSkriva && farSvara && <p className="mb-6 text-muted">Styrsam är i läsläge. Ni kan svara medlemmarna och avsluta ärenden i 30 dagar från att läsläget började, men inte lägga upp nya.</p>}
      {farSkriva && (lagger
        ? <NyttArende foreningId={foreningId} klar={(text) => { setLagger(false); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
        : <div className="mb-6"><Knapp onClick={() => setLagger(true)}>Lägg upp ett ärende själv</Knapp></div>)}
      {fel && <Kort ton="varning"><p className="font-bold">{fel}</p></Kort>}
      {!arenden && !fel && <Skelett rader={3} />}
      {arenden && arenden.length === 0 && (
        <Kort ton="klar"><p className="flex items-center gap-2 font-bold text-ok"><Ikon namn="klar" className="size-5" />Inga ärenden väntar</p></Kort>
      )}
      {arenden && (arenden.length > 0 || visarAvslutade) && (
        <div className="mb-6 max-w-md">
          <Falt etikett="Sök ärende" hjalp="Ärendenummer, lägenhet eller namn. Numret står i medlemmens kvitto.">
            <input type="search" value={sok} onChange={(e) => setSok(e.target.value)} autoComplete="off" maxLength={60} className={inmatning} />
          </Falt>
          {sok.trim() && arenden.filter((a) => traffar(a, sok)).length === 0 && <p className="mt-2 text-muted">Inget öppet ärende stämmer med sökningen.{klaraSyns.length > 0 && visarAvslutade ? ' Det finns bland de avslutade, längre ned.' : visarAvslutade ? '' : ' Det kan finnas bland de avslutade.'}</p>}
        </div>
      )}
      {arenden && (arenden.length > 10 || (minaAntal > 0 && minaAntal < arenden.length)) && (
        <div className="mb-6 flex flex-wrap items-end gap-x-6 gap-y-4">
          <fieldset>
            <legend className="mb-2 font-bold">Visa</legend>
            <div className="flex flex-wrap gap-2">
              {([['alla', `Alla öppna, ${arenden.length}`], ['vantar', `Väntar på svar, ${vantarAntal}`], ...(minaAntal || bara === 'mina' ? [['mina', `Mina, ${minaAntal}`] as const] : [])] as const).map(([v, text]) => (
                <label key={v} className={`flex min-h-13 cursor-pointer items-center gap-2 rounded-knapp border px-4 ${bara === v ? 'border-ink bg-card font-bold' : 'border-kontroll bg-card'}`}>
                  <input type="radio" name="bara" checked={bara === v} onChange={() => { setBara(v); setAntal(25) }} className="size-5 accent-[var(--c-ink)]" />{text}
                </label>
              ))}
            </div>
          </fieldset>
          {kategorier.length > 1 && (
            <div className="min-w-[12rem]">
              <label htmlFor="arende-kategori" className="mb-2 block font-bold">Sort</label>
              <select id="arende-kategori" value={kategori} onChange={(e) => { setKategori(e.target.value); setAntal(25) }} className={inmatning}>
                <option value="">Alla sorter</option>
                {kategorier.map((k) => <option key={k} value={k}>{KATEGORI[k] ?? 'Meddelande'}</option>)}
              </select>
            </div>
          )}
        </div>
      )}
      {arenden && arenden.length >= ARENDEN_TAK && <p className="mb-4 text-muted">Här visas de {ARENDEN_TAK} äldsta öppna ärendena. Avsluta det som är klart, eller sök efter ett ärendenummer.</p>}
      {arenden && arenden.length > 0 && (
        <ul className="ark" id="arende-lista">
          {synliga.slice(0, antal).map((a) => {
            const traden = trad.filter((m) => m.arendeId === a.id)
            const senastFranMedlem = [...traden].reverse().find((m) => m.fran === 'medlem')
            // Ett ärende om andrahand, ombyggnad eller överlåtelse kan prövas som ansökan. Medan den prövas avslutas ärendet med beskedet.
            const ansokan = ansokningar.find((x) => x.arendeId === a.id), provasNu = !!ansokan && (vantarPaBeslut(ansokan) || utanBesked(ansokan))
            const kanSokas = !ansokan && !mig.forening?.samfallighet, brukarSokas = ['andrahand', 'renovering', 'overlatelse'].includes(a.kategori)
            // Hjälp beställs för det som är trasigt, inte för en ansökan. En felanmälan utan beställning visar knappen direkt.
            const jobb = bestallt(handelser.filter((h) => h.arendeId === a.id)), kanBestallas = !ansokan && !brukarSokas, bestallForst = a.kategori === 'felanmalan' && !jobb
            const bestall = () => { setBestaller(a.id); setSkriver(null); setSvarar(null) }
            const oppnaAnsokan = () => { visaAnsokan(ansokan?.id ?? a.id); ga('ansokningar') }
            return (
            <li key={a.id}>
              <p className="font-bold">{a.rubrik}</p>
              <p className="text-help text-muted">Ärende {arendeNr(a.id)}. {a.rubrik.toLowerCase().includes((KATEGORI[a.kategori] ?? '-').toLowerCase()) ? '' : `${KATEGORI[a.kategori] ?? 'Meddelande'}. `}{!a.besvarad ? vantat(a.skapad) : `Kom in ${dag(a.skapad)}`}</p>
              {a.vantar && a.besvarad && <p className="mt-1 font-bold">Medlemmen har skrivit igen{senastFranMedlem ? ` ${dag(senastFranMedlem.skapad)}` : ''} och väntar på svar</p>}
              {ansokan && <p className="mt-1 font-bold">{provasNu && !utanBesked(ansokan) ? 'Prövas som ansökan' : utanBesked(ansokan) ? `${statusText(ansokan)}, men beskedet är inte lämnat` : `Ansökan är ${gemen(statusText(ansokan))}`}</p>}
              {a.ansvarigId && <p className="mt-1 font-bold" data-test="tar-hand">{a.ansvarigId === mig.personId ? 'Du tar hand om det' : `${vem(a.ansvarigId)} tar hand om det`}</p>}
              {jobb && <p className="mt-1 font-bold" data-test="har-jobbet">{jobb.firma} har fått jobbet, {dag(jobb.datum)}</p>}
              {a.meddelande && <Meddelande text={a.meddelande} />}
              {(a.avsandare || a.kontakt) && (
                <p className="mt-2 text-help text-muted">
                  {a.avsandare}{a.avsandare && a.kontakt ? ', ' : ''}{a.kontakt
                    ? somEpost(a.kontakt) || somTelefon(a.kontakt)
                      ? <a className="py-3 font-bold text-ink underline underline-offset-4" href={somEpost(a.kontakt) ? `mailto:${somEpost(a.kontakt)}` : `tel:${a.kontakt.replace(/[^0-9+]/g, '')}`}>{a.kontakt}</a>
                      : <span className="break-all">{a.kontakt}</span>
                    : a.harLank ? '. Medlemmen läser svaret med sin länk.' : '. Svara med brev i brevlådan.'}
                </p>
              )}
              {traden.length > 0 && <Trad meddelanden={traden} namn={vem} />}
              {a.svar && a.svarVia !== 'styrsam' && (
                <div className="mt-4 max-w-prose rounded-card border border-line bg-bg p-4">
                  <p className="text-help font-bold">{svarRubrik(a, a.besvaradAv ? (a.besvaradAv === mig.personId ? 'dig' : namn[a.besvaradAv] ?? 'en ledamot') : null)}</p>
                  <p className="mt-2 whitespace-pre-line">{a.svar}</p>
                  {a.svarVia === 'brev' && (
                    <div className="mt-3"><Knapp variant="lank" onClick={() => { if (!skrivUtBrev(window.open('', '_blank'), foreningNamn, a, a.svar!)) meddela(POPUP_STOPP) }}>Skriv ut brevet igen</Knapp></div>
                  )}
                </div>
              )}
              {nyLank?.id === a.id && <NyLankRuta lank={nyLank.lank} a={a} foreningNamn={foreningNamn} klar={() => setNyLank(null)} meddela={meddela} />}
              {tappat === a.id && (
                <div className="mt-4 max-w-prose rounded-card border border-ink bg-card p-4">
                  <p>Medlemmen får en ny länk. Den gamla slutar fungera direkt, även länkar i mejl som redan skickats.</p>
                  <div className="mt-3 flex flex-wrap gap-3"><Knapp onClick={() => geLank(a)}>Ge en ny länk</Knapp><Knapp variant="lank" onClick={() => setTappat(null)}>Avbryt</Knapp></div>
                </div>
              )}
              {bestaller === a.id && farSkriva
                ? <Suspense fallback={<div className="mt-4"><Skelett rader={3} /></div>}><Bestall a={a} nr={arendeNr(a.id)} foreningId={foreningId} foreningNamn={foreningNamn} vem={mig.namn} klar={(text) => { setBestaller(null); if (text) { meddela(text); setVersion((v) => v + 1) } }} /></Suspense>
                : skriver === a.id && farSvara
                ? <SkrivTillMedlem a={a} foreningNamn={foreningNamn} tappat={() => { setSkriver(null); setTappat(a.id) }} klar={(text) => { setSkriver(null); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
                : svarar === a.id && farSvara
                ? <SvarMedlem a={a} mig={mig} foreningNamn={foreningNamn} klar={(text) => { setSvarar(null); if (text) { meddela(text); setVersion((v) => v + 1) } }} />
                : (
                  <div className="arendeval mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
                    {klara.has(a.id)
                      ? <Markning ton="klar"><Ikon namn="klar" className="size-4" />Klart</Markning>
                      : !farSvara ? null
                      : <>
                          {(ansokan || (kanSokas && brukarSokas && farSkriva)) && <Knapp onClick={oppnaAnsokan}>{ansokan ? 'Öppna ansökan' : 'Pröva som ansökan'}</Knapp>}
                          {farSkriva && kanBestallas && bestallForst && <Knapp onClick={bestall}>Beställ hjälp</Knapp>}
                          {a.harLank && <Knapp onClick={() => { setSkriver(a.id); setSvarar(null) }}>Skriv till medlemmen</Knapp>}
                          {!a.svar && !a.harLank && <Knapp onClick={() => { setSvarar(a.id); setSkriver(null) }}>Svara medlemmen</Knapp>}
                          {!provasNu && <Knapp onClick={() => avsluta(a)}>Markera som klart</Knapp>}
                          {/* Finns inget kvar att välja visas inte Mer. */ (farSkriva || !a.svar || !a.harLank) && <Mer om={`ärende ${arendeNr(a.id)}`}>
                            {farSkriva && <Knapp variant="lank" onClick={() => setAnsvar({ id: a.id, person: a.ansvarigId ?? mig.personId })}>Vem tar hand om det</Knapp>}
                            {farSkriva && kanSokas && !brukarSokas && <Knapp variant="lank" onClick={oppnaAnsokan}>Pröva som ansökan</Knapp>}
                            {farSkriva && kanBestallas && !bestallForst && <Knapp variant="lank" onClick={bestall}>{jobb ? 'Beställ hjälp igen' : 'Beställ hjälp'}</Knapp>}
                            {!a.svar && a.harLank && <Knapp variant="lank" onClick={() => { setSvarar(a.id); setSkriver(null) }}>Svara på annat sätt</Knapp>}
                            {!a.harLank && <Knapp variant="lank" onClick={() => geLank(a)}>Ge medlemmen en länk</Knapp>}
                            {farSkriva && !handelser.some((h) => h.arendeId === a.id) && <Knapp variant="lank" onClick={() => setLoggar(a.id)}>Skriv i händelseloggen<span className="sr-only"> för ärende {arendeNr(a.id)}</span></Knapp>}
                          </Mer>}
                        </>}
                  </div>
                )}
              {ansvar?.id === a.id && farSkriva && (
                <form onSubmit={(e) => sparaAnsvar(e, a)} className="mt-4 max-w-prose rounded-card border border-line bg-bg p-4" data-test="valj-ansvarig">
                  <Falt etikett="Vem tar hand om det" hjalp="Bara styrelsen ser det. Den som tar hand om ärendet ser det på Idag.">
                    <select className={inmatning} value={ansvar.person} onChange={(e) => setAnsvar({ id: a.id, person: e.target.value })}>
                      <option value="">Ingen särskild</option>
                      {tarHand.map(([id, n]) => <option key={id} value={id}>{id === mig.personId ? `${n}, du själv` : n}</option>)}
                    </select>
                  </Falt>
                  <div className="mt-4 flex flex-wrap items-center gap-4"><Knapp type="submit">Spara</Knapp><Knapp variant="lank" onClick={() => setAnsvar(null)}>Avbryt</Knapp></div>
                </form>
              )}
              <Handelselogg a={a} nr={arendeNr(a.id)} rader={handelser.filter((h) => h.arendeId === a.id)} dokument={dokument} namn={vem} foreningNamn={foreningNamn}
                farSkriva={farSkriva && !klara.has(a.id)} skriver={loggar === a.id} setSkriver={(v) => setLoggar(v ? a.id : null)} klar={(text) => { meddela(text); setVersion((v) => v + 1) }} />
            </li>
            )
          })}
        </ul>
      )}
      {arenden && arenden.length > 0 && synliga.length === 0 && !sok.trim() && <p className="text-muted">Inget öppet ärende stämmer med det ni valt att visa.</p>}
      {synliga.length > antal && (
        <div className="mt-6">
          <Knapp onClick={() => setAntal((n) => n + 25)}>Visa {Math.min(25, synliga.length - antal)} till</Knapp>
          <p className="mt-2 text-help text-muted">Visar {antal} av {synliga.length}.</p>
        </div>
      )}
      {finnsAvslutade && <section aria-labelledby="avslutade" className="mt-10">
        <h2 id="avslutade" className="text-h3">Avslutade ärenden</h2>
        {!visarAvslutade
          ? <div className="mt-3"><Knapp variant="lank" onClick={visaAvslutade}>Visa avslutade ärenden</Knapp></div>
          : !avslutade ? <Skelett rader={2} />
          : avslutade.length === 0 ? <p className="mt-2 text-muted">Inga avslutade ärenden. Avslutade ärenden raderas två år efter avslut.</p>
          : (
            <><p className="mt-2 text-muted">Avslutade ärenden raderas två år efter avslut.</p>
            <ul className="mt-3 ark">
              {klaraSyns.slice(0, klaraLista.visas).map((a) => (
                <li key={a.id}>
                  <p className="font-bold">{a.rubrik}</p>
                  <p className="text-help text-muted">Ärende {arendeNr(a.id)}. Kom in {dag(a.skapad)}{a.avsandare ? `, från ${a.avsandare}` : ''}</p>
                  {trad.some((m) => m.arendeId === a.id) ? (
                    <details className="mt-2">
                      <summary className="min-h-12 cursor-pointer py-2 font-bold">Det som skrevs med medlemmen i Styrsam</summary>
                      <Trad meddelanden={trad.filter((m) => m.arendeId === a.id)} namn={vem} />
                    </details>
                  ) : a.svar && (
                    <details className="mt-2">
                      <summary className="min-h-12 cursor-pointer py-2 font-bold">{svarRubrik(a, a.besvaradAv ? (a.besvaradAv === mig.personId ? 'dig' : namn[a.besvaradAv] ?? 'en ledamot') : null)}</summary>
                      <p className="max-w-prose whitespace-pre-line">{a.svar}</p>
                    </details>
                  )}
                  <Handelselogg a={a} nr={arendeNr(a.id)} rader={handelser.filter((h) => h.arendeId === a.id)} dokument={dokument} namn={vem} foreningNamn={foreningNamn}
                    farSkriva={false} klar={() => {}} />
                  {farSvara && <Knapp variant="lank" onClick={() => oppnaIgen(a)}>Öppna igen<span className="sr-only"> ärende {arendeNr(a.id)}</span></Knapp>}
                </li>
              ))}
            </ul>{klaraLista.knapp}{klaraSyns.length === 0 && <p className="text-muted">Inget avslutat ärende stämmer med sökningen.</p>}</>
          )}
      </section>}
      {nyckel && (
        <div className="mt-10 kort rounded-card border border-line bg-card p-5">
          <p className="font-bold">Sidan för de boende</p>
          <p className="mt-1 text-help text-muted">Där skriver de boende till styrelsen, utan att logga in, och läser nyheterna från styrelsen. Skriv ut anslaget med QR-koden och sätt upp det i trapphuset, eller kopiera länken till utskicken.</p>
          <details className="mt-2">
            <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline decoration-line decoration-2 underline-offset-4">Visa länken</summary>
            <p className="break-all text-help">{boendeLank(nyckel)}</p>
            <p className="mt-2 text-help text-muted">Länken direkt till formuläret, som på äldre anslag, fungerar också: <span className="break-all">{formularLank(nyckel)}</span></p>
          </details>
          <div className="mt-4 flex flex-wrap gap-3">
            <Knapp onClick={() => skrivUtAnslag(window.open('', '_blank'), foreningNamn, boendeLank(nyckel), foreningId).then((ok) => { if (!ok) meddela(POPUP_STOPP_ANSLAG) })}>Skriv ut anslag med QR-kod</Knapp>
            <DelaKnapp etikett="Dela länken" titel={`Sidan för de boende i ${foreningNamn}`} url={boendeLank(nyckel)} />
            <Knapp onClick={kopiera}>Kopiera länken</Knapp>
            <Knapp variant="lank" onClick={() => ga('nyheter')}>Skriv en nyhet till de boende</Knapp>
          </div>
          {farSkriva && arOrdinarie(mig.roll) && (byterLank ? (
            <div className="mt-5 border-t border-line pt-4">
              <p>Den gamla länken och QR-koden slutar fungera direkt, även anslag som redan sitter uppe. Gör det bara om länken har spridits där den inte ska.</p>
              <div className="mt-3 flex flex-wrap gap-3"><Knapp onClick={bytLank}>Byt länken nu</Knapp><Knapp variant="lank" onClick={() => setByterLank(false)}>Avbryt</Knapp></div>
            </div>
          ) : <div className="mt-3"><Knapp variant="lank" onClick={() => setByterLank(true)}>Byt länken</Knapp></div>)}
        </div>
      )}
    </div>
  )
}

// Det medlemmen och styrelsen har skrivit i Styrsam. Styrelsen ser vem av dem som skrev, medlemmen ser bara "Styrelsen".
function Trad({ meddelanden, namn }: { meddelanden: Arendemeddelande[]; namn: (id: string | null) => string }) {
  return (
    <ol className="mt-4 max-w-prose space-y-3" aria-label="Skrivet i Styrsam">
      {meddelanden.map((m) => (
        <li key={m.id} className={`rounded-card border p-4 ${m.fran === 'medlem' ? 'border-line bg-bg' : 'border-ink/40 bg-card'}`}>
          <p className="text-help"><span className="font-bold">{m.fran === 'medlem' ? 'Medlemmen' : `${namn(m.personId)}, för styrelsen`}</span>
            <span className="text-muted">, {dagOchTid(m.skapad)}</span></p>
          <p className="mt-2 whitespace-pre-line break-words">{m.text}</p>
        </li>
      ))}
    </ol>
  )
}

// Styrelsen skriver till medlemmen. Det syns på medlemmens egen sida, under namnet Styrelsen.
function SkrivTillMedlem({ a, foreningNamn, klar, tappat }: { a: LiveArende; foreningNamn: string; klar: (text: string) => void; tappat: () => void }) {
  const fornamn = a.avsandare?.trim().split(' ')[0]
  const tom = `Hej${fornamn ? ' ' + fornamn : ''}\n\n\n\nHälsningar\nStyrelsen i ${foreningNamn}`
  const [forra, setForra] = useState(() => hamtaUtkast<{ text: string }>(`till-medlem:${a.id}`))
  const [text, setText] = useState(forra?.text ?? tom)
  const skrivet = text.trim() !== tom.trim() && text !== ''
  const slang = useUtkast(`till-medlem:${a.id}`, { text }, skrivet)
  useOsparat(skrivet, slang)
  const [valdMall, setValdMall] = useState('')
  const [senaste, setSenaste] = useState('')
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const valjMall = (id: string) => {
    setValdMall(id)
    const m = SVARSMALLAR.find((x) => x.id === id)
    if (!m) return
    const ny = medMall(text === senaste ? tom : text, tom, m.text)
    setText(ny); setSenaste(ny)
  }
  const skicka = async (e: React.FormEvent) => {
    e.preventDefault()
    if (text.trim() === tom.trim() || text.trim().length < 2) { setFel('Skriv något till medlemmen.'); return }
    setFel(''); setSparar(true)
    try {
      await skrivTillMedlem(a.id, text)
      slang()
      klar(`Skickat till medlemmens sida.${a.mejlas ? ' Medlemmen har bett om mejl när styrelsen skriver.' : ''}`)
    } catch (err) { setFel(`Det skickades inte. ${felText(err)}`); setSparar(false) }
  }
  return (
    <form onSubmit={skicka} noValidate className="mt-4 max-w-prose space-y-5 kort rounded-card border border-ink bg-card p-5">
      {forra && <UtkastRad borjaOm={() => { slang(); setText(tom); setForra(null) }} />}
      <Falt etikett="Börja från ett färdigt svar" hjalp="Läs igenom texten och ändra den efter era stadgar innan ni skickar.">
        <select value={valdMall} onChange={(e) => valjMall(e.target.value)} className={inmatning} data-falt="svarsmall">
          <option value="">Välj ett färdigt svar</option>
          {SVARSMALLAR.map((m) => <option key={m.id} value={m.id}>{m.namn}</option>)}
        </select>
      </Falt>
      <Falt etikett="Till medlemmen" hjalp={`Medlemmen läser det med sin länk och ser att det kommer från styrelsen, inte vem som skrev. ${a.mejlas ? 'Medlemmen får ett kort mejl med länken, utan texten.' : 'Medlemmen har inte bett om mejl, så det syns när medlemmen öppnar länken.'}`}>
        <textarea required minLength={2} data-saknas={text.trim() === tom.trim()} value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} rows={8} className={inmatning} />
      </Falt>
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-4">
        <Knapp variant="primar" type="submit" disabled={sparar}>{sparar ? 'Skickar' : 'Skicka till medlemmen'}</Knapp>
        <Knapp variant="lank" onClick={() => klar('')}>Avbryt</Knapp>
      </div>
      <p className="border-t border-line pt-4 text-help text-muted">Har medlemmen tappat sin länk? <Knapp variant="lank" onClick={tappat}>Ge en ny länk</Knapp></p>
    </form>
  )
}

// Länken visas en gång. Styrelsen ger den till medlemmen, med e-post eller på papper.
function NyLankRuta({ lank, a, foreningNamn, klar, meddela }: { lank: string; a: LiveArende; foreningNamn: string; klar: () => void; meddela: (t: string) => void }) {
  const epost = somEpost(a.kontakt)
  const kopiera = async () => {
    try { await navigator.clipboard.writeText(lank); meddela('Länken är kopierad.') }
    catch { meddela('Det gick inte att kopiera. Markera länken och kopiera den själv.') }
  }
  const kropp = `Hej${a.avsandare ? ' ' + a.avsandare.trim().split(' ')[0] : ''}\n\nMed länken nedan ser du hur det går med ditt ärende ${arendeNr(a.id)} och kan skriva till styrelsen. Länken visar bara ditt ärende, så dela den inte.\n\n${lank}\n\nHälsningar\nStyrelsen i ${foreningNamn}`
  return (
    <div className="mt-4 max-w-prose rounded-card border border-ink bg-card p-5" role="status">
      <p className="font-bold">Länken till {a.avsandare ?? 'medlemmen'}</p>
      <p className="mt-1">Länken visas bara nu. Ge den till medlemmen, med e-post eller på ett papper i brevlådan. En tidigare länk fungerar inte längre.</p>
      <p className="mt-3 break-all rounded-card bg-bg p-3 text-help">{lank}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <DelaKnapp etikett="Dela länken" titel={`Ditt ärende ${arendeNr(a.id)}`} text={kropp} />
        <Knapp onClick={kopiera}>Kopiera länken</Knapp>
        {epost && <a className={NY_LANK + ' font-bold'} href={`mailto:${epost}?subject=${encodeURIComponent(`Ditt ärende ${arendeNr(a.id)}`)}&body=${encodeURIComponent(kropp)}`}>Mejla länken till {epost}</a>}
        <Knapp variant="lank" onClick={klar}>Klar</Knapp>
      </div>
    </div>
  )
}

// Svaret går med ledamotens egen e-post, i telefon eller som ett utskrivet brev. Styrsam sparar vad som svarades.
function SvarMedlem({ a, mig, foreningNamn, klar }: { a: LiveArende; mig: Mig; foreningNamn: string; klar: (text: string) => void }) {
  const epost = somEpost(a.kontakt)
  const telefon = epost ? null : somTelefon(a.kontakt)
  const satt: ('epost' | 'telefon' | 'brev')[] = [...(epost ? ['epost' as const] : []), ...(telefon ? ['telefon' as const] : []), 'brev']
  const [forra, setForra] = useState(() => hamtaUtkast<{ via: (typeof satt)[number]; text: string }>(`svar:${a.id}`))
  const [via, setVia] = useState(forra && satt.includes(forra.via) ? forra.via : satt[0])
  const fornamn = a.avsandare?.trim().split(' ')[0]
  const mall = (v: typeof via) => v === 'telefon' ? '' : `Hej${fornamn ? ' ' + fornamn : ''}\n\n\n\nHälsningar\n${mig.namn}\nStyrelsen i ${foreningNamn}`
  const [text, setText] = useState(forra?.text ?? mall(via))
  const skrivet = text.trim() !== mall(via).trim() && text.trim() !== ''
  const slang = useUtkast(`svar:${a.id}`, { via, text }, skrivet)
  useOsparat(skrivet, slang)
  // Byter man sätt innan man skrivit något följer mallen med. Det man skrivit själv rörs inte.
  const byt = (v: typeof via) => { if (text === mall(via) || !text.trim()) setText(mall(v)); setVia(v) }
  // Ett färdigt svar. Väljer man ett annat innan man ändrat något byts det, annars läggs det till före underskriften.
  const [valdMall, setValdMall] = useState('')
  const [senaste, setSenaste] = useState('')
  const valjMall = (id: string) => {
    setValdMall(id)
    const m = SVARSMALLAR.find((x) => x.id === id)
    if (!m) return
    const ny = medMall(text === senaste ? mall(via) : text, mall(via), m.text)
    setText(ny); setSenaste(ny)
  }
  const [fel, setFel] = useState('')
  const [sparar, setSparar] = useState(false)
  const VAL = { epost: `E-post till ${epost}`, telefon: `Telefon, ring ${telefon}`, brev: 'Brev i brevlådan' }

  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    if (text.trim().length < 2) { setFel(via === 'telefon' ? 'Skriv kort vad ni kom överens om.' : 'Skriv svaret till medlemmen.'); return }
    setFel(''); setSparar(true)
    const flik = via === 'brev' ? window.open('', '_blank') : null
    try {
      await svaraArende(a.id, text, via)
      slang()
    } catch (err) {
      flik?.close()
      setFel(`Svaret sparades inte. ${felText(err)}`)
      setSparar(false)
      return
    }
    if (via === 'epost' && epost) {
      // Långa svar får inte plats i en e-postlänk i alla program. Då kopieras svaret och klistras in.
      const kropp = encodeURIComponent(text.trim())
      const kort = kropp.length <= 1500
      let kopierat = false
      if (!kort) kopierat = await navigator.clipboard?.writeText(text.trim()).then(() => true, () => false) ?? false
      location.href = `mailto:${epost}?subject=${encodeURIComponent(`Svar från styrelsen: ${a.rubrik}`)}${kort ? `&body=${kropp}` : ''}`
      klar(kort ? 'Svaret är sparat, och e-posten öppnas med svaret ifyllt. Skicka det därifrån.'
        : kopierat ? 'Svaret är sparat och kopierat. Mejlprogrammet öppnas. Klistra in svaret där och skicka det.'
        : 'Svaret är sparat. E-posten öppnas. Svaret är för långt för att fyllas i, så kopiera det från ärendet och klistra in det.')
    } else if (via === 'brev') {
      klar(skrivUtBrev(flik, foreningNamn, a, text)
        ? 'Svaret är sparat. Skriv ut brevet och lägg det i medlemmens brevlåda.'
        : `Svaret är sparat. ${POPUP_STOPP}`)
    } else {
      klar('Samtalet är sparat, så att resten av styrelsen ser vad ni kom överens om.')
    }
  }

  return (
    <form onSubmit={spara} noValidate className="mt-4 max-w-prose space-y-5 kort rounded-card border border-ink bg-card p-5">
      {forra && <UtkastRad borjaOm={() => { slang(); setText(mall(via)); setForra(null) }} />}
      <fieldset>
        <legend className="mb-3 font-bold">Hur svaret når medlemmen</legend>
        <div className="space-y-2">
          {satt.map((v) => (
            <label key={v} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-card border bg-card px-4 py-2 ${via === v ? 'border-ink' : 'border-kontroll'}`}>
              <input type="radio" name={`via-${a.id}`} checked={via === v} onChange={() => byt(v)} className="size-5 shrink-0 accent-[var(--c-ink)]" />
              <span className="break-all">{VAL[v]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {via !== 'telefon' && (
        <Falt etikett="Börja från ett färdigt svar" hjalp="Läs igenom texten och ändra den efter era stadgar innan ni skickar.">
          <select value={valdMall} onChange={(e) => valjMall(e.target.value)} className={inmatning} data-falt="svarsmall">
            <option value="">Välj ett färdigt svar</option>
            {SVARSMALLAR.map((m) => <option key={m.id} value={m.id}>{m.namn}</option>)}
          </select>
        </Falt>
      )}
      <Falt etikett={via === 'telefon' ? 'Vad ni kom överens om' : 'Svaret'} hjalp={via === 'telefon' ? 'Ring först, skriv sedan några ord. Det syns för resten av styrelsen.' : 'Styrsam skickar inte svaret själv. Det sparas här så att resten av styrelsen ser det.'}>
        <textarea required minLength={2} value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} rows={via === 'telefon' ? 3 : 8} className={inmatning} />
      </Falt>
      <FelRad text={fel} />
      <div className="flex flex-wrap items-center gap-4">
        <Knapp variant="primar" type="submit" disabled={sparar}>
          {sparar ? 'Sparar' : via === 'epost' ? 'Spara och öppna e-posten' : via === 'brev' ? 'Spara och skriv ut brevet' : 'Spara samtalet'}
        </Knapp>
        <Knapp variant="lank" onClick={() => klar('')}>Avbryt</Knapp>
      </div>
    </form>
  )
}

const skydda = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

const POPUP_STOPP = 'Webbläsaren stoppade fönstret med brevet. Tillåt fönster från Styrsam och tryck Skriv ut brevet igen vid ärendet.'

// Ett enkelt brev i en egen flik, som skrivs ut direkt. Svarar false om webbläsaren inte öppnade fliken.
function skrivUtBrev(flik: Window | null, foreningNamn: string, a: LiveArende, text: string) {
  return skrivUtPapper(flik, pappersark({
    titel: `Brev till ${a.avsandare ?? 'medlem'}`, forening: foreningNamn, hoger: datumMedAr(lokalIdag()), extra: 'body{font-size:13pt}.till{margin-bottom:8mm}',
    kropp: `<p class="till"><strong>Till ${skydda(a.avsandare ?? 'medlemmen')}</strong><br>Angående: ${skydda(a.rubrik)}</p><p class="rader">${skydda(text.trim())}</p>`,
  }))
}

/* ---------------------------------------------------------------- styrelsen */


/* ---------------------------------------------------------------- att tacka ja */

// Den inbjudna skriver namn och e-post, får en kod och tackar ja. Kontot skapas bara för en giltig inbjudan.
export function LiveInbjudan({ nyckel, efterJa }: { nyckel: string; efterJa?: () => void }) {
  const giltigForm = /^[0-9a-f]{64}$/.test(nyckel)
  const [info, setInfo] = useState<{ forening: string; roll: string; giltigTill: string; inbjudenAv: string | null } | null | undefined>(giltigForm ? undefined : null)
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [harNamn, setHarNamn] = useState(false)
  const [vantar] = useState(() => hamtaVantar(nyckel))
  const [steg, setSteg] = useState<'uppgifter' | 'kod'>('uppgifter')
  const [namn, setNamn] = useState('')
  const [epost, setEpost] = useState(vantar?.epost ?? '')
  const [kod, setKod] = useState('')
  const [fel, setFel] = useState('')
  const [laddfel, setLaddfel] = useState('')
  const [arbetar, setArbetar] = useState(false)
  const [skickadIgen, setSkickadIgen] = useState(false)

  useEffect(() => {
    if (!giltigForm) return
    lasLankFranMejl()
      .then(async (lankfel) => {
        const [i, { data }] = await Promise.all([inbjudanInfo(nyckel), supabase.auth.getSession()])
        const mig = data.session ? await hamtaMig(data.session.user.id) : null
        let sparat = ''
        try { sparat = localStorage.getItem(NAMN_NYCKEL) ?? '' } catch { /* utan lagring skriver man namnet igen */ }
        if (!mig) setNamn(sparat)
        // Koden är redan på väg, och appen har startat om medan den hämtades. Då fortsätter man vid koden.
        if (vantar && sparat && !lankfel && !data.session) setSteg('kod')
        setFel(lankfel); setHarNamn(!!mig); setSession(data.session); setInfo(i)
      })
      .catch((e) => setLaddfel(felText(e)))
  }, [nyckel, giltigForm, vantar])

  const tillbaka = location.origin + location.pathname + location.search
  const klar = () => {
    slangVantar()
    try { localStorage.removeItem(NAMN_NYCKEL) } catch { /* inget att städa */ }
    if (efterJa) { efterJa(); return }
    location.replace(location.pathname + '#idag')
  }
  // Den som redan är med i en annan förening ska hamna i den nya efter sitt ja, inte i den som visades sist.
  const mina = async () => {
    const { data } = await supabase.auth.getSession()
    return data.session ? (await hamtaMig(data.session.user.id).catch(() => null))?.foreningar ?? [] : []
  }
  const fortsatt = async (namnet: string | null) => {
    const fore = (await mina()).map((f) => f.id)
    await tackaJa(nyckel, namnet)
    const ny = (await mina()).find((f) => !fore.includes(f.id))
    if (ny) sparaValdForening(ny.id)
    klar()
  }

  const skickaKod = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!namn.trim()) { setFel('Skriv ditt namn så som det ska stå i styrelselistan.'); return }
    setFel(''); setArbetar(true)
    try {
      await forberedKonto(nyckel, epost.trim())
      try { localStorage.setItem(NAMN_NYCKEL, namn.trim()) } catch { /* namnet frågas igen om länken i mejlet används */ }
      const { error } = await supabase.auth.signInWithOtp({ email: epost.trim(), options: { shouldCreateUser: false, emailRedirectTo: tillbaka } })
      if (error) throw new Fel('Styrsam kunde inte skicka en kod till den adressen just nu. Vänta en stund och försök igen.')
      sparaVantar(epost.trim(), nyckel)
      setSteg('kod')
    } catch (err) { setFel(felText(err)) }
    setArbetar(false)
  }
  const loggaIn = async (e: React.FormEvent) => {
    e.preventDefault()
    setFel(''); setArbetar(true)
    const { error } = await supabase.auth.verifyOtp({ email: epost.trim(), token: kod.replace(/\s/g, ''), type: 'email' })
    if (error) { setArbetar(false); setFel(kodfel(error)); return }
    try { await fortsatt(namn.trim()) } catch (err) {
      // Koden var rätt och är förbrukad. Personen är inloggad, så resten görs utan en ny kod.
      setFel(felText(err)); setArbetar(false)
      const { data } = await supabase.auth.getSession()
      if (data.session) { setHarNamn(!!(await hamtaMig(data.session.user.id).catch(() => null))); setSession(data.session) }
    }
  }
  const nyKod = async () => {
    setFel(''); setKod('')
    const { error } = await supabase.auth.signInWithOtp({ email: epost.trim(), options: { shouldCreateUser: false, emailRedirectTo: tillbaka } })
    setFel(error ? 'Styrsam kunde inte skicka ett nytt mejl just nu. Vänta en minut och försök igen.' : '')
    if (!error) setSkickadIgen(true)
  }
  const tackaJaInloggad = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!harNamn && !namn.trim()) { setFel('Skriv ditt namn så som det ska stå i styrelselistan.'); return }
    setFel(''); setArbetar(true)
    try { await fortsatt(harNamn ? null : namn.trim()) } catch (err) { setFel(felText(err)); setArbetar(false) }
  }

  if (laddfel) return <Ram><Sidhuvud titel="Inbjudan kunde inte öppnas" ingress={laddfel} /></Ram>
  if (info === null) {
    return (
      <Ram>
        <Sidhuvud titel="Inbjudan gäller inte längre" ingress="Har du redan tackat ja är allt klart. Då loggar du in som vanligt, med samma e-postadress. Annars har länken gått ut efter 14 dagar eller dragits tillbaka. Be den som bjöd in dig om en ny." />
        <Knapp variant="primar" onClick={() => { if (efterJa) efterJa(); else location.replace(location.pathname + (session ? '#idag' : '#logga-in')) }}>{session ? 'Öppna Styrsam' : 'Logga in i Styrsam'}</Knapp>
      </Ram>
    )
  }
  if (info === undefined || session === undefined) return <Ram><Skelett rader={3} /></Ram>

  const falt = 'mt-2 min-h-12 w-full rounded-[8px] border-2 border-kontroll bg-card px-4 text-body'
  const felrad = fel && <p role="alert" className="mt-5 flex items-start gap-2 font-bold text-err"><Ikon namn="varning" className="mt-0.5 size-5 shrink-0" />{fel}</p>
  const namnfalt = (
    <label className="block">
      <span className="block font-bold">Ditt namn</span>
      <input required autoComplete="name" maxLength={100} value={namn} onChange={(e) => setNamn(e.target.value)} className={falt} />
    </label>
  )

  return (
    <Ram>
      <div className="porten mx-auto" data-test="inbjudan">
      <div className="porten-kort overflow-hidden rounded-card border border-line bg-card px-5 pb-7 pt-6 sm:px-8 sm:pb-9 sm:pt-8">
        <div aria-hidden="true" className="kvallshus -mx-5 -mt-6 mb-6 sm:-mx-8 sm:-mt-8"><img src={styrelserum} alt="" width={1440} height={678} /></div>
        <Sidhuvud titel={`Välkommen till styrelsen i ${info.forening}`}
          ingress={`${info.inbjudenAv ? `${info.inbjudenAv} har bjudit in dig` : 'Du är inbjuden'} som ${rollnamn(info.roll).toLowerCase()}. Inbjudan gäller till ${dag(info.giltigTill)}.`} />
        <p className="-mt-4 mb-8 text-muted">Styrsam samlar styrelsens arbete på ett ställe: fakturor att attestera, frågor från medlemmarna, dokument och beslut.</p>
        {session ? (
          <form onSubmit={tackaJaInloggad} className="space-y-5">
            <p>Du är inloggad som <span className="font-bold">{session.user.email}</span>. När du tackar ja ser du föreningen direkt.</p>
            {!harNamn && namnfalt}
            <Knapp variant="primar" type="submit" full disabled={arbetar}>{arbetar ? 'Tackar ja' : 'Tacka ja'}</Knapp>
            <Knapp variant="lank" onClick={() => loggaUtHar().then(() => location.reload())}>Det är inte jag. Logga ut</Knapp>
          </form>
        ) : steg === 'uppgifter' ? (
          <form onSubmit={skickaKod} className="space-y-5">
            {namnfalt}
            <label className="block">
              <span className="block font-bold">E-postadress</span>
              <input type="email" required autoComplete="email" value={epost} onChange={(e) => setEpost(e.target.value)} className={falt} />
              <span className="mt-2 block text-help text-muted">Du får ett mejl med en kod eller en länk. Kontrollera adressen noga: inbjudan låses till den, och det är den du loggar in med.</span>
            </label>
            <Knapp variant="primar" type="submit" full disabled={arbetar}>{arbetar ? 'Skickar koden' : 'Skicka koden'}</Knapp>
          </form>
        ) : (
          <form onSubmit={loggaIn} className="space-y-5">
            <p role="status">{skickadIgen ? 'Ett nytt mejl är skickat' : 'Mejlet är skickat'} till {epost.trim()}. Står det en kod i mejlet skriver du den här. Står det en länk klickar du på den och tackar ja på sidan som öppnas. Båda gäller i en timme.</p>
            <label className="block">
              <span className="block font-bold">Koden från mejlet</span>
              <input inputMode="numeric" autoComplete="one-time-code" required value={kod} onChange={(e) => setKod(e.target.value)}
                className={falt + ' tracking-[0.3em] tabular-nums'} />
            </label>
            <Knapp variant="primar" type="submit" full disabled={arbetar}>{arbetar ? 'Tackar ja' : 'Tacka ja'}</Knapp>
            <div className="flex flex-wrap gap-x-6">
              <Knapp variant="lank" onClick={nyKod}>Skicka ett nytt mejl</Knapp>
              <Knapp variant="lank" onClick={() => { setSteg('uppgifter'); setKod(''); setFel(''); setSkickadIgen(false); slangVantar() }}>Ändra namnet eller adressen</Knapp>
            </div>
          </form>
        )}
        {felrad}
        <div className="mt-8"><Etikett>Har du inte väntat dig den här inbjudan kan du låta bli att svara. Den slutar gälla av sig själv.</Etikett></div>
      </div>
      </div>
    </Ram>
  )
}
