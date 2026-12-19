// Styrsam på hemskärmen. Appen ligger inte i App Store eller Google Play, utan läggs på hemskärmen från webbläsaren.
// Där webbläsaren kan installera appen direkt (Chrome och Edge på Android och dator) räcker en knapp.
// På iPhone och iPad går det bara att visa stegen, eftersom Safari inte låter en sida göra det själv.
import { useEffect, useState } from 'react'
import { Ikon, Knapp, useApp } from '../ui'

type Installationsfraga = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

let fraga: Installationsfraga | null = null
let installerad = false
const lyssnare = new Set<() => void>()
const andrat = () => lyssnare.forEach((f) => f())

// Webbläsaren frågar en gång, ofta innan sidan har ritats. Frågan sparas så att knappen kan använda den senare,
// och webbläsarens egen ruta längst ned visas inte.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); fraga = e as Installationsfraga; andrat() })
  window.addEventListener('appinstalled', () => { fraga = null; installerad = true; andrat() })
}

export const pahemskarmen = () => {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
  } catch { return false }
}

type Enhet = 'iphone' | 'android' | 'dator'
export function enhet(): Enhet {
  const ua = navigator.userAgent
  // En iPad säger att den är en Mac, men har pekskärm.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iphone'
  if (/Android/.test(ua)) return 'android'
  return 'dator'
}

const STEG: Record<Enhet, { rubrik: string; steg: string[] }> = {
  iphone: {
    rubrik: 'På iPhone och iPad, i Safari',
    steg: [
      'Tryck på Dela, fyrkanten med en pil uppåt. Den sitter längst ned eller uppe till höger.',
      'Bläddra ned och välj Lägg till på hemskärmen.',
      'Tryck på Lägg till. Styrsam ligger nu bland dina appar.',
    ],
  },
  android: {
    rubrik: 'På Android, i Chrome',
    steg: [
      'Tryck på menyn med tre prickar uppe till höger.',
      'Välj Installera appen eller Lägg till på startskärmen.',
      'Tryck på Installera. Styrsam ligger nu bland dina appar.',
    ],
  },
  dator: {
    rubrik: 'På datorn',
    steg: [
      'I Chrome eller Edge: klicka på symbolen för att installera längst till höger i adressfältet, eller välj Installera Styrsam i webbläsarens meny.',
      'I Safari på Mac: välj Arkiv och sedan Lägg till i Dock.',
    ],
  },
}

function Steg({ vilken }: { vilken: Enhet }) {
  const s = STEG[vilken]
  return (
    <div>
      <h3 className="font-bold">{s.rubrik}</h3>
      <ol className="mt-2 list-decimal space-y-2 pl-6">
        {s.steg.map((t) => <li key={t}>{t}</li>)}
      </ol>
    </div>
  )
}

const DOLD = 'styrsam-hemskarm-dold'

// Rutan på Meny. Den syns inte när Styrsam redan är öppnad från hemskärmen, och går att stänga.
// I Inställningar finns samma hjälp kvar (utan Inte nu).
export function Hemskarm({ stangbar = false }: { stangbar?: boolean }) {
  const { meddela } = useApp()
  const [, rita] = useState(0)
  const [visaSteg, setVisaSteg] = useState(false)
  const [dold, setDold] = useState(() => { try { return stangbar && localStorage.getItem(DOLD) === '1' } catch { return false } })
  useEffect(() => { const f = () => rita((n) => n + 1); lyssnare.add(f); return () => { lyssnare.delete(f) } }, [])
  if (pahemskarmen() || dold) return null

  const min = enhet()
  const andra = (['iphone', 'android', 'dator'] as Enhet[]).filter((e) => e !== min)

  const installera = async () => {
    const f = fraga
    if (!f) { setVisaSteg(true); return }
    await f.prompt()
    const { outcome } = await f.userChoice
    fraga = null
    if (outcome === 'accepted') meddela('Styrsam läggs på hemskärmen. Öppna appen från ikonen nästa gång.')
    rita((n) => n + 1)
  }
  const stang = () => { try { localStorage.setItem(DOLD, '1') } catch { /* rutan kommer då tillbaka nästa gång */ } setDold(true) }

  if (installerad) {
    return (
      <section data-test="hemskarm" aria-labelledby="hemskarm-r" className="kort mb-8 flex items-start gap-4 rounded-card border border-ok/60 bg-card p-5 sm:p-6">
        <Ikon namn="klar" className="size-7 shrink-0 text-ok" />
        <div>
          <h2 id="hemskarm-r" className="text-h4 font-semibold">Styrsam finns på hemskärmen</h2>
          <p className="mt-1 text-help text-muted">Öppna appen från ikonen, så slipper du webbläsaren.</p>
        </div>
      </section>
    )
  }

  return (
    <section data-test="hemskarm" aria-labelledby="hemskarm-r" className="kort mb-8 rounded-card border border-line bg-card p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <Ikon namn="mobil" className="size-8 shrink-0 text-brass" />
        <div className="min-w-0">
          <h2 id="hemskarm-r" className="text-h4 font-semibold">Lägg Styrsam på hemskärmen</h2>
          <p className="mt-1 text-help text-muted">
            {min === 'dator'
              ? 'Då öppnas Styrsam i ett eget fönster, som ett program på datorn.'
              : 'Öppna Styrsam med ett tryck, som vilken app som helst. Den hämtas inte från App Store eller Google Play.'}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        {fraga
          ? <Knapp variant="primar" onClick={installera}>{min === 'dator' ? 'Installera Styrsam' : 'Lägg på hemskärmen'}</Knapp>
          : <Knapp onClick={() => setVisaSteg((v) => !v)}>{visaSteg ? 'Dölj stegen' : 'Visa hur'}</Knapp>}
        {stangbar && <Knapp onClick={stang}>Inte nu</Knapp>}
      </div>
      {visaSteg && !fraga && (
        <div data-test="hemskarm-steg" className="mt-5 space-y-5 border-t border-line pt-5">
          <Steg vilken={min} />
          <details>
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold underline underline-offset-4">Andra telefoner och datorer</summary>
            <div className="mt-3 space-y-5">{andra.map((e) => <Steg key={e} vilken={e} />)}</div>
          </details>
          {stangbar && <p className="text-help text-muted">Stegen finns också under Inställningar.</p>}
        </div>
      )}
    </section>
  )
}
