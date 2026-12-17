const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const fel = []; p.on('console', (m) => m.type() === 'error' && fel.push(m.text()));
  
  await p.setContent('<iframe src="http://localhost:4180/" width="400" height="600"></iframe><iframe src="http://localhost:4174/#idag" width="400" height="600"></iframe>'); await p.waitForTimeout(2500);
  const [live, proto] = p.frames().slice(1);
  console.log((await live.getByText('Styrsam öppnas i ett eget fönster').isVisible()) ? 'OK   den riktiga appen vägrar att visas i en ram' : 'FEL  riktiga appen i ram');
  console.log((await proto.locator('main').count()) && !(await proto.getByText('öppnas i ett eget fönster').count()) ? 'OK   prototypen visas i en ram' : 'FEL  prototypen i ram');
  console.log(fel.join('\n')); console.log((await live.locator('body').innerText()).slice(0,200)); console.log('konsol:', fel.filter((t) => /Content Security Policy/.test(t)).length, 'CSP-fel');
  await b.close();
})();
