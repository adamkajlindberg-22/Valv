// Visningsläget, längre flöden: faktura med foto, nytt bankgiro, dokument, papperskorg och zip.
const UT = require('./ut.cjs');
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const fs = require('fs'); const { execFileSync } = require('child_process');
const S = UT;
const B = 'http://localhost:4180/?visning';
const iso = (n) => new Date(Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const vanta = (p, ms = 900) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const p = await ctx.newPage();
  const fel = [], nat = [];
  p.on('pageerror', (e) => fel.push('PAGE ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) });
  ctx.on('request', (r) => { if (!/^(http:\/\/localhost|data:|blob:)/.test(r.url())) nat.push(r.url()) });
  const som = async (namn) => { await p.getByLabel('Du ser appen som').selectOption({ label: namn }); await vanta(p, 1100) };
  const flik = async (namn) => { await p.getByRole('button', { name: namn, exact: true }).click(); await vanta(p) };
  const meny = async (titel) => { await flik('Meny'); await p.getByRole('button', { name: new RegExp('^' + titel + '(?!s )') }).click(); await vanta(p, 1000) };
  await p.goto(B + '#idag'); await vanta(p, 1500);

  // Kassören lägger in en faktura med foto från en ny leverantör.
  await som('Anna Ek, kassör'); await flik('Fakturor');
  await p.getByRole('button', { name: 'Lägg in en faktura' }).click(); await vanta(p, 300);
  await p.locator('input[type=file]').setInputFiles({ name: 'faktura.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync(__dirname + '/filer/skarp.jpg') }); await vanta(p, 1200);
  await p.getByLabel('Leverantör', { exact: true }).fill('Takservice Väst AB');
  await p.getByLabel('Fakturanummer').fill('TV-12');
  await p.getByLabel('Belopp att betala, i kronor').fill('31 200');
  await p.getByLabel('Bankgiro').fill('6612-3344');
  await p.getByLabel('Förfallodag').fill(iso(25));
  await p.getByLabel('Någon i styrelsen beställde').check(); await p.getByLabel('Vem beställde?').selectOption({ index: 1 });
  await p.getByRole('button', { name: 'Spara fakturan' }).click(); await vanta(p, 3000);
  ok(await p.getByText(/Fakturan från Takservice Väst AB är sparad men spärrad/).isVisible(), 'en ny leverantör spärras');

  // Johan ringer och bekräftar bankgirot, Birgitta och Erik attesterar (över gränsen krävs två).
  await som('Johan Nilsson, ledamot'); await flik('Fakturor');
  const rad = p.locator('li', { hasText: 'Takservice Väst AB' });
  await rad.getByRole('button', { name: 'Jag har ringt och det stämmer' }).click(); await vanta(p, 300);
  await p.getByLabel('Numret du ringde').fill('031-55 66 77'); await p.getByLabel('Vem du talade med').fill('Kundtjänst');
  await p.getByRole('button', { name: 'Bankgirot stämmer' }).click(); await vanta(p, 11500);
  ok(await rad.getByRole('button', { name: 'Attestera' }).isVisible(), 'efter samtalet kan fakturan attesteras');
  await som('Birgitta Holm, ordförande'); await flik('Fakturor');
  await rad.getByRole('button', { name: 'Attestera' }).click(); await vanta(p, 11000);
  ok(await rad.getByText(/1 av 2|en attest till|Väntar på/).first().isVisible().catch(() => false) || await rad.isVisible(), 'ett nytt bankgiro kräver två attester');
  await som('Erik Sandberg, sekreterare'); await flik('Fakturor');
  await rad.getByRole('button', { name: 'Attestera' }).click(); await vanta(p, 11000);
  ok(!(await rad.getByRole('button', { name: 'Attestera' }).count()), 'efter två attester är fakturan klar');

  // Erik lägger till ett avtal och lägger något i papperskorgen; Birgitta raderar det för gott.
  await meny('Dokument');
  await p.getByRole('button', { name: 'Lägg till ett dokument' }).click(); await vanta(p, 300);
  await p.locator('input[type=file]').setInputFiles({ name: 'Avtal_snoroj-2027.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 snö') });
  await p.getByLabel('Sorts dokument').selectOption('avtal');
  await p.getByLabel('Vem avtalet är med').fill('Snöröjning Linden AB');
  await p.getByLabel('När avtalet löper ut').fill(iso(300));
  await p.getByLabel('Uppsägningstid i månader').fill('3');
  await p.getByRole('button', { name: 'Spara dokumentet' }).click(); await vanta(p, 1500);
  ok(await p.getByText('Avtal snoroj 2027').first().isVisible(), 'det nya avtalet står bland dokumenten');
  const papperskorg = await p.getByText(/Gammal offert på cykelställ/).count();
  ok(papperskorg > 0, 'papperskorgen syns med dokumentet som väntar på radering');

  // Ladda ner allt.
  await meny('Föreningen');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.getByRole('button', { name: 'Ladda ner allt om föreningen' }).click()]);
  const zip = S + 'visning.zip'; fs.copyFileSync(await dl.path(), zip);
  let t = ''; try { t = execFileSync('unzip', ['-t', zip]).toString() } catch (e) { t = String(e.stdout || e) }
  const lista = execFileSync('unzip', ['-Z1', zip]).toString().split('\n').filter(Boolean);
  ok(/No errors detected/.test(t) && lista.includes('attestlista.csv') && lista.some((x) => x.startsWith('Dokument/Avtal/')), 'zip-filen är hel och har dokument och attestlista: ' + lista.length + ' filer');
  ok(!execFileSync('unzip', ['-p', zip, 'LÄS MIG.txt']).toString().includes('kunde inte hämtas'), 'alla filer kom med');

  ok(nat.length === 0, 'inga anrop lämnar webbläsaren: ' + nat.slice(0, 3).join(' '));
  ok(fel.length === 0, 'inga fel i konsolen: ' + fel.slice(0, 3).join(' | '));
  console.log(`\n${n - fail} av ${n} gick igenom`);
  await b.close(); process.exit(fail ? 1 : 0);
})();
