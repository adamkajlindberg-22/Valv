// Låtsas att mönster med "inte direkt efter" inte går att läsa, som i Safari före 16.4. Se src/live/monster.ts.
const Riktig = globalThis.RegExp
globalThis.RegExp = class extends Riktig {
  constructor(kalla, flaggor) {
    if (String(kalla instanceof Riktig ? kalla.source : kalla).includes('(?<!')) throw new SyntaxError('Invalid regular expression: invalid group specifier name')
    super(kalla, flaggor)
  }
}
