import { Motion } from './motion'
import { CanvasView } from './canvas'
import { Air } from './air'
import { Water } from './water'
import type { Textures } from './assets'
import { createGL } from './gl'
import { cities, lagosViews, phase, type Weather } from './weather'

export function newCanvas(w = 1, h = 1) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas
}
export function fitCanvas(canvas: HTMLCanvasElement, scale = 1, limit = 1900000) {
  const width = canvas.clientWidth,
    height = canvas.clientHeight
  if (width < 1 || height < 1) return false
  const factor = Math.min(window.devicePixelRatio * scale, Math.sqrt(limit / (width * height)), 3)
  const w = Math.round(width * factor),
    h = Math.round(height * factor)
  if (canvas.width === w && canvas.height === h) return false
  canvas.width = w
  canvas.height = h
  return true
}
export type Frame = {
  city: number
  area: number
  weather: Weather
  time: number
  dt: number
  flash: number
  fog: number
  eye: number[]
  reduce: boolean
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
  })
  let gl: ReturnType<typeof createGL> | undefined
  let fallback: CanvasView | undefined
  let lastImages: Textures | undefined
  let upgrading: Textures | undefined
  function useCanvas() {
    if (fallback) return
    gl = undefined
    if (context) {
      // A canvas bound to a lost GL context cannot be rebound to Canvas 2D.
      const replacement = canvas.cloneNode(false) as HTMLCanvasElement
      canvas.replaceWith(replacement)
      canvas = replacement
    }
    fallback = new CanvasView(canvas)
    canvas.dataset.renderer = 'canvas'
    if (lastImages) fallback.use(lastImages)
  }
  if (context) {
    try {
      gl = createGL(context)
      canvas.dataset.renderer = 'webgl'
      canvas.addEventListener('webglcontextlost', useCanvas, { once: true })
    } catch {
      useCanvas()
    }
  } else useCanvas()
  const actors = new Motion()
  const air = new Air()
  const outside = air.canvas
  const water = new Water()
  function wetMaps() {
    gl?.upload('moisture', water.drops.canvas)
    gl?.upload('trails', water.paths.canvas)
  }
  wetMaps()
  gl?.upload('outside', outside)
  let lastAngle = -1,
    lastOvercast = -1,
    lastCloud = -1
  return {
    water,
    air,
    actors,
    get canvas() {
      return canvas
    },
    use(photos: Textures, sameGlass = false) {
      if (!sameGlass) {
        water.reset()
        air.reset()
        wetMaps()
      }
      lastImages = photos
      fallback?.use(photos)
      gl?.upload('daylight', photos.day, true)
      gl?.upload('lamplight', photos.night, true)
      lastAngle = -1
      upgrading = undefined
    },
    draw(frame: Frame) {
      const { city, weather: w, time, eye, flash, fog } = frame
      const { angle, altitude, day, night, dusk, sunset, storm } = phase(w)
      const size = [canvas.width, canvas.height]
      const aspect = canvas.width / canvas.height
      const shore = city === 0 ? lagosViews[frame.area].water : city === 2 ? 2 : 0
      // The palm at Tarkwa Bay reaches the top of the photograph. Let its
      // canopy cross the frame edge even in a tall, narrow window.
      const minWidth = shore === 4 ? 0 : 0.732
      const scaleX = Math.min(0.989, Math.max(minWidth, aspect / 1.545))
      // Only fetch more detail when the visible crop needs more pixels.
      // Recheck after resizing without interrupting the animation or droplets.
      const photos = lastImages
      if (photos?.refine && photos !== upgrading && canvas.width > photos.day.naturalWidth * scaleX) {
        upgrading = photos
        photos
          .refine()
          .then((full) => {
            if (lastImages === photos) this.use(full, true)
          })
          .catch(() => {
            /* The compact background remains usable. */
          })
      }
      water.resize(aspect)
      const wet = water.active || w.rain > 0.025
      if (wet || fog > 0) {
        water.advance(frame.dt, time, w.rain, fog, frame.reduce)
        wetMaps()
      }
      const horizon = 1 - (0.399 * aspect) / (1.5 * scaleX)
      air.draw(
        time,
        aspect,
        horizon,
        Math.min(1, day * 1.35) * (1 - storm),
        frame.reduce,
        city,
        day,
        Math.max(storm, w.mist),
      )
      const moved = actors.draw(city, frame.area, w, time, frame.reduce)
      if (!gl) {
        fallback?.draw(frame, water, outside, scaleX, horizon, actors.canvas)
        return
      }
      if (moved) gl.upload('actors', actors.canvas)
      gl.upload('outside', outside)
      const force =
        Math.abs(angle - lastAngle) > 0.006 ||
        Math.abs(storm - lastOvercast) > 0.03 ||
        Math.abs(w.cloud - lastCloud) > 0.005
      gl.draw(
        {
          city,
          shore,
          place: city === 0 ? frame.area : -1,
          wet: wet ? 1 : 0,
          seed: cities[city].seed,
          t: time,
          aspect,
          scaleX,
          horizon,
          eye,
          angle,
          altitude,
          day,
          night,
          dusk,
          sunset,
          overcast: storm,
          cloud: w.cloud,
          rain: w.rain,
          snow: w.snow,
          mist: w.mist,
          wind: Math.min(4, 0.48 + w.wind / 14),
          crosswind: w.windDirection === undefined ? 1 : Math.sin((w.windDirection * Math.PI) / 180),
          fog,
          flash,
          size,
        },
        force,
      )
      if (force) {
        lastCloud = w.cloud
        lastAngle = angle
        lastOvercast = storm
      }
    },
  }
}
