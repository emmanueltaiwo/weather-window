import { clamp, lerp, smooth } from '../weather'
import { Stage, Camera, cycle, fract, tau, type Point } from './stage'
import { person } from './people'

type Body = 'saloon' | 'danfo' | 'coach' | 'double' | 'van' | 'taxi'
const paints = ['#bfc3bf', '#454e5a', '#8f4b3b', '#efe6d9', '#243843', '#c1aba0', '#56727a']

// Vehicles on elevated roads are only 15–95 pixels across. Build each from
// a side elevation in units of its wheelbase, then project onto the road.
function cross(
  g: Stage,
  x: number,
  y: number,
  grade: number,
  size: number,
  dir: number,
  type: Body,
  seed: number,
) {
  const { c } = g
  const bus = type === 'double',
    coach = type === 'coach',
    yellow = type === 'danfo'
  const car = type === 'saloon' || type === 'taxi',
    truck = type === 'van'
  const long = bus || coach
  const len = size * (long ? 2.12 : car ? 1 : 1.19)
  if (x < -len * 0.6 || x > 1536 + len * 0.6) return
  const red = bus
    ? '#b72921'
    : yellow
      ? '#f7ab19'
      : coach
        ? '#e8e3d2'
        : truck
          ? '#e7e5dd'
          : type === 'taxi'
            ? '#f6b61f'
            : paints[seed % paints.length]
  const height = bus ? 0.413 : coach ? 0.305 : truck ? 0.456 : yellow ? 0.442 : 0.323
  const wheel = long ? 0.048 : 0.081
  const dark = clamp(g.night + g.storm * 0.5 + g.sunset * 0.38)
  c.save()
  c.translate(x, y)
  c.rotate(Math.atan(grade))
  c.scale(dir * len, len)
  const top = -height
  const rect = (x: number, y: number, w: number, h: number, fill: string) => {
    c.fillStyle = fill
    c.fillRect(x, y, w, h)
  }
  g.disk([0, -0.016], 0.544, 0.033, '#0b0d147c')
  if (car) {
    g.poly(
      [
        [-0.487, -0.066],
        [-0.498, -0.182],
        [-0.417, -0.2],
        [-0.26, -0.31],
        [-0.206, top],
        [0.086, top],
        [0.261, -0.214],
        [0.443, -0.196],
        [0.49, -0.155],
        [0.5, -0.064],
      ],
      g.gradient([0, top], [0, -0.06], '#eae4d8', red, red, '#343538'),
    )
    g.poly(
      [
        [-0.365, -0.207],
        [-0.245, -0.297],
        [-0.105, -0.297],
        [-0.084, -0.202],
      ],
      '#263540',
    )
    g.poly(
      [
        [-0.058, -0.296],
        [0.066, -0.296],
        [0.231, -0.203],
        [-0.058, -0.203],
      ],
      g.gradient([0, top], [0, -0.19], '#8698a5', '#172632'),
    )
    if (type === 'taxi') rect(-0.14, -0.38, 0.153, 0.057, '#fbf2c2')
    rect(-0.429, -0.19, 0.798, 0.012, '#ffffff80')
  } else {
    g.poly(
      [
        [-0.49, -wheel],
        [-0.494, top + 0.033],
        [-0.478, top],
        [0.38, top],
        [0.434, top + 0.02],
        [0.496, top + (long ? 0.088 : 0.222)],
        [0.496, -wheel],
      ],
      g.gradient([0, top], [0, -wheel], '#f2d7b6', red, red, red, long ? '#77291d' : '#53453a'),
    )
    const rows = bus ? [top + 0.034, top + 0.207] : [top + 0.05]
    const count = long ? 8 : 4
    const rw = long ? 0.115 : 0.221,
      rh = long ? 0.091 : 0.146
    for (const line of rows)
      for (let j = truck ? count - 1 : 0; j < count; j++) {
        const left = -0.462 + rw * j
        const lit = g.night > 0.1 && (seed + j) % 5 !== 3
        const paint = lit
          ? g.gradient([left, line], [left, line + rh], '#ffe8ab', '#a78461', '#44342a')
          : g.gradient([left, line], [left, line + rh], '#697582', '#202832', '#33383b')
        g.poly(
          [
            [left, line],
            [left + rw - (j === count - 1 ? 0.053 : 0.011), line],
            [left + rw - 0.009, line + rh],
            [left, line + rh],
          ],
          paint,
        )
        if ((seed + j) % 4 !== 1)
          g.disk([left + rw * 0.42, line + rh * 0.75], rw * 0.196, rh * 0.32, '#1c1d22ac')
        if (j % 2 === 0)
          g.path(
            [
              [left + rw * 0.61, line + 0.006],
              [left + rw * 0.19, line + rh * 0.95],
            ],
            '#d4edf225',
            0.018,
          )
      }
    if (yellow) {
      rect(-0.493, -0.221, 0.96, 0.028, '#151917')
      rect(-0.493, -0.174, 0.96, 0.016, '#1c1e22')
      rect(-0.03, top + 0.035, 0.014, height - 0.146, '#2824217c')
    }
    if (long) {
      rect(-0.47, -0.095, 0.9, 0.015, coach ? '#0779b3' : '#fda29c')
      rect(0.289, -0.234, 0.102, 0.176, '#14202dd8')
      rect(0.336, -0.229, 0.005, 0.163, '#f6babb')
      if (bus) {
        rect(-0.383, -0.265, 0.55, 0.053, '#f4ead2')
        rect(-0.325, -0.251, 0.337, 0.015, '#805460')
        rect(0.283, -0.268, 0.169, 0.041, '#191622')
        rect(0.323, -0.257, 0.1, 0.014, '#ffe3a4')
      }
    }
    rect(-0.48, top - 0.004, 0.835, 0.013, '#fff6dbac')
    rect(0.439, top + 0.136, 0.035, 0.104, '#282c32')
    if (truck) rect(-0.452, top + 0.044, 0.6, 0.235, '#b1b9ba')
  }
  for (const axle of [-0.328, 0.314]) {
    g.disk([axle, -wheel], wheel, wheel, '#11121b')
    g.disk([axle, -wheel], wheel * 0.55, wheel * 0.55, '#888781')
    g.path(
      [
        [axle, -wheel],
        [
          axle + wheel * 0.39 * Math.cos(x / (wheel * len)),
          -wheel + wheel * 0.39 * Math.sin(x / (wheel * len)),
        ],
      ],
      '#31343a',
      0.011,
    )
  }
  // Keep headlamp falloff in screen pixels even on the far end of a span.
  c.restore()
  const hx = dir * len * 0.46
  g.lamp([x + hx, y + grade * hx - len * (long ? 0.091 : 0.147)], 0.65 + size * 0.018, false, dark)
  g.lamp([x - hx, y - grade * hx - len * (long ? 0.111 : 0.166)], 0.49 + size * 0.015, true, dark)
  if (dark > 0.18) g.glow([x + hx * 1.33, y - 1 + grade * hx], size * 0.54, '#ffdb9a', dark * 0.49, 0.158)
}

