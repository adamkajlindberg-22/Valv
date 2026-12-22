// Hemsidan ligger på roten och appen under app/. Hemsidan visas först för alla som går in på adressen.
// Bara gamla länkar till appen (visning, formulär, inbjudan, inloggningslänkar) och den som öppnar
// ikonen på hemskärmen och redan är inloggad skickas vidare till appen innan hemsidan ritas.
// Med ?hem i adressen visas hemsidan ändå. Knapparna Logga in heter Öppna Styrsam för den som är inloggad.
(function () {
  var inloggad = false
  try {
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i) || ''
      if (/^sb-.+-auth-token$/.test(k)) inloggad = true
    }
  } catch (e) { /* utan lagring vet vi inte, och då visas hemsidan */ }
  try {
    var q = new URLSearchParams(location.search)
    if (!q.has('hem')) {
      var h = location.hash.replace(/^#/, '')
      var egna = ['', 'topp', 'innehall', 'for-vem', 'ingar', 'film', 'vardag', 'pris', 'sakerhet', 'fragor', 'kontakt', 'registrera', 'sa-fungerar-det', 'inte', 'bedragerier', 'trapphuset', 'kassoren', 'sparren', 'protokollet', 'arkivet', 'revisorn', 'vinden']
      var hemskarm = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true
      var appen = q.has('visning') || q.has('formular') || q.has('inbjudan') || q.has('arende') || q.has('boende') || q.has('nyheter') || egna.indexOf(h) === -1 || (hemskarm && inloggad)
      if (appen) {
        document.documentElement.style.visibility = 'hidden'
        location.replace('app/' + location.search + location.hash)
        return
      }
    }
  } catch (e) { /* går något fel visas hemsidan */ }
  if (!inloggad) return
  var byt = function () {
    var a = document.querySelectorAll('a[data-inloggning]')
    for (var j = 0; j < a.length; j++) { a[j].textContent = 'Öppna Styrsam'; a[j].setAttribute('href', './app/') }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', byt)
  else byt()
})()
