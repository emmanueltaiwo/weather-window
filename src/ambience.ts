import { newCanvas } from './renderer'
import { clamp, random, smooth } from './weather'

function plaster() {
  const sheet = newCanvas(280, 280)
  const ctx = sheet.getContext('2d')!
  const pixels = ctx.createImageData(280, 280),
    rand = random(929)
  for (let k = 0; k < pixels.data.length; k += 4) {
    const a = (rand() + rand() + rand()) * 85
    pixels.data.set([a, a, a, 255], k)
  }
  ctx.putImageData(pixels, 0, 0)
  return 'url(' + sheet.toDataURL() + ')'
}

// A gobo made of curved twigs and alternating leaves casts soft shadows
// from just outside the room. Only the light source moves.
function foliage() {
  const c = newCanvas(950, 760)
  const ctx = c.getContext('2d')!,
    n = random(28782)
  ctx.lineCap = 'round'
  ctx.strokeStyle = ctx.fillStyle = '#382812'
  const sprig = (x: number, y: number, a: number, r: number, k: number) => {
    const end = r * (1 + n() * 0.35)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(a)
    ctx.lineWidth = k * 1.3
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.quadraticCurveTo(end * 0.47, 6, end, -end * 0.075)
    ctx.stroke()
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? 1 : -1
      ctx.save()
      ctx.translate(end * (0.085 + i * 0.114), -end * 0.038 + 6)
      ctx.rotate(side * (0.43 + n() * 0.85))
      ctx.scale(0.67 + n() * 0.54, 0.53 + n() * 0.71)
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.bezierCurveTo(23, -14, 42, -7, 56, 5)
      ctx.bezierCurveTo(39, 7, 22, 21, 0, 0)
      ctx.fill()
      ctx.restore()
    }
    if (k > 1) {
      sprig(end, -end * 0.075, -0.57 + n() * 0.26, r * 0.76, k - 1)
      sprig(end * 0.63, 0, 0.45 + n() * 0.27, r * 0.84, k - 1)
      if (k === 3) sprig(end * 0.26, 0, -1.06, r * 0.6, k - 1)
    }
    ctx.restore()
  }
  sprig(-62, 324, -1.14, 133, 3)
  sprig(43, -28, 0.37, 97, 3)
  sprig(-32, 482, -1.32, 84, 2)
  sprig(1006, 492, 1.83, 136, 3)
  sprig(973, 752, 3.08, 106, 3)
  sprig(1140, 246, 3.27, 94, 3)
  return 'url(' + c.toDataURL() + ')'
}
export function decorate() {
  const wall = document.querySelector<HTMLElement>('#wall')!
  const grain = wall.querySelector<HTMLElement>('.motes')!
  grain.style.backgroundImage = plaster()
  wall.querySelector<HTMLElement>('.shadows')!.style.backgroundImage = foliage()
}

export class Steam {
  private ctx: CanvasRenderingContext2D
  private boost = -10
  constructor(canvas: HTMLCanvasElement) {
    canvas.width = 360
    canvas.height = 480
    this.ctx = canvas.getContext('2d')!
  }
  breathe(t: number) {
    this.boost = t
  }
  draw(t: number, daylight: number) {
    const c = this.ctx
    c.clearRect(0, 0, 360, 480)
    c.globalCompositeOperation = 'lighter'
    const force = clamp(1 - (t - this.boost) / 1.47)
    // A ribbon of warm air entrains progressively cooler air as it rises.
    // Two eddies with different speeds give each stream a distinct curl.
    const plume = (height: number, j: number) => {
      const phase = t * 2.41 - j * 2.97 - height * 7
      const wave = Math.sin(phase) * 0.58 + Math.cos(phase * 0.43 - height * 5.4 + j * 0.4) * 0.42
      const x =
        175 + (j - 1) * 31 - 38 * height + wave * (9 + height * 56) + Math.sin(phase * 1.92) * height * 13
      return [x, 465 - height * 448]
    }
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 52; i++) {
        const h = i / 52
        const [x, y] = plume(h, j)
        const radius = 12 + h * 44 + force * 25
        const a =
          (1 - smooth(0.25, 0.97, h)) * smooth(-0.04, 0.05, h) * (0.064 - daylight * 0.02 + force * 0.092)
        if (a <= 0.0003) continue
        const grad = c.createRadialGradient(x, y, 0, x, y, radius)
        grad.addColorStop(0, 'rgba(255,249,239,' + a + ')')
        grad.addColorStop(0.63, 'rgba(255,249,239,' + a * 0.27 + ')')
        grad.addColorStop(1, 'rgba(255,249,239,0)')
        c.fillStyle = grad
        c.fillRect(x - radius, y - radius, radius * 2, radius * 2)
      }
    }
  }
}
