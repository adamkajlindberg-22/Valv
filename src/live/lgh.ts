// En bostad så som man säger den. Lägenheten är oftast ett nummer, men i en samfällighet är det en adress
// eller en fastighet, och en del skriver själva Lgh 1203. Då behövs inte ordet lägenhet framför.
export const lgh = (x: string) => (/\p{L}{3,}/u.test(x) ? x.trim() : `lägenhet ${x.trim()}`)
export const Lgh = (x: string) => lgh(x).replace(/^./, (t) => t.toUpperCase())
