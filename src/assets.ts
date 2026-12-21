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
export function loadImage(name: string, small = false, priority: 'auto' | 'high' | 'low' = 'auto') {
  const image = new Image()
  image.fetchPriority = priority
  const url = textureUrl(name)
  image.src = small ? url.replace(/\.webp$/, '.small.webp') : url
  return image.decode().then(() => image)
}
let metal: HTMLImageElement | undefined
export const material = () => metal
export type Textures = { day: HTMLImageElement; night: HTMLImageElement; refine?: () => Promise<Textures> }
const cache = new Map<string, Promise<Textures>>()
export const hosted = import.meta.env.PROD && /^https?:/.test(textureUrl('lagos'))

async function background(id: string, small: boolean): Promise<Textures> {
  const priority = small ? 'high' : hosted ? 'low' : 'auto'
  const [day, night] = await Promise.all([
    loadImage(id, small, priority),
    loadImage(id + '-lights', small, priority),
    !small && id === 'mushin' && !metal
      ? loadImage('enamel', false, priority)
          .then((v) => {
            metal = v
          })
          .catch(() => {})
      : undefined,
  ])
  return { day, night }
}

async function prepare(id: string) {
  if (!hosted) return background(id, false)
  // Neither the first forecast nor the animated actors need to wait for
  // both full-size textures on a slow connection.
  const initial = await background(id, true).catch(() => undefined)
  if (!initial) return background(id, false)
  let full: Promise<Textures> | undefined
  initial.refine = () =>
    (full ??= background(id, false)
      .then((result) => {
        cache.set(id, Promise.resolve(result))
        return result
      })
      .catch((error) => {
        full = undefined
        throw error
      }))
  return initial
}

export function cityImages(index: number, area = 0) {
  const { id } = locationAt(index, area)
  if (!cache.has(id)) {
    cache.set(
      id,
      prepare(id).catch((e) => {
        cache.delete(id)
        throw e
      }),
    )
  }
  return cache.get(id)!
}
