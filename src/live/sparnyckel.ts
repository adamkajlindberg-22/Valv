/* En sparning som tappar svaret på vägen försöker igen av sig själv, utan att något sparas två gånger.
   Varje sparning får ett nummer. Databasen tar emot samma nummer en enda gång, och svarar likadant om det kommer igen
   (supabase/migrations/20270125100000_styrsam_en_gang.sql). Trycker man själv på Spara igen, efter att alla försök har
   misslyckats, skickas samma nummer så länge inget i formuläret har ändrats. */

// Det här gör ingen skada om det görs om, och ska inte försöka igen i bakgrunden. Det administratören gör vaktar sig självt.
const UTAN = /\/rest\/v1\/rpc\/(registrera_besok|rapportera_fel|inspelning_lever|admin_\w+)/
// Det här läser bara. Det försöker igen som allt annat, men behöver inget nummer, och ingen har något att trycka på en gång till.
export const LASER = /\/rest\/v1\/rpc\/(abonnemang_lage|ar_styrsam_admin|arendemeddelanden|boendesidan|far_hantera_roller|formular_info|inbjudan_info|min_koplats|mina_paminnelser|mitt_arende|mitt_uppdrag_utanfor|motesdokument_att_ta_bort|nyhetsmejl_antal|nyhetsmejl_lage|nyhetsmejl_status|platskoer|platslank|raderas_den|respit_till|styrelsens_epost|styrelsens_kontakt)(\?|$)/
const MINNS_I = 30 * 60_000
export const TAPPAD = 'sparningen kan ha kommit fram'
const SVARSTID = 30_000

type Val = { pauser?: number[]; svarstid?: number; uppkopplad?: () => boolean }
const misslyckade = new Map<string, { nyckel: string; tid: number }>()

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json; charset=utf-8' } })

// Databasen säger att numret redan är använt. Då är det sparat, och appen får samma svar som den skulle ha fått första gången.
async function redanSparat(svar: Response, adress: string, huvud: Headers): Promise<Response | null> {
  if (svar.status !== 409) return null
  const fel = await svar.clone().json().catch(() => null) as { hint?: string; details?: string } | null
  if (fel?.hint !== 'redan_sparat') return null
  let minns: unknown = null
  try { minns = fel.details ? JSON.parse(fel.details) : null } catch { /* inget svar lades undan */ }
  if (adress.includes('/rest/v1/rpc/')) return json(minns)
  if (!/return=representation/.test(huvud.get('prefer') ?? '')) return new Response(null, { status: 204 })
  const rad = { id: typeof minns === 'string' ? minns : /[?&]id=eq\.([^&]+)/.exec(adress)?.[1] ?? null }
  return json((huvud.get('accept') ?? '').includes('vnd.pgrst.object') ? rad : [rad])
}

export function enGang(hamta: typeof fetch, { pauser = [700, 2200], svarstid = SVARSTID, uppkopplad = () => navigator.onLine !== false }: Val = {}): typeof fetch {
  return async (input, init) => {
    const adress = input instanceof Request ? input.url : String(input)
    const metod = (init?.method ?? 'GET').toUpperCase()
    if (input instanceof Request || metod === 'GET' || metod === 'HEAD' || !adress.includes('/rest/v1/') || UTAN.test(adress)) return hamta(input, init)

    const vad = `${metod} ${adress} ${typeof init?.body === 'string' ? init.body : ''}`
    const forra = misslyckade.get(vad)
    const nyckel = forra && Date.now() - forra.tid < MINNS_I ? forra.nyckel : crypto.randomUUID()
    const headers = new Headers(init?.headers)
    const laser = LASER.test(adress)
    if (!laser) headers.set('x-styrsam-nyckel', nyckel)

    for (let forsok = 0; ; forsok++) {
      // Kommer inget svar alls räknas det som tappat, i stället för att knappen säger Sparar i flera minuter.
      const stopp = new AbortController(), utifran = init?.signal
      const avbryt = () => stopp.abort()
      utifran?.addEventListener('abort', avbryt)
      const klocka = setTimeout(avbryt, svarstid)
      let svar: Response | null = null, fel: unknown = null
      try { svar = await hamta(input, { ...init, headers, signal: stopp.signal }) } catch (e) { fel = e } finally { clearTimeout(klocka); utifran?.removeEventListener('abort', avbryt) }
      if (svar && ![502, 503, 504].includes(svar.status)) {
        misslyckade.delete(vad)
        return (await redanSparat(svar, adress, headers)) ?? svar
      }
      misslyckade.set(vad, { nyckel, tid: Date.now() })
      if (utifran?.aborted) throw fel
      if (forsok >= pauser.length || !uppkopplad()) {
        if (svar) return svar
        // Utan uppkoppling redan från början har inget kunnat komma fram. Annars kan det vara sparat, och det säger beskedet.
        throw laser || (forsok === 0 && !uppkopplad()) ? fel : new TypeError(`Failed to fetch, ${TAPPAD}`)
      }
      await new Promise((klar) => setTimeout(klar, pauser[forsok]))
    }
  }
}
