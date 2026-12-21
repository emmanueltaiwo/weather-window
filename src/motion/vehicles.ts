import { smooth } from '../weather'
import { material } from '../assets'
import { panel as paintPanel } from './enamel'
import { Camera, Stage, cycle, tau, type Point, type Vec, type Paint } from './stage'

export type Vehicle = {
  x: number
  z: number
  speed: number
  toward: boolean
  keke?: boolean
  red?: boolean
  yaw?: number
  offset?: number
}

// A danfo and a keke share a chassis transform. Units are metres. Spokes
// follow the distance covered, independently of the spring-mounted body.
export function vehicle(g: Stage, cam: Camera, v: Vehicle) {
  const { x, z, toward, keke } = v
  const { c } = g
  const s = cam.scale(z),
    L = keke ? 1.3 : 2.18,
    W = keke ? 0.686 : 0.923,
    H = keke ? 1.78 : 2.06
  const seed = v.offset ?? 0,
    side = x > 0 ? -1 : 1
  const bump = 0.021 * Math.sin(z * 1.62 + seed) + 0.005 * Math.sin(z * 4.19)
  const base: Vec = [x, bump, z]
  const transform = cam.body(base, v.yaw ?? 0, 1, 0.007 * Math.sin(z * 0.67), 0.013 * Math.cos(z * 1.26))
  const p = (a: number, b: number, d: number) => cam.project(transform(a, b, d))
  const polygon = (fill: Paint, ...points: Point[]) => g.poly(points, fill)
  const line = (color: Paint, size: number, ...points: Point[]) => g.path(points, color, size * s)
  const vertical = (...colors: string[]) => g.gradient(p(0, H, -L), p(0, 0.24, -L), ...colors)
  const road = (a: number, d: number) => cam.point(x + a, 0, z + d)
  const at = (a: number, b: number, d = -L) => transform(a, b, d)
  const front: Vec = at(0, 0)
  if (cam.project(at(-W, H, L))[1] > 1045 && cam.project(at(W, H, L))[1] > 1045) return
  c.save()
  c.globalAlpha *= 1 - smooth(75, 126, z)
  if (c.globalAlpha < 0.005) {
    c.restore()
    return
  }
  const black = '#171618'
  const metal = keke ? undefined : material()
  const shadow = [at(-W, 0, -L), at(-W, 0, L), at(W, 0, L), at(W, 0, -L)]
  const shifted = [at(-W, H, -L), at(-W, H, L), at(W, H, L), at(W, H, -L)]
  c.save()
  c.globalAlpha *= g.opacity * 0.84
  polygon('#2c1f18', ...hull([...shadow, ...shifted].map((q) => g.shadow(cam, q))))
  c.restore()
  g.glow(cam.project(base), s * 1.76, '#100c09', 0.84, 0.39)
  g.glow(road(0, -L * 0.58), s * 1.25, '#1a1511', 0.91, 0.49)
  g.glow(road(0, L * 0.6), s * 1.17, '#1c1615', 0.94, 0.33)
  const lit = Math.max(g.night, g.storm * 0.82)
  const lamps = lit > 0.31
  if (lamps) {
    for (const a of [-0.68, 0.68]) {
      const light = road(a * W, -L - 0.83)
      g.glow(
        light,
        s * 0.62,
        toward ? '#ffb637' : '#ff3e0c',
        lit * (toward ? 0.48 : 0.27) * (0.64 + 0.52 * g.rain),
        1.38,
      )
    }
  }
  if (g.rain > 0.1) {
    const ref = cam.project(front)
    g.glow(ref, s * 1.22, '#efa128', g.rain * 0.36, 1.12)
  }
  const wheel = (a: number, d: number, r: number) => {
    const centerY = r
    const rim = (k: number, w: number, n: number, phase = 0) => {
      const pts: Point[] = []
      for (let i = 0; i < n; i++) {
        const u = (i * tau) / n + phase
        pts.push(cam.point(x + a + w, centerY + r * k * Math.sin(u), z + d + r * k * Math.cos(u)))
      }
      return pts
    }
    const width = keke ? 0.083 : 0.115,
      n = s > 54 ? 18 : 10
    const outer = rim(1, side * width, n)
    const inner = rim(1, -side * width, n)
    const grad = g.gradient(outer[0], outer[n / 2], '#302b27', '#464142', '#241f20', '#161419')
    g.poly(inner, '#131316')
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      polygon(grad, inner[i], inner[j], outer[j], outer[i])
    }
    g.poly(outer, '#322e30', '#17151b', s * 0.017)
    g.poly(rim(0.76, side * width, n), '#211f23')
    g.poly(rim(0.57, side * width, n), vertical('#d1cfc6', '#969390', '#4e515b'), '#54504c', s * 0.016)
    if (s > 23) {
      const spin = (toward ? -z : z) / r
      const pts = rim(0.41, side * width, n === 18 ? 6 : 4, spin)
      const middle = cam.point(x + a + side * width, centerY, z + d)
      for (const pt of pts) g.disk(pt, 0.019 * s, 0.029 * s, '#25242b')
      g.disk(middle, s * 0.037, s * 0.066, '#989797')
    }
  }
  if (!keke) {
    for (const ax of [-side, side]) {
      wheel(0.765 * ax, 1.37, 0.357)
      wheel(0.765 * ax, -1.41, 0.357)
    }
  } else {
    wheel(-side * 0.53, 0.74, 0.243)
    wheel(side * 0.53, 0.74, 0.243)
    wheel(0, -0.994, 0.257)
  }
  // The roof and body are built from projected panels. Glazing receives
  // reflections of sky, buildings and the darkened cabin as the angle moves.
  const y0 = keke ? 0.365 : 0.39,
    lower = keke ? 0.8 : 1.043,
    eave = H - 0.095
  const panel = vertical('#ffdf68', '#fbc03a', '#efa218', '#df8d08', '#a56319')
  const flank = vertical('#de9f37', '#b97d20', '#b36a11', '#875221')
  const cabin = g.gradient(p(-W, eave, -L), p(W, lower, -L), '#535e67', '#34383a', '#232126', '#3d3b38')
  const nearWidth = W * (keke ? 0.765 : 0.987)
  const sidePoint = (h: number, d: number) => {
    const half = keke ? W * (1 - 0.33 * smooth(0.43, 1, -d / L)) : W
    const rake = (keke ? 0.34 : toward ? 0.294 : 0.132) * smooth(lower - 0.06, eave, h)
    return p(side * half * (1 - 0.09 * smooth(lower, eave, h)), h, d - (d / L) * rake)
  }
  const face = (u: number, h: number) => {
    const rake = (keke ? 0.34 : toward ? 0.294 : 0.132) * smooth(lower - 0.06, eave, h)
    return p(nearWidth * u * (1 - 0.09 * smooth(lower, eave, h)), h, -L + rake)
  }
  const strip = (height: number, thick: number, color: Paint, from = -1, to = 1) =>
    polygon(color, face(from, height), face(to, height), face(to, height + thick), face(from, height + thick))
  const bar = (height: number, thick: number, color: Paint) =>
    polygon(
      color,
      sidePoint(height, L),
      sidePoint(height, -L),
      sidePoint(height + thick, -L),
      sidePoint(height + thick, L),
    )
  g.poly(
    [
      sidePoint(y0, -L),
      sidePoint(y0, L),
      sidePoint(lower, L),
      sidePoint(eave, L),
      sidePoint(eave, -L),
      sidePoint(lower, -L),
    ],
    flank,
    '#796043',
    s * 0.013,
  )
  if (!keke) {
    // The sliding side door has three glazed bays and rubber seals.
    for (let i = 0; i < 3; i++) {
      const a = -L + 0.102 + i * 1.405,
        b = a + 1.274
      const glass = [
        sidePoint(lower + 0.08, a),
        sidePoint(lower + 0.08, b),
        sidePoint(eave - 0.12, b),
        sidePoint(eave - 0.12, a),
      ]
      g.poly(glass, cabin, black, 0.056 * s)
      line('#d0d6d369', 0.022, glass[3], glass[2])
      line('#080b12cc', 0.025, sidePoint(lower + 0.08, a + 0.62), sidePoint(eave - 0.12, a + 0.62))
      if (s > 24) {
        const seat = sidePoint(lower + 0.193, a + 0.89)
        g.disk(seat, s * 0.064, s * 0.108, '#1a171bd9')
        line('#ffe6bc36', 0.019, sidePoint(lower + 0.13, a + 0.24), sidePoint(eave - 0.16, a + 0.43))
      }
    }
    bar(0.84, 0.06, '#2e221c')
    bar(0.74, 0.036, '#211c1f')
    bar(0.46, 0.034, '#7b4d1f')
    for (const j of [-0.74, 0.73]) {
      line('#74451a', 0.014, sidePoint(y0, j), sidePoint(eave - 0.05, j))
      line(black, 0.044, sidePoint(1, j + 0.08), sidePoint(1, j + 0.29))
    }
    if (metal && s > 14) {
      const far = toward ? L : -L
      for (let i = 0; i < 3; i++) {
        const u = i / 3,
          v = (i + 1) / 3
        const a = far * (1 - 2 * u),
          b = far * (1 - 2 * v)
        const top = sidePoint(eave, a),
          end = sidePoint(eave, b)
        const base = [sidePoint(y0, b), sidePoint(y0, a)] as const
        paintPanel(c, metal, [4 + u * 1528, 563, 1528 / 3, 454], [top, end, ...base])
      }
      g.poly([sidePoint(y0, -L), sidePoint(y0, L), sidePoint(eave, L), sidePoint(eave, -L)], '#26192545')
    }
    for (const d of [1.37, -1.41]) {
      const arc: Point[] = []
      for (let i = 0; i <= 12; i++) {
        const theta = (i * Math.PI) / 12
        arc.push(sidePoint(0.344 + 0.423 * Math.sin(theta), d - 0.439 * Math.cos(theta)))
      }
      g.poly(arc, '#262122', '#73491e', s * 0.028)
      wheel(0.795 * side, d, 0.355)
    }
  } else {
    // Open side and cloth canopy of the three-wheeler.
    const sideWindow = [
      sidePoint(0.7, -L + 0.45),
      sidePoint(0.7, L - 0.12),
      sidePoint(eave - 0.13, L - 0.15),
      sidePoint(eave - 0.13, -L + 0.36),
    ]
    g.poly(sideWindow, '#181719', '#352922', 0.038 * s)
    polygon(
      '#856346',
      sidePoint(0.83, -0.39),
      sidePoint(0.85, -0.05),
      sidePoint(1.21, -0.16),
      sidePoint(1.26, -0.43),
    )
    g.disk(sidePoint(1.32, -0.29), 0.082 * s, 0.121 * s, '#34241e')
    line('#f6b939', 0.044, sidePoint(0.71, 0.36), sidePoint(eave - 0.11, 0.36))
    bar(eave - 0.21, 0.23, '#302f34')
    bar(0.44, 0.16, '#2a211f')
  }
  const farH = eave,
    roofW = W * 0.9
  const roof = [p(-roofW, farH, L - 0.16), p(roofW, farH, L - 0.16), face(1, eave), face(-1, eave)]
  g.poly(
    roof,
    keke ? '#4b4845' : g.gradient(roof[0], roof[2], '#ffd56a', '#e9a83a', '#ffcb57'),
    keke ? black : '#cd892a',
    0.035 * s,
  )
  if (!keke)
    for (const q of [-0.74, -0.37, 0, 0.37, 0.74])
      line('#fff0ae80', 0.023, p(q * W, farH, L - 0.28), face(q, eave))
  const facePath = [face(-1, y0), face(1, y0), face(1, lower), face(1, eave), face(-1, eave), face(-1, lower)]
  g.poly(facePath, panel, '#85521d', 0.017 * s)
  const windowEdge = [
    face(-0.91, lower + 0.047),
    face(0.91, lower + 0.047),
    face(0.915, eave - 0.11),
    face(-0.915, eave - 0.11),
  ]
  g.poly(windowEdge, cabin, '#2d2927', 0.058 * s)
  const silhouette = (q: number, shirt: string) => {
    const head = face(q, lower + (keke ? 0.405 : 0.418))
    g.disk(head, s * 0.087, s * 0.112, '#29201f')
    g.disk([head[0] + 0.024 * s, head[1] + 0.014 * s], s * 0.065, s * 0.082, '#50362a')
    polygon(
      shirt,
      face(q - 0.24, lower + 0.082),
      face(q - 0.16, lower + 0.28),
      face(q + 0.14, lower + 0.295),
      face(q + 0.25, lower + 0.079),
    )
  }
  if (s > 24) {
    silhouette(keke ? 0 : 0.44, '#5a514d')
    if (!keke) silhouette(-0.5, '#71513c')
  }
  const sheen = g.gradient(windowEdge[0], windowEdge[2], '#abbcaf19', '#deedff40', '#cad6f541', '#a5bce422')
  g.poly(windowEdge, sheen)
  line('#ebeff347', 0.038, face(-0.4, lower + 0.091), face(0.14, eave - 0.13))
  line('#ebeff329', 0.015, face(-0.22, lower + 0.09), face(0.32, eave - 0.13))
  line(keke ? '#1a1b1e' : '#ffe185', 0.057, face(-0.99, eave), face(0.99, eave))
  strip(lower, 0.022, '#9b692d')
  const lampsOn = g.night + g.storm > 0.32
  if (keke) {
    strip(eave - 0.115, 0.171, '#393533')
    strip(0.6, 0.064, '#272126')
    strip(0.493, 0.027, '#be731d')
    const head = face(0, 0.646)
    g.disk(head, s * 0.158, s * 0.147, '#473d34')
    g.disk(head, s * 0.125, s * 0.113, '#bcbbb3')
    g.disk(head, s * 0.087, s * 0.081, '#e8e7da')
    if (lampsOn) g.lamp(head, 0.102 * s, false, 1)
    strip(0.346, 0.06, '#403938')
    line('#16181f', 0.03, face(-0.62, lower + 0.08), face(0.49, lower + 0.49))
  } else if (toward) {
    strip(0.655, 0.31, '#25242a')
    for (const y of [0.696, 0.751, 0.806, 0.861, 0.916]) strip(y, 0.011, '#65605a', -0.59, 0.59)
    for (const q of [-1, 1]) {
      const lamp = face(0.755 * q, 0.81)
      g.disk(lamp, s * 0.122, s * 0.104, '#abaeb4')
      g.disk(lamp, s * 0.086, s * 0.08, '#eceddc')
      if (lampsOn) g.lamp(lamp, s * 0.114, false, 1)
      line('#232128', 0.024, face(0.42 * q, lower + 0.06), face(0.42 * q + 0.31, lower + 0.39))
      line('#15171b', 0.017, face(0.42 * q + 0.1, lower + 0.29), face(0.42 * q + 0.42, lower + 0.51))
    }
    g.disk(face(0, 0.82), s * 0.086, s * 0.087, '#9d9480')
    g.disk(face(0, 0.82), s * 0.058, s * 0.058, '#424346')
    strip(0.405, 0.104, '#2b2828')
  } else {
    strip(0.905, 0.048, '#252222')
    strip(0.997, 0.028, '#251f1e')
    strip(0.636, 0.081, '#b87225', -0.43, 0.43)
    strip(0.697, 0.021, '#e9af42', -0.43, 0.43)
    for (const q of [-1, 1]) {
      const tail = (height: number, h: number, color: string) => strip(height, h, color, 0.73 * q, 0.94 * q)
      tail(0.532, 0.258, '#472824')
      tail(0.561, 0.137, '#901e12')
      tail(0.73, 0.035, '#e88b16')
      if (lampsOn) g.lamp(face(q * 0.842, 0.626), 0.076 * s, true, 0.95)
      line('#925c29', 0.014, face(0.64 * q, 0.54), face(0.64 * q, 0.856))
    }
    strip(0.387, 0.099, '#342c27')
  }
  if (metal && s > 14) {
    // Windscreen and lower body sit at different rakes.
    const x = toward ? 4 : 779,
      width = 749
    paintPanel(c, metal, [x, 3, width, 251], [face(-1, eave), face(1, eave), face(1, lower), face(-1, lower)])
    paintPanel(c, metal, [x, 254, width, 299], [face(-1, lower), face(1, lower), face(1, y0), face(-1, y0)])
    const reflected = g.gradient(
      face(-1, eave),
      face(1, lower),
      '#9bc4e438',
      '#c3dbec25',
      '#fbdb9707',
      '#fff0cb38',
    )
    g.poly(windowEdge, reflected)
    if (lampsOn)
      for (const q of [-1, 1])
        g.lamp(
          face((toward ? 0.777 : 0.83) * q, toward ? 0.76 : 0.748),
          s * (toward ? 0.103 : 0.068),
          !toward,
        )
  }
  strip(y0 - 0.038, 0.052, '#1d1a1b')
  strip(y0 + 0.065, 0.018, '#afa397')
  strip(y0 + 0.01, 0.13, '#121319', -0.23, 0.23)
  strip(y0 + 0.018, 0.096, '#d5dcc3', -0.203, 0.21)
  if (s > 25) {
    for (let i = 0; i < 7; i++) strip(y0 + 0.038, 0.052, '#416466', -0.16 + i * 0.047, -0.143 + i * 0.047)
    for (const sign of [-1, 1]) {
      const a = face(sign * 1.01, lower + 0.19),
        b = face(sign * (keke ? 1.42 : 1.13), lower + 0.303)
      line('#302928', 0.022, a, b)
      g.disk(b, s * 0.055, s * 0.089, '#292529')
      g.disk([b[0] + s * 0.013, b[1] - 0.016 * s], s * 0.032, s * 0.052, '#59595a')
    }
  }
  // Small marks on the paint make the vehicle read at the scale of the street.
  if (s > 45)
    for (let i = 0; i < 14; i++) {
      const u = Math.sin(i * 12.12 + 1.1) * 0.81,
        h = y0 + 0.149 + 0.13 * Math.abs(Math.sin(i * 3.61))
      line('#4e311437', 0.012, face(u, h), face(u + 0.035, h - 0.012))
    }
  c.restore()
}

