// Sätter textstorlek och kvällsläge innan sidan ritas, så att den inte blinkar ljus.
// Kvällsläget följer telefonens eller datorns inställning tills man har valt själv under Meny.
try {
  var s = localStorage.getItem('valv-storlek')
  if (s) document.documentElement.dataset.size = s
  var k = localStorage.getItem('valv-kvall')
  if (k === '1' || (k === null && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches)) document.documentElement.dataset.theme = 'kvall'
} catch (e) { /* utan lagring används standardläget */ }
