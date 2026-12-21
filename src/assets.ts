import { locationAt } from './weather'

// Vite emits individual assets on the web and the standalone builder inlines the same files.
const textures = import.meta.glob<string>('./assets/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
})
export function textureUrl(name: string) {
  return textures['./assets/' + name + '.webp']
}
export function loadImage(name: string) {
  const image = new Image()
  image.src = textureUrl(name)
  return image.decode().then(() => image)
}
let metal: HTMLImageElement | undefined
export const material = () => metal
export type Textures = { day: HTMLImageElement; night: HTMLImageElement }
const cache = new Map<string, Promise<Textures>>()
export function cityImages(index: number, area = 0) {
  const { id } = locationAt(index, area)
  if (!cache.has(id)) {
    cache.set(
      id,
      Promise.all([
        loadImage(id),
        loadImage(id + '-lights'),
        id === 'mushin' && !metal
          ? loadImage('enamel')
              .then((v) => {
                metal = v
              })
              .catch(() => {})
          : undefined,
      ])
        .then(([day, night]) => ({ day, night }))
        .catch((e) => {
          cache.delete(id)
          throw e
        }),
    )
  }
  return cache.get(id)!
}
