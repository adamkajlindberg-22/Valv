// Läser ut allt appen, hemsidan och funktionerna frågar databasen efter och skriver det som SQL, så att databasens
// test kan se att varje tabell, kolumn, funktion och argument finns och att den inloggade får använda dem.
// Visningsläget har en egen databas i minnet, så utan det här kan en fråga fungera där men inte hos en riktig förening.
//   node scripts/appens-fragor.mjs | psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q
import { readFileSync, readdirSync, existsSync } from 'node:fs'

const FILER = [
  ...readdirSync('src/live').filter((f) => /\.tsx?$/.test(f)).map((f) => [`src/live/${f}`, 'authenticated']),
  ...readdirSync('supabase/functions').map((m) => [`supabase/functions/${m}/index.ts`, 'service_role']).filter(([f]) => existsSync(f)),
  ['hemsida/anmalan.ts', 'anon'],
]
// Frågor som ställs innan någon har loggat in.
const UTAN_KONTO = new Set(['anmal_intresse', 'las_inbjudan', 'lamna_arende', 'formular_forening', 'boendesidan', 'mitt_arende', 'svara_i_arende',
  'formular_info', 'skicka_arende', 'skicka_ansokan', 'inbjudan_info', 'skriv_till_styrelsen', 'andra_arendemejl', 'prenumerera_nyheter', 'nyhetsmejl_status', 'bekrafta_nyhetsmejl', 'sluta_nyhetsmejl',
  'platskoer', 'stall_i_ko', 'min_koplats', 'svara_om_plats', 'lamna_platsko', 'andra_platsmejl'])
const FILTER = new Set(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'is', 'in', 'not', 'like', 'ilike', 'contains', 'order'])

const fragor = [], olasta = []

// Från en öppnande parentes till dess stängande, förbi strängar och kommentarer.
function slutPa(s, i) {
  const par = { '(': ')', '{': '}', '[': ']' }, stack = [par[s[i]]]
  for (let k = i + 1; k < s.length; k++) {
    const c = s[k]
    if (c === "'" || c === '"' || c === '`') { for (k++; k < s.length && s[k] !== c; k++) if (s[k] === '\\') k++ }
    else if (c === '/' && s[k + 1] === '/') k = s.indexOf('\n', k)
    else if (par[c]) stack.push(par[c])
    else if (c === stack.at(-1)) { stack.pop(); if (!stack.length) return k }
  }
  return -1
}
// Delar vid komman på yttersta nivån.
function delar(s) {
  const ut = []; let fran = 0
  for (let k = 0; k < s.length; k++) {
    const c = s[k]
    if (c === "'" || c === '"' || c === '`') { for (k++; k < s.length && s[k] !== c; k++) if (s[k] === '\\') k++ }
    else if ('({['.includes(c)) k = slutPa(s, k)
    else if (c === ',') { ut.push(s.slice(fran, k)); fran = k + 1 }
  }
  ut.push(s.slice(fran))
  return ut.map((x) => x.trim()).filter(Boolean)
}
const strang = (x) => /^'([^']*)'$/.exec(x ?? '')?.[1] ?? /^`([^`$]*)`$/.exec(x ?? '')?.[1] ?? null
// En sträng, eller en konstant med en sträng i samma fil.
const text = (kalla, x) => strang(x) ?? (/^[A-Z_]+$/.test(x ?? '') ? strang(new RegExp(`const ${x}\\s*=\\s*('[^']*'|\`[^\`]*\`)`).exec(kalla)?.[1]) : null)

