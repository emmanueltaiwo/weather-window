// Image export only. Preserve generated PNGs and encode a compact set of
// photographs for the gallery so opening it never downloads full scenes.
import { readdir, access } from 'node:fs/promises'
import sharp from 'sharp'
const source = 'art/originals/'
const lagos = ['lagos', 'ajegunle', 'mushin', 'tarkwa', 'makoko', 'oshodi']
const filter = process.argv.slice(2)
for (const file of await readdir(source)) {
  if (!file.endsWith('.png') || file.includes('-clean.')) continue
  const id = file.replace('.png', '')
  if (filter.length && !filter.includes(id.split('-')[0])) continue
  const dest = 'src/assets/' + id + '.webp'
  const clean = source + id + '-clean.png'
  const input = await access(clean).then(
    () => clean,
    () => source + file,
  )
  const { size, width, height } = await sharp(input)
    .webp({ quality: id === 'room' ? 94 : 90, effort: 5, smartSubsample: true, alphaQuality: 98 })
    .toFile(dest)
  if (lagos.includes(id)) {
    await sharp(source + file)
      .resize(456, 304)
      .webp({ quality: 88, smartSubsample: true })
      .toFile('src/assets/' + id + '-thumb.webp')
  }
  console.log(input, width, height, Math.round(size / 1024) + 'KB')
}
