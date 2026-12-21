import { smooth } from '../weather'
import { Camera, Stage, cycle, fract, mix2, tau, type Paint, type Point, type Vec } from './stage'

const lagoon = new Camera(777, 632, 1290, 2.74)

/** Draw one long open canoe as a set of curved planks with a live waterline.
 * Heel and pitch follow separate wave frequencies. The reflected boat uses
 * the same camera and vertices reflected across the horizontal water plane. */
function canoe(g: Stage, z: number, inbound: boolean, key: number) {
  const { c, time: t } = g
  const x = inbound ? -2.29 + 0.26 * Math.sin(z * 0.236) : -1.16 + 11.05 * Math.exp(-0.141 * (z - 12))
  const pos: Vec = [x, 0, z]
  const centre = lagoon.project(pos)
  if (centre[0] < -500 || centre[0] > 1990 || z > 101) return
  const phase = t * (3.56 + 0.74 * Math.sin(key * 7.43)) + key * 1.749
  const roll = 0.049 * Math.sin(t * 2.14 + key) + 0.036 * Math.sin(phase)
  const pitch = 0.017 * Math.sin(t * 1.58 + key)
  const heave = 0.029 * Math.cos(t * 2.89 + key)
  const yaw = inbound ? Math.PI - 0.126 + 0.087 * Math.sin(t * 0.45) : -Math.atan(0.141 * (x + 1.16)) - 0.092
  const size = lagoon.scale(z)
  const frame = lagoon.body(pos, yaw, 1, pitch, roll)
  const half = inbound ? 2.287 : 2.81
  const beam = inbound ? 0.408 : 0.504
  const nearSide = Math.sin(yaw - Math.atan2(x, z)) > 0 ? 1 : -1
  const wave = (u: number, d: number): Point => {
    const world = frame(u, 0, d)
    return lagoon.point(world[0], 0.006, world[2])
  }
  c.save()
  c.globalAlpha *= 1 - smooth(51, 80, z)
  // A V wake fans out on both sides. Tiny capillary rings spread from
  // the last blade entry as the rower brings the paddle forward.
  for (const sign of [-1, 1]) {
    for (let band = 0; band < 5; band++) {
      const trace: Point[] = []
      for (let i = 0; i < 27; i++) {
        const u = i / 26,
          wobble = Math.sin(11 * u - t * 2 + band * 1.1) * 0.061
        const offset = sign * (0.057 + (1 - u) * (0.15 + 0.14 * band) + 1.36 * Math.sqrt(u) + wobble)
        trace.push(wave(offset, half * (0.81 - u * 2.15)))
      }
      g.path(trace, band % 2 ? '#482e2036' : '#e0e5d354', Math.max(0.46, size * (0.016 - band * 0.0017)))
    }
  }
  const stroke = fract(phase / tau)
  const pulling = stroke < 0.59
  const sweep = pulling ? smooth(0, 0.59, stroke) : 1 - smooth(0.59, 1, stroke)
  const arc = pulling ? 0 : Math.sin((Math.PI * (stroke - 0.59)) / 0.41)
  const paddleZ = 1.07 - 1.97 * sweep
  const ripple = wave(nearSide * 0.75, -0.27 - stroke * 1.09)
  const R = (0.061 + 0.52 * stroke) * size
  c.save()
  c.globalAlpha *= 1 - stroke
  c.beginPath()
  c.ellipse(ripple[0], ripple[1], R, R * 0.26, 0.035, 0, tau)
  c.lineWidth = size * 0.021
  c.strokeStyle = '#f8e7c67d'
  c.stroke()
  c.restore()
  function layer(reflection: boolean) {
    const point = (a: number, b: number, d: number): Point => {
      const w = frame(a, b + heave, d)
      return lagoon.point(w[0], reflection ? -w[1] : w[1], w[2])
    }
    const edge = (side: number, u: number, f: number) => {
      const end = Math.abs(u)
      const w = beam * (1 - 0.974 * Math.pow(end, 2.35)) * (0.72 + 0.28 * f)
      const height = 0.372 + 0.276 * end ** 3
      return point(w * side, f * height - 0.027, u * half * (0.88 + f * 0.12))
    }
    const rail = (side: number, h: number) => Array.from({ length: 19 }, (_, i) => edge(side, i / 9 - 1, h))
    const plank = (lo: number, hi: number, color: Paint, side: number) => {
      g.poly([...rail(side, lo), ...rail(side, hi).reverse()], color)
    }
    const a = nearSide,
      b = -nearSide
    const railColor = g.gradient(point(0, 0.006, 0), point(0, 0.502, 0), '#211512', '#57351e', '#967150')
    const rim = g.gradient(
      point(0, 0.46, half),
      point(0, 0.46, -half),
      '#866247',
      '#ebb476',
      '#c49a70',
      '#976442',
    )
    plank(0.04, 1, railColor, b)
    g.poly([...rail(b, 1), ...rail(a, 1).reverse()], '#31231c')
    g.path(rail(b, 1), rim, 0.032 * size)
    for (let i = -2; i <= 2; i++) {
      const d = i * 0.29
      g.path([edge(a, d, 0.79), edge(b, d, 0.79)], '#976539', 0.062 * size)
    }
    // A low seat and baskets of produce down the bow.
    for (let i = 0; i < 3; i++) {
      const loc = point(((i % 2) - 0.5) * 0.23, 0.328, half * (0.36 + 0.156 * i))
      g.disk(loc, 0.249 * size, 0.127 * size, i % 2 ? '#956135' : '#8e642f')
      for (let j = 0; j < 9; j++)
        g.disk(
          [
            loc[0] + Math.sin(j * 3.4) * size * 0.174,
            loc[1] + (reflection ? 1 : -1) * size * (0.077 + 0.073 * Math.cos(j)),
          ],
          0.048 * size,
          0.049 * size,
          j % 2 ? '#ae9925' : '#62813b',
        )
    }
    // The paddle handle drives the wrist and elbow locations of both arms.
    const lean = 0.251 - 0.378 * sweep
    const hip = point(0, 0.28, -0.38)
    const chest = point(0, 0.783, -0.35 + lean)
    const head = point(0, 1.013, -0.293 + lean)
    const tip = point(a * (0.765 + 0.31 * arc), -0.077 + 0.49 * arc, paddleZ)
    const handle = point(-a * 0.066, 1.018 + 0.093 * arc, -0.31 + lean)
    const shaft = mix2(handle, tip, 0.437)
    const shoulder = point(0.162 * a, 0.804, -0.326 + lean)
    const arm = point(0.37 * a, 0.619 + arc * 0.16, -0.234 + lean * 0.81)
    const other = point(-a * 0.16, 0.791, -0.275 + lean)
    const fabric = ['#edaa1e', '#c65823', '#ea865c', '#348386', '#a8b4d6', '#903738'][key]
    const shawl = ['#8c4a10', '#72241f', '#9f4e25', '#185358', '#576388', '#6b2a2a'][key]
    const top = g.gradient(
      [chest[0] - 0.186 * size, chest[1]],
      [chest[0] + 0.18 * size, chest[1]],
      shawl,
      fabric,
      '#f9ce68',
    )
    const skin = '#512b1e'
    g.path([hip, point(0, 0.47, 0.125), point(a * 0.15, 0.146, 0.38)], '#42332a', 0.16 * size)
    g.path([chest, head], skin, size * 0.11)
    g.path([other, point(-a * 0.24, 0.762, -0.007 + lean), handle], skin, size * 0.071)
    g.path([hip, chest], top, 0.313 * size)
    for (let i = 1; i <= 4; i++) {
      const middle = mix2(hip, chest, i * 0.148)
      g.path(
        [
          [middle[0] - 0.14 * size, middle[1]],
          [middle[0] - 0.04 * size, middle[1] + 0.047 * size],
          [middle[0] + size * 0.112, middle[1] + 0.02 * size],
        ],
        i % 2 ? '#56321a3d' : '#efdca936',
        0.012 * size,
      )
    }
    g.disk(chest, 0.211 * size, 0.121 * size, top)
    g.disk(
      head,
      0.113 * size,
      0.146 * size,
      g.gradient(
        [head[0] - 0.106 * size, head[1]],
        [head[0] + 0.105 * size, head[1]],
        '#361e17',
        '#65301e',
        '#975633',
      ),
    )
    g.disk([head[0] + a * 0.055 * size, head[1] + 0.02 * size], size * 0.024, size * 0.043, '#703b27')
    const hat = point(0, 1.1, -0.297 + lean)
    g.disk(hat, 0.142 * size, 0.098 * size, key % 2 ? '#21221f' : '#a74727', -0.187)
    if (key % 2 === 0)
      for (let i = 0; i < 4; i++) {
        const p = point(0.093 * Math.sin(i * 1.7), 1.123 + Math.cos(i * 3) * 0.023, -0.33 + lean)
        g.disk(p, 0.046 * size, 0.05 * size, i % 2 ? '#ecba4b' : '#68763b')
      }
    plank(0, 1, railColor, a)
    plank(0.36, 0.53, key % 2 ? '#963820' : '#225e6a', a)
    plank(0.53, 0.632, '#d39a43', a)
    g.path(rail(a, 1), rim, 0.046 * size)
    g.path(rail(a, 0.83), '#302014', 0.02 * size)
    g.path(rail(a, 0.16), '#d6b56855', 0.016 * size)
    g.path(rail(a, 0), '#17151398', 0.025 * size)
    for (const u of [-0.84, -0.42, 0.11, 0.55, 0.82])
      g.path([edge(a, u, 0.7), edge(a, u, 0.93)], '#513521', size * 0.019)
    g.path([handle, tip], '#452715', 0.034 * size)
    g.path([mix2(tip, handle, 0.031), mix2(tip, handle, 0.204)], '#684125', size * 0.084)
    g.path([shoulder, arm, shaft], skin, size * 0.071)
    g.path([shoulder, mix2(shoulder, arm, 0.48)], fabric, 0.121 * size)
    g.path([handle, mix2(handle, tip, 0.787)], '#dbb37e', size * 0.009)
    if (!reflection && pulling) {
      for (let i = 0; i < 9; i++) {
        const u = fract(stroke * 6 + i * 0.19)
        const p = wave(a * (0.76 + 0.11 * Math.sin(i)), paddleZ + 0.22 * u)
        g.disk([p[0], p[1] - u * 0.048 * size], size * 0.037, size * 0.009, '#e8f4e5bd')
      }
    }
  }
  c.save()
  c.globalAlpha *= 0.327
  layer(true)
  c.restore()
  // Broken reflections in neighbouring ripples.
  for (let k = 0; k < 19; k++) {
    const p = wave(0.32 * Math.sin(k * 4.13), -0.98 + 0.07 * k)
    const dy = (0.124 + k * 0.053) * size
    const a: Point = [p[0] + Math.cos(k * 1.7 + t * 4) * size * 0.17, p[1] + dy]
    g.disk(
      a,
      size * (0.06 + 0.117 * Math.abs(Math.sin(k * 3.86))),
      size * 0.017,
      k % 3 ? '#f4a23a73' : '#163a4663',
    )
  }
  layer(false)
  c.restore()
}

