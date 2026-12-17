// Kör axe på sidan mot WCAG 2.2 nivå AA och svarar med fynden, ett per regel, som korta rader.
const kod = require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
module.exports = async function axeFynd(p) {
  await p.evaluate(kod);
  return p.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
    return r.violations.map((v) => `${v.id} (${v.impact}, ${v.nodes.length} st): ` + v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | '));
  });
};