// Negative rectangles in an even-odd clip keep traffic behind the original
// stone piers, lamp posts, cables and railings, including at the edges.
function road(g: Stage, road: Point[], posts: number[][], draw: () => void) {
  const { c } = g
  c.save()
  c.beginPath()
  for (const [i, p] of road.entries()) i ? c.lineTo(...p) : c.moveTo(...p)
  c.closePath()
  c.clip()
  c.beginPath()
  c.rect(-10, 0, 1560, 1060)
  for (const [x, w, y = 320, h = 712] of posts) c.rect(x, y, w, h)
  c.clip('evenodd')
  draw()
  c.restore()
}

export function linkBridge(g: Stage) {
  const height = (x: number) => 662.2 + 0.000042 * (x - 702) ** 2
  road(
    g,
    [
      [0, 603],
      [1367, 616],
      [1367, 681],
      [1170, 673],
      [969, 666],
      [715, 663],
      [489, 665],
      [258, 670],
      [0, 683],
    ],
    [
      [25, 2],
      [264, 2],
      [410, 2],
      [561, 1.8],
      [693, 1.4],
      [818, 1.4],
      [934, 1.2],
      [1029, 36],
      [1153, 1.4],
    ],
    () => {
      for (const dir of [-1, 1]) {
        const speed = dir > 0 ? 86 : 79
        const flow = dir * g.time * speed
        for (let i = 0; i < 13; i++) {
          const x = cycle(flow + i * 111 + 21 * Math.sin(i * 2 + dir) + dir * 35, 1443) - 49
          const size = lerp(39, 18, clamp(x / 1365))
          cross(
            g,
            x,
            height(x) + (dir === -1 ? -3 : 1),
            0.000084 * (x - 702),
            size,
            dir,
            (i + dir) % 6 === 0 ? 'danfo' : i === 4 ? 'van' : 'saloon',
            i + (dir === 1 ? 3 : 0),
          )
        }
      }
    },
  )
}