export function makoko(g: Stage) {
  const queue = []
  for (let i = 0; i < 3; i++) {
    queue.push({ z: 4 + cycle(14.33 + 1.17 * g.time + 32 * i, 96), inbound: false, key: 2 * i })
    queue.push({ z: 1.12 + cycle(28.48 - 1.28 * g.time + 32 * i, 96), inbound: true, key: i * 2 + 1 })
  }
  for (const q of queue.sort((a, b) => b.z - a.z)) canoe(g, q.z, q.inbound, q.key)
}

// A displacement hull advancing over the water with a diverging wake.
// The launch and sightseeing boat use different cabins and passenger decks.
export function launch(
  g: Stage,
  x: number,
  y: number,
  width: number,
  dir: number,
  style: 'ferry' | 'launch' | 'skiff',
) {
  const { c, time: t } = g
  const ferry = style === 'ferry',
    small = style === 'skiff'
  if (x < -width * 1.6 || x > 1536 + width * 1.6) return
  const bounce = 0.009 * Math.cos(t * 4.29 + x * 0.004)
  c.save()
  c.translate(x, y + bounce * width)
  c.scale(dir * width, width)
  for (let k = 0; k < 53; k++) {
    const u = fract(t * 1.24 + k * 0.113)
    const offset = (u - 0.19) * 0.272 * Math.sin(k * 3.67)
    const px = 0.35 - u * 1.86,
      py = 0.019 + offset * 0.59 + 0.009 * Math.sin(k + t * 6)
    c.globalAlpha = (1 - u) * (0.41 + 0.47 * Math.abs(Math.sin(k * 3.19)))
    g.disk([px, py], 0.036 + 0.11 * u, 0.003 + 0.007 * (1 - u), '#f2fcf6', -0.055 * offset)
  }
  c.globalAlpha = 1
  c.rotate(-0.023 + 0.018 * Math.sin(t * 3.7))
  const hull = g.gradient(
    [0, -0.136],
    [0, 0.023],
    ferry ? '#f4ede5' : small ? '#b5753f' : '#eece9b',
    ferry ? '#68625e' : small ? '#75422d' : '#a34a2a',
    '#1e2229',
  )
  const hullShape: Point[] = [
    [-0.51, -0.122],
    [-0.28, -0.094],
    [0.16, -0.102],
    [0.5, -0.145],
    [0.41, -0.041],
    [0.311, -0.008],
    [-0.39, 0.013],
    [-0.48, -0.039],
  ]
  g.disk([0, 0.025], 0.422, 0.043, '#17293890')
  for (let u = 0; u < 16; u++) {
    const s = Math.sin(t * 4.01 + u * 3.87)
    g.disk([0.05 + s * 0.159, 0.028 + u * 0.008], 0.27 - u * 0.014, 0.006, u % 2 ? '#db97575a' : '#17293865')
  }
  if (small) {
    for (let i = 0; i < 3; i++) {
      const x = 0.187 - i * 0.192,
        y = -0.212 + 0.013 * Math.sin(t * 2 + i)
      g.path(
        [
          [x, -0.074],
          [x - 0.031, y],
        ],
        ['#d96b22', '#25282e', '#f1e1bd'][i],
        0.071,
      )
      g.disk([x - 0.033, y - 0.041], 0.034, 0.041, '#38271f')
    }
  } else {
    // Two rows of glazing and a lamp along the rail.
    const rows = ferry ? 2 : 1
    for (let level = 0; level < rows; level++) {
      const a = -0.419 + 0.081 * level,
        b = 0.321 - 0.095 * level,
        y = -0.238 - 0.097 * level
      g.poly(
        [
          [a, y],
          [b, y],
          [b + 0.05, y + 0.124],
          [a - 0.037, y + 0.126],
        ],
        ferry ? '#e2e2d5' : '#d8b281',
      )
      const slots = ferry ? 8 - level * 2 : 6
      const step = (b - a) / slots
      for (let i = 0; i < slots; i++) {
        const u = a + step * i
        const lit = g.night > 0.35 || g.storm > 0.64
        g.poly(
          [
            [u + 0.008, y + 0.017],
            [u + step - 0.009, y + 0.017],
            [u + step + 0.011, y + 0.089],
            [u + 0.002, y + 0.089],
          ],
          lit ? (i % 3 ? '#ffbf50' : '#ffea9b') : '#2f414c',
        )
        if (lit && i % 2 === 0) g.glow([u + step * 0.5, y + 0.06], 0.099, '#ffb64a', 0.53)
        if (i % 2) g.disk([u + 0.043, y + 0.079], 0.018, 0.025, '#251f26')
      }
      g.path(
        [
          [a - 0.032, y],
          [b + 0.021, y - 0.005],
        ],
        ferry ? '#e7e8df' : '#be4622',
        0.027,
      )
    }
    g.path(
      [
        [-0.117, -0.238],
        [-0.117, ferry ? -0.466 : -0.363],
      ],
      '#34312f',
      0.008,
    )
    if (g.night > 0.1) g.lamp([-0.117, ferry ? -0.466 : -0.363], 0.014, true)
    if (ferry)
      g.path(
        [
          [-0.234, -0.372],
          [0.105, -0.375],
        ],
        '#f8e8d7',
        0.021,
      )
  }
  g.poly(hullShape, hull, '#423832', 0.008)
  g.path(hullShape.slice(0, 4), ferry ? '#f5ead0' : small ? '#bd823a' : '#f2e1cb', 0.014)
  g.path(
    [
      [-0.416, -0.048],
      [0.346, -0.066],
      [0.457, -0.106],
    ],
    ferry ? '#152d52' : '#471f19',
    0.023,
  )
  if (!ferry)
    g.poly(
      [
        [-0.498, -0.136],
        [-0.55, -0.14],
        [-0.523, -0.036],
        [-0.461, -0.042],
      ],
      '#1f2425',
    )
  for (let k = 0; k < 15; k++) {
    const u = fract(t * 2.9 + k * 0.171)
    g.disk(
      [0.426 - u * 0.39, -0.007 - 0.06 * Math.sin(u * Math.PI) * Math.sin(k * 6.64)],
      0.012,
      0.007,
      '#f2f7edd2',
    )
  }
  c.restore()
}

