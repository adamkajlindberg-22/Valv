// Sätter textstorlek och kvällsläge innan sidan ritas, så att den inte blinkar ljus.
try {
  var s = localStorage.getItem('valv-storlek')
  if (s) document.documentElement.dataset.size = s
  if (localStorage.getItem('valv-kvall') === '1') document.documentElement.dataset.theme = 'kvall'
} catch (e) { /* utan lagring används standardläget */ }
