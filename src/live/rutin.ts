// Föreningens rutin mot bedrägerier, skriven utifrån föreningens egna attestregler.
// Versionen ändras när reglerna ändras, så att styrelsen läser om rutinen då.

// En samfällighet anmäler styrelsen till Lantmäteriet, en bostadsrättsförening till Bolagsverket.
export type Regler = { grans: number; suppleanter: boolean; samfallighet?: boolean }

const kr = (n: number) => `${Math.round(n).toLocaleString('sv-SE')} kr`

// Höj v när texten i rutinen ändras på ett sätt som styrelsen behöver läsa.
export const rutinVersion = (r: Regler) => `g${Math.round(r.grans)}-s${r.suppleanter ? 1 : 0}-v1`

export type Avsnitt = { rubrik: string; punkter: string[] }

export function rutinText(r: Regler): Avsnitt[] {
  return [
    {
      rubrik: 'Fakturor',
      punkter: [
        'Varje faktura läggs in i Styrsam innan den betalas, också fakturor som kommer på papper.',
        'Den som lägger in en faktura attesterar den inte. En annan ledamot gör det.',
        `En faktura över ${kr(r.grans)} attesteras av två ledamöter.`,
        r.suppleanter ? 'Suppleanter får attestera, enligt styrelsens beslut.' : 'Suppleanter attesterar inte.',
        'Varje faktura ska ha ett svar på vad den gäller: ett avtal, ett beslut eller vem i styrelsen som beställde. Föreningen betalar inte för något som ingen har beställt.',
        'Den som har jäv mot en leverantör attesterar inte leverantörens fakturor. Varje ledamot lämnar en jävsdeklaration om året.',
      ],
    },
    {
      rubrik: 'Bankgiron',
      punkter: [
        'Ett nytt eller ändrat bankgiro gäller inte förrän någon har ringt leverantören på numret i avtalet. Aldrig på numret i fakturan eller i ett mejl.',
        'Ett nytt bankgiro godkänns av en annan ledamot än den som lade in det.',
      ],
    },
    {
      rubrik: 'Mejl och telefon',
      punkter: [
        'Föreningen betalar aldrig något bara för att någon ber om det i ett mejl, ett sms eller ett samtal. Det gäller också när avsändaren ser ut att vara ordföranden, förvaltaren eller en känd leverantör.',
        'Ingen i styrelsen ber en annan ledamot att betala något i hemlighet eller i all hast.',
        'Styrsam ber dig aldrig att lämna ut en kod i ett mejl eller ett samtal, och byter aldrig sitt bankgiro i ett mejl. Koden för att logga in skriver du bara in i Styrsam.',
      ],
    },
    {
      rubrik: 'Behörigheter',
      punkter: [
        'Styrelsen vet vem som kan betala från föreningens konto, vem som har föreningens kort och vem som tecknar firman.',
        'När någon lämnar styrelsen tas behörigheterna bort samma vecka, och en annan ledamot bekräftar det i Styrsam.',
        `Efter varje stämma kontrollerar styrelsen att styrelsen och firmatecknarna stämmer hos ${r.samfallighet ? 'Lantmäteriet' : 'Bolagsverket'}.`,
      ],
    },
    {
      rubrik: 'Om något har hänt',
      punkter: [
        'Betala inte. Ring banken direkt om något redan är betalt.',
        'Anmäl till polisen på polisen.se eller 114 14.',
        'Berätta för resten av styrelsen och för revisorn.',
      ],
    },
  ]
}

// Det ledamoten gör när ett mejl ber om en betalning.
export const MEJL_OM_BETALNING = [
  'Betala inte, och svara inte på mejlet.',
  'Ring avsändaren på ett nummer du redan har, till exempel numret i avtalet eller i styrelsens lista. Inte numret i mejlet.',
  'Lägg in fakturan i Styrsam om den är riktig. Då kontrolleras bankgirot och en annan ledamot attesterar.',
  'Berätta för resten av styrelsen, så att ingen annan betalar i stället.',
  'Har föreningen redan betalat: ring banken direkt och anmäl till polisen på polisen.se eller 114 14.',
]
