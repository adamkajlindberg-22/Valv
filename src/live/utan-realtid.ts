// Styrsam hämtar när någon öppnar en sida eller kommer tillbaka till den, och håller ingen ständig förbindelse med
// databasen. Supabase tar ändå med den delen, och den är stor. Vid bygget byts den mot den här (vite.config.ts), så att
// appen öppnas snabbare. Behöver något lyssna i realtid längre fram tas bytet bort där.
export class RealtimeClient {
  setAuth() { return Promise.resolve() }
  getChannels(): never[] { return [] }
  removeChannel() { return Promise.resolve('ok') }
  removeAllChannels(): Promise<never[]> { return Promise.resolve([]) }
  channel(): never { throw new Error('Realtid ingår inte i bygget. Se vite.config.ts') }
}