function dial(g: Stage, hour: number, x: number, y: number, skew: number) {
  const c = g.c
  c.save()
  c.translate(x, y)
  c.scale(skew, 1)
  g.disk(
    [0, 0],
    18.7,
    19,
    g.gradient(
      [-18, -7],
      [17, 9],
      g.night > 0.1 ? '#ffdb88' : '#b5b5b2',
      '#fff8de',
      g.night > 0.1 ? '#ecb360' : '#d9d3c7',
    ),
  )
  for (let i = 0; i < 12; i++) {
    c.rotate(tau / 12)
    g.path(
      [
        [0, -17.5],
        [0, -13.9],
      ],
      '#59432a',
      i % 3 === 0 ? 1.76 : 1.14,
    )
  }
  g.disk([0, 0], 12.35, 12.35, '#65594d80')
  g.disk([0, 0], 11.6, 11.6, '#fffbe4')
  for (const [angle, radius, width] of [
    [(hour * tau) / 12, 10.6, 2.43],
    [hour * tau, 15.5, 1.55],
  ]) {
    c.save()
    c.rotate(angle)
    g.path(
      [
        [0, 2.95],
        [0, -radius],
      ],
      '#231c18',
      width,
    )
    g.disk([0, -radius * 0.64], width * 0.81, width * 0.94, '#231c18')
    c.restore()
  }
  g.disk([0, 0], 1.75, 1.75, '#5b341c')
  c.restore()
}

export function westminster(g: Stage, hour: number) {
  dial(g, hour, 1046.4, 479.8, 0.89)
  dial(g, hour, 1104.1, 480.2, 0.567)
  road(
    g,
    [
      [557, 708],
      [1536, 706],
      [1536, 779],
      [1290, 772],
      [1103, 769],
      [927, 769],
      [752, 772],
      [557, 778],
    ],
    [
      [559, 5],
      [646, 6],
      [780, 6],
      [920, 8],
      [1094, 6],
      [1155, 8],
      [1269, 8],
      [1520, 10],
    ],
    () => {
      for (const dir of [1, -1]) {
        for (let j = 0; j < 8; j++) {
          const x =
            506 +
            cycle(g.time * dir * (dir === 1 ? 57 : 77) + j * 141 + dir * 184 + 21 * Math.sin(j * 2), 1128)
          const size = lerp(32, 48, clamp((x - 553) / 920))
          cross(
            g,
            x,
            769 + 0.000037 * (x - 1000) ** 2 + (dir === -1 ? 1 : -2),
            0.000074 * (x - 1000),
            size,
            dir,
            j === 2 || (j === 6 && dir === -1) ? 'double' : j === 4 ? 'van' : 'saloon',
            j,
          )
        }
      }
    },
  )
}

// A constant world velocity on an oblique flyover becomes a varying number
// of pixels per second. Invert the scale at each point along the span.
export function motorPark(g: Stage) {
  const { time, c } = g
  road(
    g,
    [
      [0, 333],
      [873, 476],
      [891, 520],
      [896, 573],
      [703, 546],
      [504, 511],
      [326, 485],
      [163, 461],
      [0, 439],
    ],
    [
      [141.7, 2.7],
      [413, 2.25],
      [599, 2.6],
      [730, 2.4],
      [824, 1.7],
    ],
    () => {
      for (const dir of [1, -1]) {
        const velocity = dir === 1 ? 0.109 : 0.119
        for (let j = 0; j < 9; j++) {
          const phase = fract(velocity * dir * time + j / 9 + 0.023 * Math.sin(j * 1.8 + dir) + dir * 0.071)
          const x = -130 + (1100 * (1 - Math.exp(-phase * 1.2))) / (1 - Math.exp(-1.2))
          const size = 92 * Math.exp(-phase * 1.2)
          cross(
            g,
            x,
            445 + x * (0.13 + x * 0.000018) + (dir === -1 ? 3 : -6),
            0.13 + x * 0.000036,
            size,
            dir,
            j === (dir === 1 ? 5 : 1) ? 'coach' : (j + dir) % 4 === 0 ? 'danfo' : j === 6 ? 'van' : 'saloon',
            j,
          )
        }
      }
    },
  )
  // Panel lines of the front guardrail pass in front of the wheels.
  for (const shift of [-5, 1]) {
    const profile: Point[] = []
    for (let x = 0; x < 899; x += 8) profile.push([x, 437 + x * (0.128 + x * 0.000026) + shift])
    g.path(profile, '#d7c5b2b3', 1.2)
  }
  const blink = smooth(0.11, 0.03, Math.abs(fract(time * 1.28) - 0.3) - 0.151)
  if (blink > 0.05) {
    c.save()
    c.globalAlpha = blink
    g.glow([1255, 968], 38, '#ff8620', 0.85)
    g.disk([1255, 967], 6.6, 6.1, '#ffcc44')
    g.disk([1256, 967], 3.7, 4.4, '#fffec8')
    g.glow([1012, 952], 28, '#ffa600', 0.82)
    g.disk([1012, 952], 3.3, 5.5, '#fff7ae')
    c.restore()
  }
  // Travellers walk along the strip of pavement on the window side of
  // the parked buses. Perspective and cadence are in metres.
  const camera = new Camera(724, 599, 1330, 3.4)
  const paths = [
    { left: true, y: 1044, speed: 1.11, delay: 7.13, woman: true, kit: 2 },
    { left: false, y: 1012, speed: 1.42, delay: 8.06, woman: false, kit: 3 },
    { left: false, y: 1068, speed: 1.01, delay: 3.6, woman: true, kit: 7 },
  ]
  for (const [i, p] of paths.entries()) {
    const z = camera.ground(750, p.y)[2],
      unit = camera.scale(z)
    const dist = p.speed * time
    const x = cycle((p.left ? -dist : dist) * unit + p.delay * unit, 1830) - 156
    person(g, camera, {
      position: camera.ground(x, p.y),
      yaw: (p.left ? -1 : 1) * Math.PI * 0.5,
      distance: dist,
      speed: p.speed,
      woman: p.woman,
      height: i === 1 ? 1 : 0.934,
      kit: p.kit,
      shorts: i === 2 ? 6 : 4,
      basket: i === 2 && g.rain < 0.24,
      umbrella: g.rain > 0.26 && i !== 1,
      number: i + 14,
    })
  }
}

