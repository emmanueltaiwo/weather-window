import { loadImage } from './assets'
import { fitCanvas, newCanvas } from './renderer'
import { clamp, phase } from './weather'

// The sash is built from two rails and repeating lengths of the side stiles.
// This lets the opening grow taller on narrow phones with unchanged hardware.
export class Room {
  wood = newCanvas()
  private upgrading = false
  constructor(
    private readonly frame: HTMLCanvasElement,
    private base: HTMLImageElement,
  ) {}
  resize() {
    if (!fitCanvas(this.frame, 1, 2800000) && this.wood.width > 1) return
    const w = this.frame.width,
      h = this.frame.height
    if (w > this.base.naturalWidth && this.base.naturalWidth < 1536 && !this.upgrading) {
      this.upgrading = true
      loadImage('room', false, 'low')
        .then((base) => {
          this.base = base
          this.wood.width = 1
          this.resize()
        })
        .catch(() => {
          this.upgrading = false
        })
    }
    this.wood.width = w
    this.wood.height = h
    const ctx = this.wood.getContext('2d')!
    const source = this.base.naturalWidth / 1536,
      s = w / 1536,
      top = Math.ceil(266 * s),
      bottom = Math.round(534 * s)
    ctx.drawImage(this.base, 0, 0, this.base.naturalWidth, 266 * source, 0, 0, w, top)
    ctx.drawImage(this.base, 0, 490 * source, this.base.naturalWidth, 534 * source, 0, h - bottom, w, bottom)
    const count = Math.ceil((h - bottom - top) / (365 * s)) | 1
    for (let i = 0; i < count; i++) {
      const start = top + Math.round(((h - bottom - top) * i) / count)
      const length = top + Math.round(((h - bottom - top) * (i + 1)) / count) - start
      ctx.save()
      ctx.translate(0, start + (i % 2 ? length : 0))
      ctx.scale(1, i % 2 ? -1 : 1)
      ctx.drawImage(this.base, 0, 266 * source, this.base.naturalWidth, 224 * source, 0, 0, w, length)
      ctx.restore()
    }
    this.paintKey = ''
  }
  paintKey = ''
  light(w: ReturnType<typeof phase>, flash: number) {
    const { day, night, sunset, storm } = w
    const key = [day, night, sunset, storm, flash].map((a) => Math.round(a * 100)).join(',')
    if (key === this.paintKey) return
    this.paintKey = key
    const ctx = this.frame.getContext('2d')!
    const width = this.frame.width,
      height = this.frame.height
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(this.wood, 0, 0)
    ctx.globalCompositeOperation = 'multiply'
    const tint = (color: string | CanvasGradient, amount: number) => {
      if (amount <= 0.001) return
      ctx.fillStyle = color
      ctx.globalAlpha = clamp(amount)
      ctx.fillRect(0, 0, width, height)
      ctx.globalAlpha = 1
    }
    const nightFall = 1 - day
    // Timber reflectance times the incident light. A lamp spills onto the
    // lower left corner as the window loses its sunlight.
    const lamp = ctx.createRadialGradient(
      width * 0.015,
      height * 0.95,
      0,
      width * 0.04,
      height * 0.91,
      width * 0.89,
    )
    lamp.addColorStop(0, '#ffc77d')
    lamp.addColorStop(0.21, '#bf7544')
    lamp.addColorStop(0.41, '#64455a')
    lamp.addColorStop(0.75, '#414b7d')
    lamp.addColorStop(1, '#273863')
    const duskColor = ctx.createLinearGradient(0, height, width, 0)
    duskColor.addColorStop(0, '#ffbd67')
    duskColor.addColorStop(1, '#ff9873')
    tint(duskColor, sunset * 0.77 * (1 - storm))
    tint('#6080a8', storm * 0.79)
    tint(lamp, nightFall * 0.975)
    ctx.globalCompositeOperation = 'screen'
    const glow = ctx.createRadialGradient(
      width * 0.78,
      height * 0.65,
      0,
      width * 0.75,
      height * 0.61,
      width * 0.48,
    )
    glow.addColorStop(0, '#5883df')
    glow.addColorStop(1, '#0e1d50')
    tint(glow, nightFall * 0.22)
    tint('#cfdeff', flash * 0.75)
    ctx.globalCompositeOperation = 'destination-in'
    ctx.drawImage(this.wood, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    const style = document.documentElement.style
    style.setProperty(
      '--legend',
      nightFall > 0.49 && flash < 0.5 ? '#fff4e3' : nightFall > 0.145 || storm > 0.47 ? '#302617' : '#514233',
    )
    for (const [key, x] of Object.entries({
      day,
      night,
      warm: sunset * (1 - storm),
      storm,
      nightFall,
      flash,
    }))
      style.setProperty('--' + key, x.toFixed(3))
  }
}