export function bridgeWater(g: Stage) {
  g.c.save()
  // The foreground palm hides the near bank and the far ends of the wake.
  g.c.beginPath()
  g.c.moveTo(85, 784)
  g.c.lineTo(1550, 770)
  g.c.lineTo(1550, 1040)
  g.c.lineTo(397, 1040)
  g.c.lineTo(272, 981)
  g.c.lineTo(271, 916)
  g.c.lineTo(388, 844)
  g.c.lineTo(242, 858)
  g.c.lineTo(159, 885)
  g.c.closePath()
  g.c.clip()
  const x = 1816 - cycle(592 + g.time * 79, 2060)
  launch(g, x, 840 + Math.cos(x * 0.0036) * 12, 125, -1, 'skiff')
  const x2 = cycle(g.time * 107 + 839, 2560) - 360
  launch(g, x2, 935 - 0.016 * x2, 167, 1, 'launch')
  g.c.restore()
}

export function thames(g: Stage) {
  const x = cycle(690 + g.time * 52, 2190) - 315
  launch(g, x, 892 + 0.033 * x, 169, 1, 'ferry')
  const x2 = 1832 - cycle(g.time * 117 + 575, 2360)
  launch(g, x2, 990 - x2 * 0.023, 101, -1, 'skiff')
}

export function coaster(g: Stage) {
  const x = cycle(1023 + g.time * 52, 2050) - 193
  launch(g, x, 674 - 0.002 * x, 91, 1, 'launch')
}