function beacon(g: Stage, x: number, y: number, phase: number, scale = 1) {
  const amp = Math.pow(Math.max(0, Math.sin(g.time * 4.68 + phase)), 4)
  if (amp < 0.005) return
  g.glow([x, y], scale * 18, '#ff440f', amp * 0.8)
  g.glow([x, y], scale * 7, '#ff1f00', amp)
  g.disk([x, y], 1.89 * scale, 1.55 * scale, '#ffb388')
}

function vapor(g: Stage, x: number, y: number, scale: number, seed: number) {
  const { c, time } = g
  c.save()
  c.globalCompositeOperation = 'source-over'
  const wind = Math.min(2.4, 0.3 + g.wind / 22)
  for (let j = 0; j < 25; j++) {
    const p = fract(j / 25 + time * 0.231 + seed)
    const omega = p * 5.3 + time * 0.96 - seed
    const drift = scale * (84 * p * p * wind + Math.sin(omega) * 15 * p + Math.sin(j * 3.4 + seed) * 9 * p)
    const height = scale * (123 * p + Math.sin(omega * 2.3) * 7 * p)
    const radius = scale * (6.8 + 42 * p + 6 * Math.cos(1.62 * j) * p)
    const density = (1 - p) ** 1.6 * 0.24 * (0.8 + Math.sin(j * 5.2 + seed) * 0.2)
    g.glow([x + drift, y - height], radius, '#fff5e2', density, 1.14)
  }
  c.restore()
}

export function tokyo(g: Stage) {
  beacon(g, 1052, 400, 0.8)
  beacon(g, 1084, 400, 0.8)
  beacon(g, 1067, 460, 0.8)
  beacon(g, 1274, 591, 2.4, 0.65)
  // Commuters on the gently curved expressway behind the apartment blocks.
  const line = (x: number) => 913 - (x - 1050) * 0.193 + 0.000112 * (x - 1050) ** 2
  road(
    g,
    [
      [1053, 886],
      [1075, 886],
      [1075, 872],
      [1164, 859],
      [1400, 814],
      [1418, 839],
      [1418, 856],
      [1333, 868],
      [1202, 888],
      [1100, 911],
      [1054, 918],
    ],
    [],
    () => {
      for (const dir of [-1, 1]) {
        for (let i = 0; i < 7; i++) {
          const x =
            1030 +
            cycle(g.time * dir * (dir > 0 ? 88 : 80) + i * 62 + 14 * Math.sin(i * 1.57 + dir) + dir * 55, 434)
          const y = line(x) + dir * 3
          cross(
            g,
            x,
            y,
            -0.193 + 0.000224 * (x - 1050),
            lerp(22, 12, (x - 1050) / 400),
            dir,
            i === 0 && dir === 1 ? 'coach' : i === 4 ? 'van' : i === 2 ? 'taxi' : 'saloon',
            i,
          )
        }
      }
    },
  )
  vapor(g, 627, 909, 0.53, 1.03)
  vapor(g, 1093, 972, 0.33, 2.7)
}

