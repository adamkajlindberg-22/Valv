// Kom ihåg när startbilden syntes, och säg vad som hänt om appen inte öppnas.
// Ligger i en egen fil så att säkerhetspolicyn kan förbjuda skript skrivna direkt i sidan.
// Skriven så att också gamla webbläsare kan läsa den.
(function () {
  var e = document.getElementById('start')
  if (!e) return
  e.addEventListener('animationstart', function (h) { if (h.target === e && !window.valvStartSyns) window.valvStartSyns = performance.now() })
  var tom = function () { var r = document.getElementById('root'); return !!e.parentNode && (!r || !r.firstChild) }
  // Samma gräns som i scripts/webblasare.ts: Safari 15.4 och motsvarande.
  var gammal = typeof Array.prototype.at !== 'function' || typeof structuredClone !== 'function'
  var sagt = false
  var sag = function (text, knapp) {
    if (sagt || !tom()) return
    sagt = true
    var p = document.createElement('p')
    p.className = 'rad'
    p.appendChild(document.createTextNode(text))
    e.appendChild(p)
    if (!knapp) return
    var b = document.createElement('button')
    b.type = 'button'
    b.appendChild(document.createTextNode('Ladda om sidan'))
    b.addEventListener('click', function () { location.reload() })
    e.appendChild(b)
  }
  if (gammal) {
    window.addEventListener('load', function () {
      setTimeout(function () {
        sag('Webbläsaren är för gammal för Styrsam. Uppdatera telefonen eller datorn, eller logga in från en nyare. På iPhone och iPad behövs iOS 15.4 eller senare.')
      }, 1000)
    })
  }
  setTimeout(function () {
    if (tom()) sag('Det tar längre tid än vanligt att öppna Styrsam. Det beror oftast på nätet.', true)
    else if (e.parentNode) e.remove()
  }, 8000)
})()
