// Huset överst: fönster tänds och släcks, etiketten flyttas till fönstret och står inom scenen.
const { chromium } = require('playwright');
let fel = 0; const ok = (v, t) => { console.log((v ? 'OK   ' : 'FEL  ') + t); if (!v) fel++ };
(async () => {
  const b = await chromium.launch();
  for (const [namn, vp] of [['mobil', { width: 360, height: 740 }], ['dator', { width: 1440, height: 900 }]]) {
    const p = await (await b.newContext({ viewport: vp })).newPage();
    await p.goto('http://127.0.0.1:4190/?hem'); await p.waitForTimeout(800);
    const fore = await p.locator('.hs-scen .hus-f.tand').count();
    await p.waitForTimeout(4500);
    const tand = await p.evaluate(() => [...document.querySelectorAll('.hs-scen .hus-f')].map((f) => f.classList.contains('tand') ? 1 : 0).join(''));
    await p.waitForTimeout(3400);
    const tand2 = await p.evaluate(() => [...document.querySelectorAll('.hs-scen .hus-f')].map((f) => f.classList.contains('tand') ? 1 : 0).join(''));
    ok(tand !== tand2, `${namn}: fönstren byts med tiden`);
    ok((tand2.match(/1/g) || []).length === fore, `${namn}: lika många fönster lyser (${fore})`);
    const e = await p.evaluate(() => { const s = document.querySelector('.hs-scen').getBoundingClientRect(); const e = document.querySelector('.hs-etikett').getBoundingClientRect(); return { inne: e.left >= s.left - 1 && e.right <= s.right + 1, syns: document.querySelector('.hs-etikett').classList.contains('syns'), text: document.querySelector('.hs-etikett-text').textContent } });
    ok(e.inne, `${namn}: etiketten står inom scenen`);
    ok(!!e.text, `${namn}: etiketten säger vad som blev klart (${e.text})`);
    ok(await p.locator('.hs-etikett').getAttribute('aria-hidden') === 'true', `${namn}: etiketten läses inte upp`);
    await p.close();
  }
  const p = await (await b.newContext({ viewport: { width: 390, height: 800 }, reducedMotion: 'reduce' })).newPage();
  await p.goto('http://127.0.0.1:4190/?hem'); await p.waitForTimeout(800);
  const a = await p.evaluate(() => [...document.querySelectorAll('.hs-scen .hus-f')].map((f) => +f.classList.contains('tand')).join(''));
  await p.waitForTimeout(4500);
  const c = await p.evaluate(() => [...document.querySelectorAll('.hs-scen .hus-f')].map((f) => +f.classList.contains('tand')).join(''));
  ok(a === c, 'minskade rörelser: fönstren står stilla');
  ok(!(await p.locator('.hs-etikett').isVisible()), 'minskade rörelser: ingen etikett');
  for (const id of ['for-vem', 'ingar', 'film', 'vardag', 'pris', 'fragor', 'kontakt']) {
    const q = await (await b.newContext()).newPage(); await q.goto('http://127.0.0.1:4190/#' + id); await q.waitForTimeout(500);
    ok(!q.url().includes('/app/'), `länken #${id} stannar på hemsidan`); await q.close();
  }
  await b.close(); console.log(fel ? fel + ' fel' : 'Allt gick igenom'); process.exit(fel ? 1 : 0);
})();
