/* Webbläsarens översättning (Google Översätt i Chrome och Edge) byter ut varje textbit mot en egen: <font><font>text</font></font>.
   React håller kvar den gamla textbiten. Ändras texten sedan, till exempel från ”Har väntat i 6 dagar” till ”Kom in 26 december”,
   skrivs det nya i en bit som inte längre syns, och sidan fortsätter att visa det gamla. Tas texten bort kan hela sidan stanna.

   Här hålls reda på vilken bit som ersattes av vilken. När appen ändrar eller tar bort en ersatt text läggs den först tillbaka på
   sin plats. Översättningen ser den nya texten och översätter den igen. Utan översättning görs ingenting. */
export function startaOversattningsskydd() {
  const ersatt = new WeakMap<Text, Element>()
  let lagad = false

  const tillbaka = (t: Text) => {
    const font = ersatt.get(t)
    if (!font) return
    ersatt.delete(t)
    if (!t.parentNode && font.parentNode) bytUt.call(font.parentNode, t, font)
  }
  const bytUt = Node.prototype.replaceChild

  const laga = () => {
    lagad = true
    for (const [typ, namn] of [[Node.prototype, 'nodeValue'], [CharacterData.prototype, 'data'], [Node.prototype, 'textContent']] as const) {
      const d = Object.getOwnPropertyDescriptor(typ, namn)
      if (!d?.set) continue
      const satt = d.set
      Object.defineProperty(typ, namn, { ...d, set(this: Node, v: string) { if (this.nodeType === 3) tillbaka(this as Text); satt.call(this, v) } })
    }
    const taBort = Node.prototype.removeChild, laggIn = Node.prototype.insertBefore
    Node.prototype.removeChild = function <T extends Node>(this: Node, barn: T): T {
      if (barn.nodeType === 3) tillbaka(barn as unknown as Text)
      return taBort.call(this, barn) as T
    }
    Node.prototype.insertBefore = function <T extends Node>(this: Node, ny: T, fore: Node | null): T {
      if (fore?.nodeType === 3) tillbaka(fore as Text)
      return laggIn.call(this, ny, fore) as T
    }
  }

  new MutationObserver((andringar) => {
    for (const a of andringar) {
      for (const bort of a.removedNodes) {
        if (bort.nodeType !== 3 || bort.parentNode) continue
        // Antingen byts biten ut i ett steg, eller så läggs den nya in bredvid och den gamla tas bort efteråt.
        const font = [...a.addedNodes, a.previousSibling, a.nextSibling].find((n) => n instanceof HTMLElement && n.tagName === 'FONT')
        if (!font) continue
        ersatt.set(bort as Text, font as Element)
        if (!lagad) laga()
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true })
}
