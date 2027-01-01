import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { enGang, LASER, TAPPAD } from '../src/live/sparnyckel.ts'

const BAS = 'https://valv.test/rest/v1/'
const snabbt = { pauser: [1, 1], svarstid: 40, uppkopplad: () => true }
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } })
// En databas som minns numren. tappa: så många svar som försvinner på vägen tillbaka.
const databas = ({ tappa = 0, svar = 'rad-1', dod = 0 } = {}) => {
  const rader = [], minns = new Map(), nycklar = []
  const hamta = async (adress, init) => {
    const k = new Headers(init?.headers).get('x-styrsam-nyckel'); nycklar.push(k)
    if (dod-- > 0) throw new TypeError('Failed to fetch')
    if (k && minns.has(k)) return json({ code: 'PT409', message: 'Det är redan sparat', details: JSON.stringify(minns.get(k)), hint: 'redan_sparat' }, 409)
    if (init?.method === 'POST') { rader.push(init.body); if (k) minns.set(k, svar) }
    if (tappa-- > 0) throw new TypeError('Failed to fetch')
    return json(svar)
  }
  return { hamta, rader, nycklar }
}
const posta = (f, vag, kropp = '{"a":1}', mer = {}) => f(BAS + vag, { method: 'POST', body: kropp, headers: { prefer: 'return=representation', ...mer } })

test('tappas svaret sparas det ändå en enda gång, och svaret kommer fram', async () => {
  const d = databas({ tappa: 1 }), r = await posta(enGang(d.hamta, snabbt), 'rpc/planera_mote')
  assert.equal(r.status, 200); assert.equal(await r.json(), 'rad-1'); assert.equal(d.rader.length, 1)
})
test('en rad i en tabell får sitt id, som lista och som ensam rad', async () => {
  let d = databas({ tappa: 1 }); assert.deepEqual(await (await posta(enGang(d.hamta, snabbt), 'lan?select=id')).json(), [{ id: 'rad-1' }])
  d = databas({ tappa: 1 }); assert.deepEqual(await (await posta(enGang(d.hamta, snabbt), 'ansokningar?select=id', '{}', { accept: 'application/vnd.pgrst.object+json' })).json(), { id: 'rad-1' })
  d = databas({ tappa: 1, svar: null }); assert.deepEqual(await (await posta(enGang(d.hamta, snabbt), 'ansokningar?id=eq.77&select=id', '{}', { accept: 'application/vnd.pgrst.object+json' })).json(), { id: '77' })
  d = databas({ tappa: 1, svar: null }); assert.equal((await posta(enGang(d.hamta, snabbt), 'lan', '{}', { prefer: 'return=minimal' })).status, 204)
})
test('misslyckas alla försök används samma nummer när man trycker igen', async () => {
  const d = databas({ tappa: 3 }), f = enGang(d.hamta, snabbt)
  // Första försöket sparar. De två nästa får veta det, men de svaren tappas också.
  const tappar = enGang(async (a, i) => { const s = await d.hamta(a, i).catch((e) => e); throw s instanceof Error ? s : new TypeError('Failed to fetch') }, snabbt)
  await assert.rejects(posta(tappar, 'rpc/planera_mote', '{"b":2}'), (e) => e instanceof TypeError && e.message.includes(TAPPAD))
  assert.equal(d.rader.length, 1); assert.equal(new Set(d.nycklar).size, 1)
  const r = await posta(f, 'rpc/planera_mote', '{"b":2}')
  assert.equal(await r.json(), 'rad-1'); assert.equal(d.rader.length, 1)
  await posta(f, 'rpc/planera_mote', '{"b":2}'); assert.equal(d.rader.length, 2, 'samma sak en gång till med flit är en ny sparning')
})
test('det som ändrats i formuläret är en ny sparning', async () => {
  const d = databas({ dod: 3 }), f = enGang(d.hamta, snabbt)
  await assert.rejects(posta(f, 'rpc/x', '{"c":1}')); await posta(f, 'rpc/x', '{"c":2}')
  assert.notEqual(d.nycklar[0], d.nycklar[3])
})
test('utan nät väntar den inte, och ett nej från databasen skickas inte om', async () => {
  let d = databas({ dod: 9 }); await assert.rejects(posta(enGang(d.hamta, { ...snabbt, uppkopplad: () => false }), 'rpc/x', '{"d":1}'), (e) => !e.message.includes(TAPPAD)); assert.equal(d.nycklar.length, 1)
  let n = 0; const r = await posta(enGang(async () => { n++; return json({ code: '22023', message: 'Välj en dag' }, 400) }, snabbt), 'rpc/x', '{"d":2}'); assert.equal(r.status, 400); assert.equal(n, 1)
  n = 0; const k = await posta(enGang(async () => { n++; return json({ code: 'PT409', message: 'Mötet finns inte kvar' }, 409) }, snabbt), 'rpc/x', '{"d":3}'); assert.equal(k.status, 409); assert.equal(n, 1)
  n = 0; await posta(enGang(async () => (++n < 2 ? json({}, 503) : json(1)), snabbt), 'rpc/x', '{"d":4}'); assert.equal(n, 2)
})
test('kommer inget svar alls försöker den igen', async () => {
  let n = 0
  const r = await posta(enGang((a, i) => new Promise((ja, nej) => { if (++n === 2) ja(json('klart')); else i.signal.addEventListener('abort', () => nej(new DOMException('x', 'AbortError'))) }), snabbt), 'rpc/x', '{"e":1}')
  assert.equal(await r.json(), 'klart'); assert.equal(n, 2)
})
test('hämtningar, filer och felrapporter har inget nummer', async () => {
  const sedda = []; const f = enGang(async (a, i) => { sedda.push(new Headers(i?.headers).get('x-styrsam-nyckel')); return json([]) }, snabbt)
  await f(BAS + 'lan?select=*'); await posta(f, 'rpc/rapportera_fel'); await posta(f, 'rpc/admin_driftlage'); await f('https://valv.test/storage/v1/object/x', { method: 'POST' })
  assert.deepEqual(sedda, [null, null, null, null])
})

test('det som bara läser försöker igen utan nummer, och säger inte att något kan vara sparat', async () => {
  const anrop = [], f = enGang(async (a, i) => { anrop.push(i.headers.get('x-styrsam-nyckel')); throw new TypeError('Failed to fetch') }, snabbt)
  await assert.rejects(posta(f, 'rpc/formular_info'), (e) => e instanceof TypeError && !e.message.includes(TAPPAD))
  assert.deepEqual(anrop, [null, null, null])
})
test('varje funktion på listan över det som läser är också läsande i databasen', () => {
  const sql = readdirSync('supabase/migrations').sort().map((f) => readFileSync(`supabase/migrations/${f}`, 'utf8')).join('\n')
  for (const namn of LASER.source.match(/rpc\\\/\(([^)]+)\)/)[1].split('|')) {
    const delar = sql.split(new RegExp(`create (?:or replace )?function public\\.${namn}\\s*\\(`, 'i')).slice(1)
    assert.ok(delar.length, `${namn} finns`)
    assert.match(delar.at(-1).split(/\bas \$/)[0], /\b(stable|immutable)\b/, `${namn} ändrar inget`)
  }
})
