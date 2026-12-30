// Tester av säkerhetskopians regler: vad som kopieras, vad som räknas som borttaget och vad som
// får tas bort för gott. Körs med npm run test:kopia. Hela flödet mot en S3-server är prövat för hand,
// se docs/drift/sakerhetskopia.md.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attRensa, felText, forMangaBorta, jamfor, md5, sammanfattning, utanRaderade } from './sakerhetskopia.mjs'

const DAG = 864e5
const nu = new Date(Date.UTC(2026, 6, 1))
const v = (Key, dagar, extra = {}) => ({ Key, VersionId: `${Key}@${dagar}`, LastModified: new Date(nu.getTime() - dagar * DAG), markor: false, IsLatest: false, ...extra })

test('jämförelsen hittar ny, ändrad och borttagen fil', () => {
  const d = (dag) => new Date(Date.UTC(2026, 0, dag))
  const p = 'filer/dokument/'
  const j = jamfor(
    [{ Key: 'a', Size: 1, LastModified: d(1) }, { Key: 'b', Size: 2, LastModified: d(5) }, { Key: 'c', Size: 3, LastModified: d(1) }, { Key: 'e', Size: 4, LastModified: d(1) }],
    [{ Key: p + 'b', Size: 2, LastModified: d(3) }, { Key: p + 'c', Size: 3, LastModified: d(2) }, { Key: p + 'e', Size: 5, LastModified: d(2) }, { Key: p + 'x', Size: 9, LastModified: d(2) }],
    p,
  )
  assert.deepEqual(j.nya.map((o) => o.Key), ['a'])
  assert.deepEqual(j.andrade.map((o) => o.Key), ['b', 'e'])
  assert.deepEqual(j.borta.map((o) => o.Key), [p + 'x'])
})

test('spärren mot att allt försvinner slår till bara när mycket försvinner', () => {
  assert.equal(forMangaBorta(3, 10), false)
  assert.equal(forMangaBorta(11, 100), false)
  assert.equal(forMangaBorta(11, 20), true)
  assert.equal(forMangaBorta(500, 500), true)
})

test('en fil som finns i Styrsam tas aldrig bort ur kopian', () => {
  const r = attRensa([v('filer/d/ny', 400, { IsLatest: true })], nu, 90)
  assert.deepEqual(r.versioner, [])
})

test('en fil som raderades nyss står kvar, fast den laddades upp för länge sedan', () => {
  const r = attRensa([v('filer/d/a', 0, { markor: true, IsLatest: true }), v('filer/d/a', 300)], nu, 90)
  assert.deepEqual(r.versioner, [])
  assert.deepEqual(r.markorer, [])
})

test('en fil som raderades för mer än 90 dagar sedan tas bort, och sedan markeringen', () => {
  const r = attRensa([v('filer/d/a', 100, { markor: true, IsLatest: true }), v('filer/d/a', 300)], nu, 90)
  assert.deepEqual(r.versioner.map((x) => x.VersionId), ['filer/d/a@300'])
  assert.deepEqual(r.markorer.map((x) => x.VersionId), ['filer/d/a@100'])
})

test('en ersatt version står kvar i 90 dagar från när den ersattes', () => {
  const r = attRensa([v('filer/d/a', 10, { IsLatest: true }), v('filer/d/a', 150), v('filer/d/a', 400)], nu, 90)
  assert.deepEqual(r.versioner.map((x) => x.VersionId), ['filer/d/a@400'])
})

test('databaskopior äldre än 90 dagar tas bort, nyare står kvar', () => {
  const r = attRensa([v('databas/2026-01-01.dump', 181, { IsLatest: true }), v('databas/2026-06-25.dump', 6, { IsLatest: true })], nu, 90)
  assert.deepEqual(r.versioner.map((x) => x.Key), ['databas/2026-01-01.dump'])
})

test('vid samma sekund räknas den som gäller nu som nyast', () => {
  const r = attRensa([v('filer/d/a', 200), v('filer/d/a', 200, { markor: true, IsLatest: true })], nu, 90)
  assert.deepEqual(r.versioner.map((x) => x.VersionId), ['filer/d/a@200'])
})

test('Content-MD5 räknas som S3 vill ha den', () => {
  assert.equal(md5(Buffer.from('')), '1B2M2Y8AsgTpgAmY7PhCfg==')
})

test('sammanfattningen och felen är på svenska och utan filnamn', () => {
  const t = sammanfattning({ nya: 2, andrade: 0, borta: 1, byte: 2048, databas: 5 * 1024 * 1024, rensade: 3, lasta: 1 })
  assert.match(t, /Nya filer kopierade: 2/)
  assert.match(t, /Sammanlagt 2 kB/)
  assert.match(t, /Databasen är sparad \(5 MB\)/)
  assert.match(t, /1 är fortfarande låsta/)
  assert.match(felText({ name: 'NoSuchBucket' }), /Lagringsplatsen finns inte/)
  assert.match(felText({ name: 'SignatureDoesNotMatch' }), /nyckel stämmer inte/)
})

test('återställningen väljer filerna som de var en viss dag, även sådana som raderades senare', async () => {
  const { valjVersioner } = await import('./aterstall-kopia.mjs')
  const t = (dag) => new Date(Date.UTC(2026, 5, dag))
  const versioner = [
    { Key: 'filer/d/a', VersionId: 'a1', LastModified: t(1), markor: false },
    { Key: 'filer/d/a', VersionId: 'am', LastModified: t(10), markor: true, IsLatest: true },
    { Key: 'filer/d/b', VersionId: 'b1', LastModified: t(2), markor: false },
    { Key: 'filer/d/b', VersionId: 'b2', LastModified: t(8), markor: false, IsLatest: true },
    { Key: 'filer/d/c', VersionId: 'c1', LastModified: t(9), markor: false, IsLatest: true },
    { Key: 'databas/2026-06-04.dump', VersionId: 'd4', LastModified: t(4), markor: false, IsLatest: true },
    { Key: 'databas/2026-06-06.dump', VersionId: 'd6', LastModified: t(6), markor: false, IsLatest: true },
    { Key: 'databas/2026-06-09.dump', VersionId: 'd9', LastModified: t(9), markor: false, IsLatest: true },
  ]
  const r = valjVersioner(versioner, t(7))
  assert.deepEqual(r.filer.map((v) => v.VersionId).sort(), ['a1', 'b1'])
  assert.equal(r.databas.VersionId, 'd6')
  const idag = valjVersioner(versioner, t(30))
  assert.deepEqual(idag.filer.map((v) => v.VersionId).sort(), ['b2', 'c1'])
  assert.equal(idag.databas.VersionId, 'd9')
})

test('en förening som driften har raderat räknas inte som ett fel', () => {
  const o = (id, n) => Array.from({ length: n }, (_, i) => ({ Key: `filer/dokument/${id}/${i}.pdf` }))
  const borta = [...o('raderad', 40), ...o('kvar', 2)]
  assert.equal(utanRaderade(borta, 'filer/dokument/', new Set(['raderad'])).length, 2)
  assert.equal(utanRaderade(borta, 'filer/dokument/', new Set()).length, 42)
  assert.equal(utanRaderade([{ Key: 'filer/dokument/raderad2/1.pdf' }], 'filer/dokument/', new Set(['raderad'])).length, 1)
})
