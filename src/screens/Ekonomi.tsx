import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { andelAvAret, attestgrans, bankgiroKontroller, bankgiroLarm, budget, fakturor, kr, type Faktura } from '../data'
import { Etikett, Ikon, Knapp, Kort, Lankkort, Markning, Sidhuvud, useApp } from '../ui'
import { Raknare } from '../prototypdelar'
import { Lage } from '../Shell'
import { t } from '../motion'

export function Ekonomi() {
  const { ga, meddela } = useApp()
  const lugn = useReducedMotion()
  const [larm, setLarm] = useState<'oppet' | 'kontrollerat' | 'misstankt'>('oppet')
  const [attesterade, setAttesterade] = useState<string[]>([])
  const totB = budget.reduce((s, p) => s + p.budget, 0)
  const totU = budget.reduce((s, p) => s + p.utfall, 0)
  const max = Math.max(...budget.map((p) => Math.max(p.budget, p.utfall)))

  // Över gränsen, eller första betalningen till ett nyss kontrollerat bankgiro, krävs två attester.
  const tvaKravs = (f: Faktura) => f.belopp > attestgrans || (f.larm && larm === 'kontrollerat')
  const attestera = (f: Faktura) => {
    setAttesterade((a) => [...a, f.id])
    const text = f.attesterat
      ? `Fakturan från ${f.leverantor} är attesterad av ${f.attesterat} och dig. Förvaltaren betalar den ${f.forfaller}.`
      : tvaKravs(f)
        ? `Din attest är sparad. Fakturan från ${f.leverantor} går till en ledamot till, eftersom bankgirot är nytt.`
        : `Fakturan från ${f.leverantor} är attesterad. Förvaltaren betalar den ${f.forfaller}.`
    meddela(text, () => setAttesterade((a) => a.filter((x) => x !== f.id)))
  }

  return (
    <div>
      <Sidhuvud titel="Ekonomi" ingress="Fakturor att attestera och larm från Bedrägerivakten. Styrsam flyttar aldrig pengar." />

      <AnimatePresence mode="wait">
        {larm === 'oppet' && (
          <motion.section key="larm" exit={{ opacity: 0 }} transition={t('normal')} aria-labelledby="larm-titel" className="mb-8 rounded-card border border-err/60 bg-card p-5 sm:p-6">
            <div className="flex flex-wrap gap-2"><Markning ton="varning"><Ikon namn="varning" className="size-4" />Bedrägerivakten</Markning><Lage finns /></div>
            <h2 id="larm-titel" className="mt-3 text-h3">{bankgiroLarm.leverantor} har nytt bankgiro</h2>
            <dl className="mt-4 grid gap-x-6 gap-y-1 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-y-2">
              <dt className="text-muted">På senaste fakturan</dt><dd className="mb-2 whitespace-nowrap font-bold tabular-nums text-err sm:mb-0">{bankgiroLarm.nytt}</dd>
              <dt className="text-muted">Tidigare</dt><dd className="mb-2 whitespace-nowrap tabular-nums sm:mb-0">{bankgiroLarm.gammalt}</dd>
              <dt className="text-muted">Historik</dt><dd>{bankgiroLarm.sedan}</dd>
            </dl>
            <div className="mt-5 border-t border-line pt-4">
              <div className="flex flex-wrap items-center gap-2"><p className="font-bold">Det här ska Styrsam kunna kontrollera</p><Lage /></div>
              <ul className="mt-2 space-y-2">
                {bankgiroKontroller.map((k) => (
                  <li key={k.kalla} className="flex items-start gap-2">
                    <Ikon namn={k.resultat === 'stammer' ? 'klar' : 'varning'} className={`mt-0.5 size-5 shrink-0 ${k.resultat === 'stammer' ? 'text-ok' : 'text-err'}`} />
                    <span><span className="font-bold">{k.kalla}:</span> {k.text}</span>
                  </li>
                ))}
              </ul>
            </div>
            <p className="mt-4">Ring {bankgiroLarm.leverantor} på telefonnumret i avtalet, inte numret på fakturan, och fråga om de bytt bankgiro. Fakturan går inte att attestera förrän någon har ringt.</p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <Knapp variant="primar" onClick={() => { setLarm('kontrollerat'); meddela('Bankgirot är markerat som kontrollerat av dig. Det sparas i loggen.', () => setLarm('oppet')) }}>Jag har ringt och det stämmer</Knapp>
              <Knapp variant="fara" onClick={() => { setLarm('misstankt'); meddela('Fakturan är stoppad. Ett utkast till mejl till förvaltaren ligger klart. Du skickar det.', () => setLarm('oppet')) }}>Det stämmer inte</Knapp>
            </div>
          </motion.section>
        )}
        {larm !== 'oppet' && (
          <motion.div key="lugnt" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t('normal')} className="mb-8">
            <Kort ton={larm === 'kontrollerat' ? 'klar' : 'varning'}>
              <p className={`flex items-center gap-2 font-bold ${larm === 'kontrollerat' ? 'text-ok' : 'text-err'}`}>
                <Ikon namn={larm === 'kontrollerat' ? 'klar' : 'varning'} className="size-5" />
                {larm === 'kontrollerat' ? 'Bankgirot är kontrollerat' : 'Fakturan från Lyftkraft Hiss AB är stoppad'}
              </p>
              <p className="mt-1 text-muted">{larm === 'kontrollerat' ? 'Fakturan kan nu attesteras. Första betalningen till det nya bankgirot kräver två attester.' : 'Nästa steg: skicka mejlet till förvaltaren. Fundera på att göra en polisanmälan.'}</p>
            </Kort>
          </motion.div>
        )}
      </AnimatePresence>

      <section aria-labelledby="attest">
        <div className="flex flex-wrap items-center gap-3"><h2 id="attest" className="text-h3">Att attestera</h2><Lage finns /></div>
        <p className="mt-1 text-muted">Upp till {kr(attestgrans)} räcker en attest. Över det, och första gången till ett nytt bankgiro, krävs två olika ledamöter.</p>
        <ul className="mt-4 border-t border-line">
          {fakturor.map((f) => {
            const klar = attesterade.includes(f.id)
            const last = f.larm && larm !== 'kontrollerat'
            const vantar = klar && tvaKravs(f) && !f.attesterat
            return (
              <li key={f.id} className="border-b border-line py-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <span className="sm:min-w-40 sm:flex-1">
                    <span className="block font-bold">{f.leverantor}</span>
                    <span className="text-help text-muted">Förfaller {f.forfaller}</span>
                  </span>
                  <span className="flex flex-wrap items-center justify-between gap-3 sm:contents">
                  <span className="font-serif text-h4 font-semibold tabular-nums">{kr(f.belopp)}</span>
                  {vantar ? <Markning ton="mässing">Väntar på en attest till</Markning>
                    : klar ? <Markning ton="klar"><Ikon namn="klar" className="size-4" />Attesterad</Markning>
                    : last ? <Markning ton="varning">Kontrollera bankgirot först</Markning>
                    : <Knapp onClick={() => attestera(f)}>Attestera</Knapp>}
                  </span>
                </div>
                <p className="mt-2 flex items-start gap-2 text-help">
                  <Ikon namn={last ? 'varning' : 'klar'} className={`mt-0.5 size-4 shrink-0 ${last ? 'text-err' : 'text-ok'}`} />
                  <span className="min-w-0 flex-1">{f.kontroll}</span>
                </p>
                {f.attesterat && !klar && <p className="mt-1 pl-6 text-help text-muted">Över {kr(attestgrans)}. {f.attesterat} har attesterat, din attest är den andra.</p>}
              </li>
            )
          })}
        </ul>
        <div className="mt-4"><Etikett>Attesten görs i Styrsam. Fakturor på papper kan läggas in för hand med ett foto. Betalningen gör ni eller förvaltaren i banken, som vanligt. Styrsam har aldrig behörighet till föreningens konto.</Etikett></div>
      </section>

      <section className="mt-12" aria-labelledby="budget">
        <div className="flex flex-wrap items-center gap-3"><h2 id="budget" className="text-h3">Budget och utfall 2026</h2><Lage /></div>
        <p className="mt-1 text-muted">Inläst från förvaltarens rapport 30 november.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-card border border-line bg-card p-5 sm:p-6">
            <Etikett>Kostnader januari–november</Etikett>
            <p className="mt-1 font-serif text-h2 font-semibold"><Raknare varde={totU} format={(n) => kr(Math.round(n))} /></p>
          </div>
          <div className="rounded-card border border-line bg-card p-5 sm:p-6">
            <Etikett>Andel av helårsbudgeten</Etikett>
            <p className="mt-1 font-serif text-h2 font-semibold"><Raknare varde={(totU / totB) * 100} format={(n) => `${Math.round(n)} %`} /></p>
            <p className="text-help text-muted">Efter elva månader väntas cirka {Math.round(andelAvAret * 100)} %.</p>
          </div>
        </div>
        <ul className="mt-6 space-y-5" aria-label="Utfall per post">
          {budget.map((p) => {
            const andel = p.utfall / p.budget
            const over = !p.arsvis && andel > andelAvAret + 0.05
            return (
              <li key={p.namn}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="font-bold">{p.namn}</span>
                  <span className="tabular-nums text-muted">{kr(p.utfall)} av {kr(p.budget)}</span>
                </div>
                <div className="relative mt-2 h-3 rounded-knapp bg-line" aria-hidden="true">
                  <motion.div className={`h-full rounded-knapp ${over ? 'bg-err' : 'bg-ok'}`} initial={lugn ? false : { width: 0 }} animate={{ width: `${Math.min(100, (p.utfall / max) * 100)}%` }} transition={t('lugn', { delay: 0.2 })} />
                  <span className="absolute -top-1 h-5 w-0.5 bg-ink" style={{ left: `min(${(p.budget / max) * 100}%, calc(100% - 2px))` }} />
                </div>
                {over && <p className="mt-1 text-help text-err">{Math.round(andel * 100)} % av budgeten redan använt</p>}
                {p.arsvis && <p className="mt-1 text-help text-muted">Betalas en gång om året</p>}
              </li>
            )
          })}
        </ul>
        <div className="mt-4"><Etikett>Det svarta strecket är helårsbudgeten. Röda staplar ligger mer än fem procentenheter före årets takt.</Etikett></div>
      </section>

      <div className="mt-12 space-y-3">
        <Lankkort ikon="dokument" titel="Årsredovisningen 2026" text="Första året med K3. Tidsplanen fram till stämman." onClick={() => ga('arsredovisning')} />
        <Lankkort ikon="profil" titel="Föreningsprofilen" text="Nyckeltal, lån och Räntekollen. Det mäklare, banker och köpare frågar om." onClick={() => ga('profil')} />
      </div>
    </div>
  )
}
