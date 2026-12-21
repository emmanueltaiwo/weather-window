import { Camera, Stage, cycle, type Point } from './stage'
import { person } from './people'
import { coaster } from './waterways'

const sand = new Camera(755, 601, 1250, 3.91)
export function beach(g: Stage) {
  const { c, time: t } = g
  coaster(g)
  c.save()
  // Crossing behind the fishing boat, the thatch umbrella and the palm.
  c.beginPath()
  c.moveTo(48, 627)
  c.lineTo(1422, 627)
  c.lineTo(1496, 839)
  c.lineTo(1316, 839)
  c.lineTo(1316, 751)
  c.lineTo(1435, 751)
  c.lineTo(1423, 736)
  c.lineTo(1305, 678)
  c.lineTo(1192, 742)
  c.lineTo(1191, 753)
  c.lineTo(1303, 753)
  c.lineTo(1303, 840)
  c.lineTo(837, 840)
  c.lineTo(848, 800)
  c.lineTo(762, 827)
  c.lineTo(610, 835)
  c.lineTo(285, 847)
  c.lineTo(51, 855)
  c.closePath()
  c.clip()
  const walkers = [
    { x: -6.14, step: 1.11, shirt: 3, z: 21.64, height: 1.07 },
    { x: -7.49, step: 1.11, shirt: 6, z: 21.09, height: 0.95 },
    { x: 6.93, step: -1.04, shirt: 2, z: 23.39, height: 1.02 },
    { x: 8.11, step: -1.04, shirt: 9, z: 22.84, height: 0.93 },
    { x: -14.97, step: 1.91, shirt: 1, z: 20.9, height: 0.88 },
  ]
  for (const { x, step, shirt, z, height } of walkers.sort((a, b) => b.z - a.z)) {
    const px = cycle(x + step * t + 18, 36) - 18
    const pos = sand.point(px, 0, z + px * 0.112)
    // Soft, broken colour on the wet sand, directly beneath each walker.
    for (let k = 0; k < 12; k++) {
      const spit: Point = [pos[0] + Math.sin(k * 2.36 + t * 4) * 4, pos[1] + k * 2]
      g.disk(spit, 6, 0.81, k % 2 ? '#50231938' : '#2131443b')
    }
    person(g, sand, {
      position: [px, 0, z + px * 0.112],
      number: shirt,
      yaw: Math.sign(step) * 1.46,
      distance: Math.abs(step) * t,
      speed: Math.abs(step),
      kit: shirt,
      shorts: shirt === 3 ? 4 : 1,
      beach: true,
      height,
      umbrella: g.rain > 0.35 && shirt !== 1,
    })
  }
  c.restore()
}
