// Färdiga svar på det medlemmar oftast frågar styrelsen om. De är en början: styrelsen läser igenom och ändrar
// efter föreningens stadgar och det som gäller i huset innan svaret går iväg.

export type Svarsmall = { id: string; namn: string; text: string }

export const SVARSMALLAR: Svarsmall[] = [
  {
    id: 'fel', namn: 'Felanmälan',
    text: 'Tack för felanmälan. Styrelsen har tagit emot den och kontaktar den som ska åtgärda felet. Vi hör av oss när det är klart, eller om vi behöver komma in i lägenheten.',
  },
  {
    id: 'vatten', namn: 'Vattenskada',
    text: 'Tack för att du hörde av dig. Stäng av vattnet om det fortfarande läcker, och ring föreningens jour om det är akut.\n\nStyrelsen ber en fackman undersöka var läckan kommer ifrån. Vem som står för kostnaden beror på var skadan har uppstått och vad stadgarna säger om underhållsansvaret. Kontakta också ditt eget försäkringsbolag, eftersom bostadsrättstillägget ofta täcker det som är ditt ansvar.\n\nVi återkommer när vi vet mer.',
  },
  {
    id: 'storning', namn: 'Störningar',
    text: 'Tack för att du berättade. Styrelsen tar störningar på allvar.\n\nSkriv gärna ner datum, tid och vad du har hört. Det hjälper styrelsen om vi behöver gå vidare. Vi kontaktar den det gäller. Vi kan inte berätta vad som sägs i det samtalet, men vi hör av oss om vi behöver veta mer.\n\nVid hot eller fara, ring 112.',
  },
  {
    id: 'andrahand', namn: 'Andrahandsuthyrning',
    text: 'Tack för din fråga. För att hyra ut lägenheten i andra hand behöver du styrelsens tillstånd i förväg.\n\nAnsök i formuläret där du skriver till styrelsen och välj Jag vill hyra ut i andra hand. Där svarar du på varför du vill hyra ut, vem som ska hyra och från vilken dag till vilken. Styrelsen tar upp ansökan på nästa möte och svarar skriftligt.',
  },
  {
    id: 'renovering', namn: 'Renovering',
    text: 'Tack för att du hör av dig innan du börjar. Vissa ändringar i lägenheten kräver styrelsens tillstånd, till exempel ingrepp i bärande väggar, ändringar av vatten, avlopp, el och ventilation och nya badrum.\n\nAnsök i formuläret där du skriver till styrelsen och välj Jag vill bygga om. Där beskriver du vad du vill göra och vem som gör arbetet. Börja inte förrän du har fått svar.',
  },
  {
    id: 'avgift', namn: 'Avgiften',
    text: 'Tack för din fråga om avgiften. Årsavgiften bestäms av styrelsen utifrån budgeten, som ska räcka till räntor, drift och sparande till underhåll.\n\nMer om föreningens ekonomi står i årsredovisningen. Du är välkommen att ställa frågor på föreningsstämman.',
  },
  {
    id: 'nycklar', namn: 'Nycklar och taggar',
    text: 'Tack för att du hörde av dig. Nya nycklar och taggar beställs genom styrelsen, så att föreningen vet vilka som finns.\n\nHar du tappat en nyckel eller tagg, berätta när och var, så spärrar vi den.',
  },
]

// Mallens text sätts in mellan hälsningen och underskriften. Har ledamoten redan skrivit något hamnar mallen
// före underskriften, så att inget som är skrivet försvinner.
export function medMall(nuvarande: string, tom: string, mall: string): string {
  if (!nuvarande.trim() || nuvarande === tom) {
    const [hej, ...rest] = tom.split('\n\n\n\n')
    return rest.length ? `${hej}\n\n${mall}\n\n${rest.join('\n\n')}` : `${mall}\n\n${tom}`.trim()
  }
  const i = nuvarande.lastIndexOf('\n\nHälsningar')
  return i >= 0 ? `${nuvarande.slice(0, i).trimEnd()}\n\n${mall}${nuvarande.slice(i)}` : `${nuvarande.trimEnd()}\n\n${mall}`
}
