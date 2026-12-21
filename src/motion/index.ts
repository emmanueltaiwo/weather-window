import { Stage, cycle } from './stage'
import { impacts, period, match } from './football'
import { makoko, thames, bridgeWater } from './waterways'
import { linkBridge, motorPark, westminster, tokyo, manhattan } from './city'
import { beach } from './beach'
import { person } from './people'
import { traffic, mushinCamera, vehicle } from './vehicles'
import { locationAt, type Weather } from '../weather'

/** The composited action is sampled by the world shader before rain, depth
 * of field, condensation or glass refraction. Canvas 2D uses the same scene. */
export class Motion {
  readonly canvas = document.createElement('canvas')
  private c = this.canvas.getContext('2d')!
  private last = ''
  private active = ''
  private entered = 0
  private prior = 0
  onKick: (force: number) => void = () => {}
  constructor() {
    this.canvas.width = 1536
    this.canvas.height = 704
    this.c.translate(0, -320)
  }
  draw(city: number, area: number, w: Weather, t: number, reduced: boolean) {
    const { id } = locationAt(city, area)
    const stamp = [id, Math.round(w.hour * 120), w.rain, w.wind, w.cloud, reduced ? 0 : t].join('|')
    if (stamp === this.last) return false
    this.last = stamp
    const c = this.c
    c.clearRect(0, 320, 1536, 704)
    if (this.active !== id) {
      this.active = id
      this.entered = t
      this.prior = 0
    }
    t = t - this.entered
    const g = new Stage(c, t, w)
    c.save()
    switch (id) {
      case 'lagos':
        linkBridge(g)
        bridgeWater(g)
        break
      case 'oshodi':
        motorPark(g)
        break
      case 'tokyo':
        tokyo(g)
        break
      case 'newyork':
        manhattan(g)
        break
      case 'makoko':
        makoko(g)
        break
      case 'tarkwa':
        beach(g)
        break
      case 'london':
        westminster(g, w.hour)
        thames(g)
        break
      case 'ajegunle':
        match(g)
        if (!reduced && t - this.prior < 0.25)
          for (const kick of impacts) {
            if (Math.floor((t - kick) / period) > Math.floor((this.prior - kick) / period))
              this.onKick(kick === 4.38 ? 1 : kick === 4.95 ? 0.67 : 0.32 + 0.22 * Math.cos(kick * 4))
          }
        this.prior = t
        break
      case 'mushin': {
        const items = traffic(g).map((v) => ({ z: v.z, draw: () => vehicle(g, mushinCamera, v) }))
        for (let i = 0; i < 13; i++) {
          const returning = i % 3 === 2,
            left = i % 4 < 2
          const speed = 1.03 + 0.19 * (i % 4),
            distance = t * speed,
            z = 6.1 + cycle(8.4 + i * 4.39 + (returning ? -1 : 1) * distance, 58)
          const x = left ? 1.09 + (returning ? 0.58 : 0) + Math.sin(i) * 0.075 : 8.84 + (returning ? 0.4 : 0)
          const woman = i % 2 === 0
          items.push({
            z,
            draw: () =>
              person(g, mushinCamera, {
                position: [x, 0, z],
                yaw: returning ? Math.PI - 0.022 : 0.045,
                distance,
                speed,
                kit: [6, 3, 8, 7, 1, 2, 0][i % 7],
                shorts: i % 3 === 0 ? 2 : 4,
                basket: woman && !i,
                umbrella: g.rain > 0.24 && i % 3 !== 1,
                woman,
                number: i,
                height: 0.92 + (i % 3) * 0.028,
              }),
          })
        }
        for (const actor of items.sort((a, b) => b.z - a.z)) actor.draw()
        break
      }
    }
    c.restore()
    return true
  }
}