function hull(points: Point[]) {
  const cross = (a: Point, b: Point, c: Point) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  const edge = (items: Point[]) => {
    const result: Point[] = []
    for (const p of items) {
      while (result.length >= 2 && cross(result.at(-2)!, result.at(-1)!, p) <= 0) result.pop()
      result.push(p)
    }
    return result
  }
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  return [...edge(points).slice(0, -1), ...edge(points.reverse()).slice(0, -1)]
}

export const mushinCamera = new Camera(503, 593, 1182, 4.43)
export function traffic(g: Stage) {
  const vehicles: Vehicle[] = []
  const t = g.time
  for (let i = 0; i < 4; i++) {
    const outgoing = 3.5 + cycle(t * 4.74 + 11.8 + 31 * i, 124)
    const approaching = 3.5 + cycle(19.8 + 31 * i - t * 5.36, 124)
    vehicles.push({
      x: 6.88 + 0.19 * Math.sin(0.125 * outgoing),
      z: outgoing,
      toward: false,
      speed: 4.74,
      offset: i,
    })
    vehicles.push({
      x: 3.03 + 0.16 * Math.sin(0.14 * approaching),
      z: approaching,
      toward: true,
      keke: i % 2 === 0,
      speed: 5.36,
      offset: i,
    })
  }
  return vehicles
}
