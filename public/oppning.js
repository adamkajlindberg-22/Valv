// Öppningen: loggan ritas fram, namnet tonar fram och skärmen lyfts undan. Visas en gång per besök,
// på hemsidan eller i appen, och går att hoppa över med ett tryck eller en tangent.
// Den visas inte för den som har bett om mindre rörelse, inte när en länk från ett mejl eller en QR-kod
// ska öppna något direkt (formuläret, ett ärende, en inbjudan, en plats i kön, sidan för de boende), och inte i automatiska tester.
// Ligger i en egen fil så att säkerhetspolicyn kan förbjuda skript skrivna direkt i sidan.
(function () {
  var NYCKEL = 'styrsam-oppning'
  try {
    // Automatiska tester ser inte öppningen, utom kontrollen oppning.cjs som ber om den.
    if (navigator.webdriver && !window.styrsamVisaOppning) return
    if (sessionStorage.getItem(NYCKEL)) return
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    var q = new URLSearchParams(location.search)
    if (q.has('formular') || q.has('inbjudan') || q.has('arende') || q.has('boende') || q.has('nyheter') || q.has('ko') || q.has('plats')) return
    if (document.documentElement.style.visibility === 'hidden') return
  } catch (e) { return }

  var stil = document.createElement('style')
  stil.textContent = [
    '#oppning{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;',
    'background:radial-gradient(120% 80% at 50% 45%,#141C33 0%,#0B1020 60%,#070A15 100%);color:#EFEEE8;',
    'transition:opacity .6s cubic-bezier(.4,0,.2,1),visibility 0s .6s;cursor:default;-webkit-tap-highlight-color:transparent}',
    '#oppning .op-inne{display:flex;flex-direction:column;align-items:center;gap:26px;transition:transform .6s cubic-bezier(.4,0,.2,1),opacity .3s ease-out}',
    '#oppning .op-glod{position:absolute;transition:opacity .3s ease-out;width:340px;height:340px;border-radius:50%;',
    'background:radial-gradient(closest-side,rgba(201,164,90,.075),rgba(201,164,90,0));opacity:0;animation:op-in 1.4s ease-out .2s forwards}',
    '#oppning .op-marke{width:84px;height:84px;overflow:visible}',
    '#oppning .op-marke path{fill:none;stroke:#C9A45A;stroke-width:1.25;stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:1}',
    '#oppning .op-a{animation:op-rita .8s cubic-bezier(.65,0,.35,1) .12s forwards}',
    '#oppning .op-b{animation:op-rita .75s cubic-bezier(.65,0,.35,1) .42s forwards}',
    '#oppning .op-ord{width:196px;margin-bottom:-14px;height:auto;fill:#EFEEE8;clip-path:inset(0 100% 0 0);animation:op-visa .9s cubic-bezier(.65,0,.35,1) .7s forwards}',
    '#oppning .op-linje{width:0;height:1px;background:linear-gradient(90deg,rgba(201,164,90,0),#C9A45A,rgba(201,164,90,0));animation:op-linje .8s cubic-bezier(.65,0,.35,1) 1.05s forwards}',
    '#oppning.op-ut{opacity:0;visibility:hidden}',
    '#oppning.op-ut .op-inne,#oppning.op-ut .op-glod{transform:translateY(-10px) scale(1.015);opacity:0}',
    '#oppning.op-snabb{transition-duration:.25s,0s;transition-delay:0s,.25s}',
    '@keyframes op-rita{to{stroke-dashoffset:0}}',
    '@keyframes op-visa{to{clip-path:inset(0 0 0 0)}}',
    '@keyframes op-linje{to{width:132px}}',
    '@keyframes op-in{to{opacity:1}}'
  ].join('')
  document.head.appendChild(stil)

  var e = document.createElement('div')
  e.id = 'oppning'
  e.setAttribute('aria-hidden', 'true')
  e.innerHTML =
    '<span class="op-glod"></span><div class="op-inne">' +
    '<svg class="op-marke" viewBox="0 0 32 32"><path class="op-a" pathLength="1" d="M20.1 7.2A5.4 5.4 0 1 0 16 16"/>' +
    '<path class="op-b" pathLength="1" d="M16 16A5.4 5.4 0 1 1 11.9 24.8"/></svg>' +
    '<svg class="op-ord" viewBox="20 -730 3280 970"><path d="M106 -212 38 -166Q61 -120 98 -80Q134 -39 182 -14Q231 10 288 10Q330 10 368 -4Q407 -18 438 -44Q468 -70 486 -107Q503 -144 503 -190Q503 -238 486 -272Q469 -307 442 -332Q416 -356 385 -372Q354 -388 326 -398Q265 -419 230 -440Q194 -462 179 -486Q164 -511 164 -540Q164 -574 190 -602Q216 -629 273 -629Q314 -629 342 -613Q371 -597 391 -572Q411 -547 424 -521L497 -563Q480 -600 450 -634Q420 -667 378 -688Q335 -710 278 -710Q219 -710 173 -686Q127 -663 101 -622Q75 -581 75 -529Q75 -481 94 -448Q112 -415 141 -392Q170 -370 202 -356Q234 -341 260 -332Q300 -318 336 -300Q371 -283 393 -255Q415 -227 415 -180Q415 -132 381 -101Q347 -70 291 -70Q249 -70 216 -88Q183 -106 156 -138Q130 -170 106 -212Z M573 -460V-385H803V-460ZM648 -620V0H728V-620Z M1268 -460H1178L1036 -104L1069 -100L923 -460H828L1004 -65L878 220H968Z M1443 -460H1363V0H1443ZM1582 -372 1626 -438Q1608 -457 1586 -464Q1565 -470 1540 -470Q1508 -470 1477 -445Q1446 -420 1426 -378Q1407 -335 1407 -280H1443Q1443 -313 1450 -339Q1456 -365 1473 -380Q1490 -395 1520 -395Q1540 -395 1553 -390Q1566 -384 1582 -372Z M1745 -141 1682 -102Q1695 -75 1720 -49Q1746 -23 1783 -6Q1820 10 1866 10Q1937 10 1980 -30Q2024 -70 2024 -130Q2024 -171 2004 -197Q1985 -223 1952 -242Q1919 -260 1879 -276Q1855 -286 1833 -297Q1811 -308 1797 -322Q1783 -336 1783 -354Q1783 -377 1801 -388Q1819 -399 1844 -399Q1880 -399 1908 -382Q1937 -365 1956 -339L2020 -380Q2006 -406 1981 -426Q1956 -446 1924 -458Q1891 -470 1854 -470Q1817 -470 1782 -457Q1748 -444 1726 -417Q1705 -390 1705 -349Q1705 -309 1726 -282Q1746 -256 1776 -240Q1807 -223 1837 -211Q1864 -201 1888 -190Q1912 -178 1928 -162Q1943 -145 1943 -121Q1943 -94 1924 -78Q1904 -63 1870 -63Q1842 -63 1818 -74Q1795 -84 1777 -102Q1759 -120 1745 -141Z M2185 -142Q2185 -167 2197 -185Q2209 -203 2234 -213Q2258 -223 2297 -223Q2339 -223 2376 -212Q2413 -202 2448 -178V-225Q2441 -234 2421 -248Q2401 -263 2368 -274Q2334 -286 2284 -286Q2199 -286 2152 -246Q2104 -205 2104 -138Q2104 -91 2126 -58Q2148 -25 2184 -8Q2221 10 2263 10Q2301 10 2340 -4Q2378 -18 2404 -47Q2431 -76 2431 -120L2415 -180Q2415 -144 2398 -116Q2380 -89 2350 -74Q2321 -59 2284 -59Q2255 -59 2232 -68Q2210 -78 2198 -97Q2185 -116 2185 -142ZM2173 -354Q2184 -362 2203 -373Q2222 -384 2250 -392Q2277 -400 2311 -400Q2332 -400 2351 -396Q2370 -392 2384 -383Q2399 -374 2407 -358Q2415 -343 2415 -319V0H2495V-330Q2495 -375 2472 -406Q2450 -437 2410 -454Q2369 -470 2315 -470Q2251 -470 2206 -451Q2160 -432 2134 -413Z M3280 -290Q3280 -347 3262 -388Q3245 -428 3212 -449Q3179 -470 3132 -470Q3086 -470 3050 -448Q3014 -427 2990 -384Q2974 -425 2940 -448Q2905 -470 2857 -470Q2814 -470 2782 -451Q2751 -432 2730 -393V-460H2650V0H2730V-280Q2730 -316 2743 -342Q2756 -368 2780 -382Q2804 -395 2837 -395Q2882 -395 2904 -367Q2925 -339 2925 -280V0H3005V-280Q3005 -316 3018 -342Q3031 -368 3055 -382Q3079 -395 3112 -395Q3157 -395 3178 -367Q3200 -339 3200 -280V0H3280Z"/></svg>' +
    '<span class="op-linje"></span></div>'
  document.body.insertBefore(e, document.body.firstChild)

  // Statusraden på telefonen får samma färg som öppningen medan den syns.
  var farg = document.querySelector('meta[name="theme-color"]')
  var fore = farg && farg.getAttribute('content')
  if (farg) farg.setAttribute('content', '#0B1020')

  var klar = false
  function sluta(snabbt) {
    if (klar) return
    klar = true
    try { sessionStorage.setItem(NYCKEL, '1') } catch (x) { /* utan lagring visas den igen nästa gång */ }
    if (snabbt) e.classList.add('op-snabb')
    e.classList.add('op-ut')
    if (farg && fore) farg.setAttribute('content', fore)
    setTimeout(function () { if (e.parentNode) e.remove(); if (stil.parentNode) stil.remove() }, snabbt ? 300 : 750)
    window.removeEventListener('pointerdown', hoppa, true)
    window.removeEventListener('keydown', hoppa, true)
  }
  function hoppa() { sluta(true) }
  window.addEventListener('pointerdown', hoppa, true)
  window.addEventListener('keydown', hoppa, true)
  setTimeout(function () { sluta(false) }, 2100)
})()
