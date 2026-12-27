// Omgången efter granskningen 15 december: attestreglerna, rundturen, Inställningar, ordlistan,
// långa meddelanden, den kortare hemsidan och den flyttade prototypen.
const { chromium } = require('playwright');
require('./hela-menyn.cjs');
const B = 'http://localhost:4180/';
const H = 'http://localhost:4190/';
let fail = 0, n = 0;
const ok = (v, t) => { n++; if (!v) fail++; console.log((v ? 'OK   ' : 'FEL  ') + t); };
const vanta = (p, ms = 900) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  const fel = [], nat = [];
  p.on('console', (m) => { if (m.type() === 'error') fel.push(m.text()) });
  p.on('pageerror', (e) => fel.push('PAGE ' + e.message));
  ctx.on('request', (r) => { const u = r.url(); if (!/^(http:\/\/localhost|data:|blob:)/.test(u)) nat.push(u) });
  const som = async (namn) => { await p.getByLabel('Du ser appen som').selectOption({ label: namn }); await vanta(p, 1100) };
  const flik = async (namn) => { await p.getByRole('navigation', { name: 'Huvudmeny' }).filter({ visible: true }).first().getByRole('button', { name: namn, exact: true }).click(); await vanta(p) };
  const meny = async (rad) => { await flik('Meny'); await p.getByRole('button', { name: new RegExp('^' + rad + '(?!s )') }).click(); await vanta(p, 1000) };
  const main = () => p.locator('main').innerText();

  await p.goto(B + '?visning#idag'); await vanta(p, 1600);

  // ---- Rundturen
  const ruta = await p.locator('section[aria-label="Visningsläge"]').boundingBox();
  ok(ruta.height < 130, 'rundturen är hopfälld och raden överst är låg: ' + Math.round(ruta.height));
  await p.getByRole('button', { name: 'rundtur' }).click(); await vanta(p, 1300);
  ok(await p.getByText('Rundtur, steg 1 av 3').isVisible(), 'rundturen börjar på steg 1');
  ok((await p.getByLabel('Du ser appen som').inputValue()) === 'p4', 'steg 1 visar appen som Johan');
  ok((await main()).includes('Lyftkraft Hiss AB'), 'steg 1 visar den spärrade fakturan på Idag');
  await p.getByRole('button', { name: 'Nästa steg' }).click(); await vanta(p, 1300);
  ok(await p.getByText('Rundtur, steg 2 av 3').isVisible(), 'steg 2');
  ok(await p.getByRole('tab', { name: /Att attestera/ }).isVisible(), 'steg 2 öppnar Fakturor');
  await p.getByRole('button', { name: 'Nästa steg' }).click(); await vanta(p, 1500);
  ok((await main()).includes('Kontrollrapport'), 'steg 3 öppnar kontrollrapporten');
  ok(!(await p.getByRole('button', { name: 'Nästa steg' }).count()), 'sista steget har ingen Nästa');
  await p.getByRole('button', { name: 'Stäng rundturen' }).click(); await vanta(p, 300);
  ok(!(await p.locator('[data-test="rundtur"]').count()) && !(await p.getByRole('button', { name: 'rundtur' }).count()), 'rundturen går att stänga');

  // ---- Attestreglerna: en föreslår, en annan godkänner
  await som('Birgitta Holm, ordförande'); await meny('Föreningen');
  let t = await main();
  ok(/Styrelsemöte \d+ [a-zé]+, § 7/.test(t), 'Föreningen visar var beslutet om attestreglerna står');
  await p.getByRole('button', { name: 'Ändra attestreglerna' }).click(); await vanta(p, 300);
  await p.getByLabel('En attest räcker upp till, i kronor').fill('30000');
  await p.getByRole('button', { name: 'Föreslå de nya reglerna' }).click(); await vanta(p, 400);
  ok((await main()).includes('Skriv var beslutet står'), 'förslaget kräver var beslutet står');
  await p.getByLabel('Var beslutet står').fill('Styrelsemöte 12 januari 2027, § 5');
  await p.getByRole('button', { name: 'Föreslå de nya reglerna' }).click(); await vanta(p, 1000);
  t = await main();
  ok(t.includes('har föreslagit nya regler') && /30\s000/.test(t), 'förslaget visas med den nya gränsen');
  ok(t.includes('Du föreslog reglerna, så en annan ordinarie ledamot godkänner dem.') && !(await p.getByRole('button', { name: 'Godkänn de nya reglerna' }).count()), 'den som föreslog kan inte godkänna');
  ok(t.includes('En attest räcker upp till') && /25\s000/.test(t), 'de gamla reglerna gäller tills någon godkänner');

  await som('Per Åström, suppleant'); await meny('Föreningen');
  ok(!(await p.getByRole('button', { name: 'Godkänn de nya reglerna' }).count()), 'suppleanten kan inte godkänna');
  await som('Gunnar Berglund, revisor'); await meny('Föreningen');
  ok(!(await p.getByRole('button', { name: /Godkänn de nya|Ta bort förslaget|Ändra attestreglerna/ }).count()) && (await main()).includes('har föreslagit nya regler'), 'revisorn ser förslaget men kan inte ändra');

  await som('Anna Ek, kassör'); await meny('Föreningen');
  await p.getByRole('button', { name: 'Godkänn de nya reglerna' }).click(); await vanta(p, 1100);
  t = await main();
  ok(!t.includes('har föreslagit nya regler') && /30\s000/.test(t) && t.includes('Styrelsemöte 12 januari 2027, § 5'), 'kassören godkänner och de nya reglerna gäller');

  await p.getByRole('button', { name: 'Ändra attestreglerna' }).click(); await vanta(p, 300);
  await p.getByLabel('Var beslutet står').fill('Test');
  await p.getByRole('button', { name: 'Föreslå de nya reglerna' }).click(); await vanta(p, 400);
  ok((await main()).includes('Det är redan de regler som gäller'), 'ett förslag utan ändring stoppas');
  await p.getByLabel('En attest räcker upp till, i kronor').fill('20000');
  await p.getByRole('button', { name: 'Föreslå de nya reglerna' }).click(); await vanta(p, 1000);
  await som('Johan Nilsson, ledamot'); await meny('Föreningen');
  await p.getByRole('button', { name: 'Ta bort förslaget' }).click(); await vanta(p, 1000);
  ok(!(await main()).includes('har föreslagit nya regler') && /30\s000/.test(await main()), 'ett förslag går att ta bort och reglerna är kvar');

  // ---- Inställningar
  await flik('Meny');
  ok(!(await p.locator('main').getByRole('button', { name: 'Logga ut', exact: true }).count()), 'Logga ut ligger inte direkt under Meny');
  await p.getByRole('button', { name: /^Inställningar/ }).click(); await vanta(p, 700);
  ok(await p.getByRole('switch', { name: /Kvällsläge/ }).isVisible() && await p.getByRole('button', { name: 'Logga ut', exact: true }).isVisible(), 'Inställningar har kvällsläget och Logga ut');
  await p.getByRole('button', { name: /Tillbaka/ }).first().click(); await vanta(p, 600);
  ok(await p.getByRole('button', { name: /^Inställningar/ }).isVisible(), 'Tillbaka leder till Meny');

  // ---- Ordlistan och den gömda formulärlänken
  await flik('Fakturor');
  const sa = p.getByText('Så fungerar det').first();
  if (await sa.count()) { await sa.click(); await vanta(p, 300) }
  ok((await main()).includes('Bankgiro:') || (await main()).includes('Attest:'), 'Fakturor förklarar orden attest och bankgiro');
  await flik('Ärenden');
  ok(!(await p.getByText(/\?boende=/).isVisible().catch(() => false)), 'länken till sidan för de boende är gömd tills man ber om den');
  await p.getByText('Visa länken').click(); await vanta(p, 300);
  ok(await p.getByText(/\?boende=/).first().isVisible(), 'Visa länken visar den');

  // ---- Inga anrop utanför datorn och inga fel
  ok(nat.length === 0, 'inga anrop lämnar webbläsaren: ' + nat.slice(0, 3).join(' '));
  ok(fel.length === 0, 'inga fel i konsolen: ' + fel.slice(0, 3).join(' | '));

  // ---- Hemsidan och den flyttade prototypen
  const h = await ctx.newPage();
  await h.goto(H); await vanta(h, 800);
  const ord = (await h.locator('main').innerText()).split(/\s+/).filter(Boolean).length;
  ok(ord < 1300, 'hemsidan håller sig under 1300 synliga ord: ' + ord + ' ord');
  ok(!(await h.locator('a[href*="prototyp"]').count()), 'hemsidan länkar inte till prototypen');
  await h.setViewportSize({ width: 1280, height: 900 }); await vanta(h, 400);
  const pris = await h.getByRole('navigation', { name: 'På sidan' }).getByRole('link', { name: 'Priset' }).boundingBox();
  ok(pris && pris.width >= 44 && pris.height >= 44, `länken till priset är minst 44 punkter (${pris && Math.round(pris.width)})`);
  await h.goto(H + 'prototyp/'); await vanta(h, 1800);
  ok(h.url().includes('/app/?visning'), 'den gamla adressen till prototypen leder till visningsläget: ' + h.url());

  await b.close();
  console.log(`\n${n - fail} av ${n} gick igenom`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1) });
