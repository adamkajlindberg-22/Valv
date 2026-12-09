// Kom ihåg när startbilden syntes, och ta bort den om appen inte har gjort det inom åtta sekunder.
// Ligger i en egen fil så att säkerhetspolicyn kan förbjuda skript skrivna direkt i sidan.
(function () {
  var e = document.getElementById('start')
  if (!e) return
  e.addEventListener('animationstart', function (h) { if (h.target === e && !window.valvStartSyns) window.valvStartSyns = performance.now() })
  setTimeout(function () { if (e.parentNode) e.remove() }, 8000)
})()
