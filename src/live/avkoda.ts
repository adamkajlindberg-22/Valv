// Läser in ett foto, rätt vänt. Äldre Safari kan inte vända bilden själv i createImageBitmap, men gör det i en vanlig bild.
export type Avkodad = { bild: ImageBitmap | HTMLImageElement; width: number; height: number; stang: () => void }

export async function avkoda(fil: Blob): Promise<Avkodad> {
  try {
    const b = await createImageBitmap(fil, { imageOrientation: 'from-image' })
    return { bild: b, width: b.width, height: b.height, stang: () => b.close() }
  } catch { /* prövas som en vanlig bild */ }
  const url = URL.createObjectURL(fil)
  try {
    const b = new Image()
    b.src = url
    await b.decode()
    if (!b.naturalWidth) throw new Error('Bilden går inte att läsa')
    return { bild: b, width: b.naturalWidth, height: b.naturalHeight, stang: () => URL.revokeObjectURL(url) }
  } catch (e) { URL.revokeObjectURL(url); throw e }
}
