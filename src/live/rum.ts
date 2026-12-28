// Varje område i appen är ett rum i Styrsams hus, samma hus som på hemsidan. Bilden och färgen överst på sidan
// säger var man är innan man har läst rubriken. Bilderna är tagna ur 3D-modellen (scripts/scen) och är
// beskurna för ett lågt band. ton är rummets väggfärg i skugga och ligger bakom rubriken, så att vit text
// alltid har minst 7:1 i kontrast.
import styrelserum from './rum/styrelserum.webp'
import arkiv from './rum/arkiv.webp'
import kassor from './rum/kassor.webp'
import revisor from './rum/revisor.webp'
import trapphus from './rum/trapphus.webp'
import sparren from './rum/sparren.webp'
import vind from './rum/vind.webp'
import hus from './rum/hus.webp'

export type Rum = { bild: string; ton: string; lage: string }
const RUM = {
  styrelserum: { bild: styrelserum, ton: '#14223F', lage: '50% 62%' },
  arkiv: { bild: arkiv, ton: '#15291B', lage: '50% 45%' },
  kassor: { bild: kassor, ton: '#38200A', lage: '50% 60%' },
  revisor: { bild: revisor, ton: '#361222', lage: '50% 70%' },
  trapphus: { bild: trapphus, ton: '#18291F', lage: '50% 45%' },
  sparren: { bild: sparren, ton: '#131D42', lage: '50% 55%' },
  vind: { bild: vind, ton: '#1B2342', lage: '50% 45%' },
  hus: { bild: hus, ton: '#1A2646', lage: '50% 43%' },
} satisfies Record<string, Rum>

const SIDANS_RUM: Record<string, keyof typeof RUM> = {
  ekonomi: 'kassor', budget: 'kassor', lan: 'kassor', offerter: 'styrelserum', leverantorer: 'sparren', rutin: 'sparren',
  moten: 'styrelserum', protokoll: 'styrelserum', beslut: 'styrelserum', forslag: 'styrelserum', stamma: 'styrelserum', underlag: 'styrelserum',
  dokument: 'arkiv', underhall: 'arkiv', besiktningar: 'arkiv', sok: 'arkiv',
  aret: 'vind', kommande: 'vind',
  avstamning: 'revisor', kontroll: 'revisor', revisorsfragor: 'revisor', forvaltning: 'revisor', jav: 'revisor', behorigheter: 'revisor',
  arenden: 'trapphus', ansokningar: 'trapphus', platser: 'trapphus', nyheter: 'trapphus', styrelsen: 'trapphus', ny: 'trapphus', foreningen: 'trapphus', installningar: 'trapphus', tycktill: 'trapphus', abonnemang: 'trapphus', overlamning: 'trapphus',
  meny: 'hus', styrelsear: 'hus', handelse: 'hus', drift: 'hus',
}
export const rumFor = (sida: string): Rum | null => (SIDANS_RUM[sida] ? RUM[SIDANS_RUM[sida]] : null)