// Broadway-sized avenue seen from high above. Markings, crossings and cars
// share the same vanishing point so a taxi keeps its lane at every depth.
export function manhattan(g: Stage) {
  const { time, c } = g
  const mid = (y: number) => 485 + (y - 633) * 0.371
  const width = (y: number) => Math.max(0, y - 633) * 0.133
  const path = (lane: number, y: number): Point => [mid(y) + lane * width(y), y]
  const edges: Point[] = [
    [518, 741],
    [536, 741],
    [585, 828],
    [599, 858],
    [624, 892],
    [643, 949],
    [679, 1009],
    [685, 1024],
    [580, 1024],
    [570, 962],
    [558, 920],
    [549, 870],
    [538, 830],
    [527, 802],
  ]
  road(g, edges, [], () => {
    g.poly(
      edges,
      g.gradient([526, 734], [632, 1033], '#45475804', '#49484dc9', '#45454df3', '#413f47', '#34313a'),
    )
    for (const lane of [-0.91, -0.328, 0.293, 0.878]) {
      for (let i = 0; i < 38; i++) {
        const y = 633 + 391 / (1 + i * 0.083)
        const next = 633 + 391 / (1 + (i + 0.35) * 0.083)
        g.path(
          [path(lane, y), path(lane, next)],
          Math.abs(lane) > 0.8 ? '#e1a35c95' : '#d4cbbc88',
          width(y) * 0.0145,
        )
      }
    }
    for (const level of [974, 850, 797, 766]) {
      for (const dy of [0, -0.067]) {
        const y = level + dy * (level - 633)
        const w = width(y)
        for (let j = -7; j <= 7; j++) {
          const [x] = path(j / 7, y)
          g.path(
            [
              [x, y],
              [x + w * 0.035, y + w * 0.1],
            ],
            '#cabe9ba8',
            w * 0.052,
          )
        }
      }
    }
    const vehicles: { y: number; lane: number; j: number }[] = []
    for (const lane of [-1, 0, 1])
      for (let j = 0; j < 17; j++) {
        const z = cycle(
          1 + j * 0.245 + Math.sin(j * 2.86 + lane) * 0.056 + lane * 0.125 - time * (0.177 + lane * 0.012),
          4.14,
        )
        const y = 633 + 391 / (z + 0.88)
        if (y > 729 && y < 1054) vehicles.push({ y, lane, j })
      }
    for (const { y, lane, j } of vehicles.sort((a, b) => a.y - b.y)) {
      const [x] = path(lane * 0.595, y)
      const s = width(y) * 0.242
      const dark = clamp(0.158 + 0.93 * g.night + g.storm * 0.49 + g.sunset * 0.293)
      const taxi = (j + lane * 2) % 3 !== 0
      c.save()
      c.translate(x, y)
      c.transform(s, 0, s * (0.22 + 0.041 * lane), s, 0, 0)
      g.disk([0, 0.09], 0.71, 0.39, '#0d1016aa')
      g.poly(
        [
          [-0.5, -0.65],
          [0.49, -0.66],
          [0.5, 0.28],
          [0.38, 0.405],
          [-0.47, 0.35],
        ],
        taxi ? '#d68416' : paints[(j + lane + 8) % 7],
      )
      g.poly(
        [
          [-0.48, -0.65],
          [-0.365, -0.95],
          [0.337, -0.95],
          [0.475, -0.66],
          [0.416, -0.084],
          [-0.42, -0.094],
        ],
        '#253343',
      )
      g.poly(
        [
          [-0.411, -0.721],
          [0.38, -0.728],
          [0.352, -0.411],
          [-0.36, -0.413],
        ],
        taxi ? '#ffcd59' : '#b8bdbe',
      )
      if (taxi)
        g.path(
          [
            [-0.184, -0.576],
            [0.18, -0.576],
          ],
          '#ffefcc',
          0.093,
        )
      g.path(
        [
          [-0.21, 0.205],
          [0.21, 0.205],
        ],
        '#291e26',
        0.111,
      )
      c.restore()
      const lit = smooth(731, 811, y) * dark
      if (lit > 0.02)
        for (const side of [-0.37, 0.37])
          g.lamp([x + s * (side + 0.031), y + s * 0.173], 0.17 + s * 0.105, false, lit)
    }
  })
  vapor(g, 846, 789, 1.1, 0.23)
  vapor(g, 1168, 847, 0.53, 0.52)
  vapor(g, 361, 885, 0.77, 0.053)
  beacon(g, 525, 558, 0.1)
  beacon(g, 795, 537, 3.9, 0.69)
}
