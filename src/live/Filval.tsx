// Filväljare med svensk text oavsett webbläsarens språk. Används inuti Falt, vars label öppnar väljaren.
// Själva fältet är osynligt men nåbart med tangentbordet, och ringen syns runt knappen när det har fokus.
export function Filval({ fil, valj }: { fil: File | null; valj: (f: File | null) => void }) {
  return (
    <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <input type="file" accept="application/pdf,image/*" onChange={(e) => valj(e.target.files?.[0] ?? null)} className="peer sr-only" />
      <span className="inline-flex min-h-12 cursor-pointer items-center rounded-full border border-kontroll bg-card px-5 font-bold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink">
        {fil ? 'Välj en annan fil' : 'Välj foto eller fil'}
      </span>
      <span className="min-w-0 break-all text-muted">{fil ? fil.name : 'Ingen fil vald ännu'}</span>
    </span>
  )
}