// Nycklarna i ett objekt. En spridning av en variabel följs till närmaste objekt med det namnet ovanför.
function nycklar(kalla, x, plats) {
  if (/^[a-z]\w*$/i.test(x)) {
    const fore = kalla.slice(0, plats), i = fore.lastIndexOf(`const ${x} = {`), t = fore.lastIndexOf(`${x}: {`)
    const borjan = Math.max(...['\nexport ', '\nfunction ', '\nasync function ', '\nconst '].map((y) => fore.lastIndexOf(y)))
    // Ett argument vars typ skriver ut nycklarna, till exempel d: { rader?: …; hojning?: … }
    if (t > i && t > borjan) { const a = kalla.indexOf('{', t); return kalla.slice(a + 1, slutPa(kalla, a)).split(/[;,]/).map((y) => /^\s*(\w+)\??:/.exec(y)?.[1]).filter(Boolean) }
    if (i < borjan || i < 0) return null
    const a = kalla.indexOf('{', i)
    return nycklar(kalla, kalla.slice(a, slutPa(kalla, a) + 1), i)
  }
  // rader.map((d) => ({ … })): objektet som skrivs ut direkt.
  const direkt = /^\w+\.map\(\(\w+\) => \(\{/.exec(x)
  if (direkt) { const a = direkt[0].length - 1; return nycklar(kalla, x.slice(a, slutPa(x, a) + 1), plats) }
  // rader.map((d) => rad(d)) och rad(d): funktionen som bygger raden.
  const f = /^\w+\.map\(\(\w+\) => (\w+)\(/.exec(x)?.[1] ?? /^(\w+)\(/.exec(x)?.[1]
  if (f) {
    const i = kalla.search(new RegExp(`(const ${f} = |function ${f}\\()`)), a = i < 0 ? -1 : kalla.slice(i).search(/=> \(\{|return \{/)
    if (a < 0) return null
    const o = kalla.indexOf('{', i + a)
    return nycklar(kalla, kalla.slice(o, slutPa(kalla, o) + 1), o)
  }
  // villkor ? { … } : { … }
  if (/^\w+ \? \{/.test(x)) { const a = x.indexOf('{'), b = slutPa(x, a), c = x.indexOf('{', b); return [...nycklar(kalla, x.slice(a, b + 1), plats), ...(c > 0 ? nycklar(kalla, x.slice(c, slutPa(x, c) + 1), plats) : [])] }
  if (!x.startsWith('{')) return null
  const ut = []
  for (const d of delar(x.slice(1, slutPa(x, 0)))) {
    if (d.startsWith('...')) {
      const inre = d.slice(3).trim()
      const val = inre.startsWith('(') ? [...inre.matchAll(/\{[^{}]*\}/g)].flatMap((m) => nycklar(kalla, m[0], plats) ?? []) : nycklar(kalla, inre, plats)
      if (!val) return null
      ut.push(...val)
    } else if (/^\[(\w+)\]/.test(d)) {
      // { [falt]: … } där falt är ett argument som bara kan vara några namn: 'a' | 'b'.
      const namn = /^\[(\w+)\]/.exec(d)[1], typ = [...kalla.slice(0, plats).matchAll(new RegExp(`\\b${namn}: ((?:'\\w+'(?: \\| )?)+)`, 'g'))].at(-1)?.[1]
      if (!typ) return null
      ut.push(...typ.match(/\w+/g))
    } else ut.push(d.split(':')[0].trim())
  }
  return ut
}
function kolumner(var_, roll, tabell, lista) {
  for (const d of delar(lista)) {
    const m = /^(?:(\w+):)?(\w+)(?:!\w+)*\s*\(([\s\S]*)\)$/.exec(d)
    if (m) { fragor.push({ var_, roll, slag: 'lank', tabell, namn: m[2] }); kolumner(var_, roll, m[2], m[3]) }
    else if (d !== '*') fragor.push({ var_, roll, slag: 'select', tabell, namn: d.replace(/^\w+:/, '') })
    else fragor.push({ var_, roll, slag: 'select', tabell, namn: '*' })
  }
}

for (const [fil, roll] of FILER) {
  const kalla = readFileSync(fil, 'utf8')
  const rad = (i) => `${fil}:${kalla.slice(0, i).split('\n').length}`
  for (const m of kalla.matchAll(/\.from\('(\w+)'\)/g)) {
    const tabell = m[1], var_ = rad(m.index)
    if (/storage\s*$/.test(kalla.slice(Math.max(0, m.index - 12), m.index))) continue
    fragor.push({ var_, roll, slag: 'tabell', tabell, namn: tabell })
    let k = m.index + m[0].length
    for (;;) {
      const n = /^\s*\.(\w+)\(/.exec(kalla.slice(k, k + 200))
      if (!n) break
      const a = k + n[0].length - 1, b = slutPa(kalla, a), arg = delar(kalla.slice(a + 1, b)), metod = n[1]
      if (metod === 'select' && arg.length) {
        const l = text(kalla, arg[0])
        if (l == null) olasta.push(`${var_} select ${arg[0]}`); else kolumner(var_, roll, tabell, l)
      } else if (FILTER.has(metod)) {
        const l = text(kalla, arg[0])
        if (l == null) olasta.push(`${var_} ${metod} ${arg[0]}`); else if (!l.includes('.')) fragor.push({ var_, roll, slag: 'select', tabell, namn: l })
      } else if (['insert', 'update', 'upsert'].includes(metod)) {
        const l = nycklar(kalla, arg[0], m.index)
        if (!l) olasta.push(`${var_} ${metod} ${arg[0].slice(0, 60)}`)
        else for (const c of l) { if (metod !== 'update') fragor.push({ var_, roll, slag: 'insert', tabell, namn: c }); if (metod !== 'insert') fragor.push({ var_, roll, slag: 'update', tabell, namn: c }) }
      }
      k = b + 1
    }
  }
  for (const m of kalla.matchAll(/allaRader\('(\w+)', '([^']*)', \w+, '(\w+)'/g)) {
    const var_ = rad(m.index)
    kolumner(var_, roll, m[1], m[2]); fragor.push({ var_, roll, slag: 'select', tabell: m[1], namn: m[3] }, { var_, roll, slag: 'select', tabell: m[1], namn: 'forening_id' })
  }
  for (const m of kalla.matchAll(/\.rpc\(\s*'(\w+)'|rest\/v1\/rpc\/(\w+)/g)) {
    const namn = m[1] ?? m[2], var_ = rad(m.index)
    let arg = []
    if (m[1]) {
      const a = kalla.indexOf('(', m.index), d = delar(kalla.slice(a + 1, slutPa(kalla, a)))[1]
      if (d) { arg = nycklar(kalla, d, m.index); if (!arg) { olasta.push(`${var_} rpc ${namn} ${d.slice(0, 60)}`); arg = null } }
    } else arg = null
    fragor.push({ var_, roll: UTAN_KONTO.has(namn) ? 'anon' : roll, slag: 'rpc', tabell: namn, namn: arg ? arg.join(',') : '?' })
  }
}

if (process.argv.includes('--lista')) { for (const f of fragor) console.log(Object.values(f).join(' | ')); console.log('\nInte lästa:'); for (const o of olasta) console.log(o); process.exit(0) }
const q = (s) => `'${String(s).replace(/'/g, "''")}'`
console.log(`create temp table fragor (var_ text, roll text, slag text, tabell text, namn text);
insert into fragor values
${fragor.map((f) => `(${[f.var_, f.roll, f.slag, f.tabell, f.namn].map(q).join(', ')})`).join(',\n')};
create temp table brister as
select f.var_, f.slag || ' ' || f.tabell || ' ' || f.namn as vad, 'tabellen finns inte' as fel from fragor f
 where f.slag <> 'rpc' and to_regclass('public.' || f.tabell) is null
union all
select f.var_, f.slag || ' ' || f.tabell || '.' || f.namn, 'kolumnen finns inte' from fragor f
 where f.slag in ('select', 'insert', 'update') and f.namn <> '*' and to_regclass('public.' || f.tabell) is not null
   and not exists (select 1 from pg_attribute a where a.attrelid = to_regclass('public.' || f.tabell) and a.attname = f.namn and a.attnum > 0 and not a.attisdropped)
union all
select f.var_, f.slag || ' ' || f.tabell || '.' || f.namn, f.roll || ' får inte' from fragor f
  join pg_attribute a on a.attrelid = to_regclass('public.' || f.tabell) and a.attnum > 0 and not a.attisdropped and (a.attname = f.namn or f.namn = '*')
 where f.slag in ('select', 'insert', 'update') and not has_column_privilege(f.roll, a.attrelid, a.attnum, f.slag)
union all
select f.var_, f.tabell || ' med ' || f.namn, 'ingen koppling mellan tabellerna' from fragor f
 where f.slag = 'lank' and not exists (select 1 from pg_constraint c where c.contype = 'f'
   and ((c.conrelid = to_regclass('public.' || f.tabell) and c.confrelid = to_regclass('public.' || f.namn))
     or (c.confrelid = to_regclass('public.' || f.tabell) and c.conrelid = to_regclass('public.' || f.namn))))
union all
select f.var_, f.tabell || '(' || f.namn || ')', case when not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f.tabell)
    then 'funktionen finns inte' else 'argumenten stämmer inte, eller så får inte ' || f.roll || ' köra den' end
  from fragor f where f.slag = 'rpc' and not exists (
    select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f.tabell and has_function_privilege(f.roll, p.oid, 'execute')
      and (f.namn = '?' or (string_to_array(f.namn, ',') <@ coalesce(p.proargnames, '{}')
        and coalesce(p.proargnames[1:p.pronargs - p.pronargdefaults], '{}') <@ string_to_array(f.namn, ','))));
do $$
declare r record; n int;
begin
  for r in select distinct * from brister order by 1, 2 loop raise warning '% %: %', r.var_, r.vad, r.fel; end loop;
  select count(*) into n from (select distinct * from brister) b;
  if n > 0 then raise exception 'FEL: appen frågar efter % saker som databasen inte har eller inte tillåter', n; end if;
  select count(*) into n from fragor;
  if n < ${Math.min(800, fragor.length)} then raise exception 'FEL: bara % frågor lästa', n; end if;
  raise notice 'ok: % frågor från appen, hemsidan och funktionerna finns i databasen', n;
end $$;`)
// En fråga som inte går att läsa är en lucka i kontrollen, så den stoppar också.
if (olasta.length) { console.error(`Inte lästa (${olasta.length}):\n` + olasta.join('\n')); process.exit(1) }
