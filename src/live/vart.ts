// Var i Styrsam man gör en uppgift ur Årets uppgifter. Ett ord i uppgiften räcker, så det gäller också dem man skriver själv.
const VART: [RegExp, string, string][] = [
  [/budget|årsavgift/i, 'budget', 'Öppna budgeten'],
  [/attestlista|kontoutdrag|föreningens konto/i, 'avstamning', 'Stäm av mot banken'],
  [/årsredovisning|förvaltningsberättelse/i, 'forvaltning', 'Se underlaget'],
  [/stämma/i, 'stamma', 'Gå till stämman'],
  [/behörighet/i, 'behorigheter', 'Se behörigheterna'],
  [/jäv/i, 'jav', 'Lämna deklarationen'],
  [/underhållsplan/i, 'underhall', 'Öppna planen'],
  [/försäkring|stadgar/i, 'dokument', 'Gå till dokumenten'],
  [/ventilation|ovk\b|energideklaration|brandskydd|hiss|besikt/i, 'besiktningar', 'Se besiktningarna'],
  [/\blån|ränta/i, 'lan', 'Se lånen'],
]
export const vart = (text: string): { sida: string; knapp: string } | null => {
  const t = VART.find(([re]) => re.test(text))
  return t ? { sida: t[1], knapp: t[2] } : null
}
