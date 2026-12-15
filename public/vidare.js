// Hemsidan ligger på roten och appen under app/. Den som kommer hit med en gammal länk till appen,
// från ikonen på hemskärmen eller redan inloggad skickas vidare till appen innan hemsidan ritas.
// Med ?hem i adressen visas hemsidan ändå.
(function () {
  try {
    var q = new URLSearchParams(location.search)
    if (q.has('hem')) return
    var h = location.hash.replace(/^#/, '')
    var egna = ['', 'topp', 'innehall', 'for-vem', 'ingar', 'film', 'vardag', 'pris', 'sakerhet', 'fragor', 'kontakt', 'sa-fungerar-det', 'inte']
    var hemskarm = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true
    var inloggad = false
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i) || ''
        if (/^sb-.+-auth-token$/.test(k)) inloggad = true
      }
    } catch (e) { /* utan lagring vet vi inte, och då visas hemsidan */ }
    var appen = q.has('visning') || q.has('formular') || q.has('inbjudan') || egna.indexOf(h) === -1 || hemskarm || inloggad
    if (appen) {
      document.documentElement.style.visibility = 'hidden'
      location.replace('app/' + location.search + location.hash)
    }
  } catch (e) { /* går något fel visas hemsidan */ }
})()
