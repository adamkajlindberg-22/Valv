import { useEffect, useState } from 'react'
import { Ikon, Knapp, useApp } from '../ui'
import { hamtaKomIgang, type KomIgang } from './data'

// Listan döljs per enhet. Nyckeln behåller det gamla namnet, så att ingen tappar sitt val.
const nyckel = (foreningId: string) => `valv-komigang-dold-${foreningId}`
const arDold = (foreningId: string) => { try { return localStorage.getItem(nyckel(foreningId)) === '1' } catch { return false } }

// Det en ny styrelse gör den första veckan. Varje steg bockas av när det faktiskt är gjort, och kortet
// försvinner av sig självt när allt är klart.
// onKvar får veta hur många steg som är kvar, så att Idag inte säger "Allt är i ordning" medan något återstår.
export function KomIgangKort({ foreningId, onKvar, forst }: { foreningId: string; onKvar?: (n: number) => void; forst?: boolean }) {
  const { ga } = useApp()
  const [k, setK] = useState<KomIgang | null>(null)
  const [dold, setDold] = useState(() => arDold(foreningId))
  useEffect(() => {
    if (dold) return
    let borta = false
    // Går det inte att hämta visas inget kort. Det är bara en hjälp.
    hamtaKomIgang(foreningId).then((x) => { if (!borta) setK(x) }, () => { if (!borta) onKvar?.(0) })
    return () => { borta = true }
  }, [foreningId, dold]) // eslint-disable-line react-hooks/exhaustive-deps
  const kvarNu = k ? [k.styrelse >= 3, k.vemBetalar, k.leverantorer, k.dokument, k.aret, k.arenden].filter((x) => !x).length : null
  useEffect(() => { if (onKvar && (dold || kvarNu !== null)) onKvar(dold ? 0 : kvarNu!) }, [dold, kvarNu, onKvar])
  if (dold || !k) return null

  const steg = [
    { klar: k.styrelse >= 3, sida: 'styrelsen', knapp: 'Bjud in styrelsen', titel: 'Bjud in hela styrelsen', text: 'Skriv allas e-postadresser på en gång. Varje ledamot får en egen länk. Fakturor över attestgränsen kräver två ledamöter, så ni behöver vara minst tre.' },
    { klar: k.vemBetalar, sida: 'foreningen', knapp: 'Välj vem som betalar', titel: 'Säg vem som betalar fakturorna', text: 'Styrelsen själv i banken, eller förvaltaren.' },
    { klar: k.leverantorer, sida: 'leverantorer', knapp: 'Lägg in leverantörer', titel: 'Lägg in era vanliga leverantörer', text: 'Då spärras inte den första fakturan från el, städning och försäkring, när en annan ledamot har godkänt bankgirot.' },
    { klar: k.dokument, sida: 'dokument', knapp: 'Lägg in dokument', titel: 'Lägg in stadgarna och det senaste protokollet', text: 'Fotografera med telefonen eller välj en pdf. Har ni många papper på datorn lägger ni in dem på en gång.' },
    { klar: k.aret, sida: 'aret', knapp: 'Se förslaget', titel: 'Lägg in årets uppgifter', text: 'Stämman, budgeten och besiktningarna, med ett förslag att börja från.' },
    { klar: k.arenden, sida: 'arenden', knapp: 'Skriv ut anslaget', titel: 'Sätt upp anslaget i trapphuset', text: 'Det har en QR-kod som leder de boende rätt. Skriv ut det under Ärenden. Steget bockas av när det första ärendet kommer in.' },
  ]
  const kvar = steg.filter((s) => !s.klar).length
  // Bara nästa steg är utskrivet. De andra är en rad var, så att listan får plats på telefonen.
  const nasta = steg.findIndex((s) => !s.klar)
  if (kvar === 0) return null
  const dolj = () => { try { localStorage.setItem(nyckel(foreningId), '1') } catch { /* gäller bara tills sidan laddas om */ } setDold(true) }

  return (
    <section aria-labelledby="kom-igang" className={`${forst ? '' : 'mt-10 '}kort rounded-card border border-line bg-card p-5 sm:p-6`}>
      <h2 id="kom-igang" className="text-h3">Kom igång</h2>
      <p className="mt-1 text-muted">{kvar === 1 ? 'Ett steg kvar' : `${kvar} steg kvar`} av {steg.length}. Ta dem i den ordning som passar.</p>
      {/* Ett fönster per steg. Det tänds när steget är gjort, som i huset på Idag. */}
      <div aria-hidden="true" className="mt-4 flex gap-2">{steg.map((s) => <i key={s.sida} className={`stegfonster ${s.klar ? 'stegfonster-tant' : ''}`} />)}</div>
      <ol className="mt-4 ark">
        {steg.map((s, i) => (
          <li key={s.sida} className="flex items-start gap-3">
            {s.klar
              ? <Ikon namn="klar" className="mt-0.5 size-6 shrink-0 text-ok" />
              : <span aria-hidden="true" className="w-6 shrink-0 text-center font-serif font-semibold text-muted tabular-nums">{i + 1}</span>}
            <span className="min-w-0 flex-1">
              {s.klar ? <span className="block text-muted">{s.titel}<span className="sr-only">, klart</span></span>
                : i === nasta ? <>
                  <span className="block font-bold">{s.titel}</span><span className="mt-1 block text-muted">{s.text}</span>
                  <span className="mt-4 block"><Knapp variant={forst ? 'primar' : undefined} onClick={() => ga(s.sida)}>{s.knapp}</Knapp></span>
                </>
                : <button type="button" onClick={() => ga(s.sida)} className="-my-2.5 block w-full py-2.5 text-left font-bold underline decoration-line decoration-2 underline-offset-4">{s.titel}</button>}
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-3"><Knapp variant="lank" onClick={dolj}>Dölj listan</Knapp></div>
    </section>
  )
}
