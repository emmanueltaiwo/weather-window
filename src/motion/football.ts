import { lerp, smooth } from '../weather'
import { Camera, Stage, cycle, distance, fract, mix3, tau, type Vec } from './stage'
import { person, type Person } from './people'

// The goalposts are 4.45 m apart on the plane of the pitch.
// All coordinates in the match, including passes, are in metres.
const pitch = new Camera(763, 580, 1130, 4.4)
export const period = 12.8
export const impacts = [
  0.53, 1.3, 2.33, 2.89, 3.37, 4.01, 4.38, 4.95, 5.89, 6.56, 7.14, 8.14, 8.83, 9.53, 10.53, 11.28, 12.19,
]
type Key = [number, number, number]
type Player = {
  shirt: number
  shorts: number
  number: number
  touches: number[]
  path: Key[]
  height?: number
}
// A small game. A one-two down the right, a parried shot, then a counter
// through the centre. End poses join the start with matching velocities.
const team: Player[] = [
  {
    shirt: 1,
    shorts: 4,
    number: 10,
    touches: [0.53, 1.3, 4.01, 4.38, 12.19],
    path: [
      [0, 0.05, 14.34],
      [0.53, 1.29, 14.8],
      [1.3, 2.94, 15.62],
      [2.65, 4.04, 16.23],
      [3.35, 4.3, 16.02],
      [4.01, 4.46, 16.55],
      [4.38, 4.68, 17.05],
      [4.97, 5.05, 17.85],
      [5.55, 4.89, 18.03],
      [6.75, 2.59, 16.02],
      [8.17, 0.63, 15.64],
      [9.51, -0.44, 15.35],
      [11.14, -0.88, 14.45],
      [12.19, -1.03, 14.1],
    ],
  },
  {
    shirt: 2,
    shorts: 3,
    number: 7,
    touches: [2.33, 2.89, 3.37],
    path: [
      [0, 7.06, 14.5],
      [1.3, 7.57, 15.01],
      [2.33, 7.53, 15.81],
      [2.89, 7.16, 16.1],
      [3.37, 6.85, 16.62],
      [4.45, 6.96, 17.28],
      [5.58, 7.85, 17.64],
      [7.26, 6.7, 15.41],
      [8.51, 4.81, 14.61],
      [10.99, 6.54, 14.15],
    ],
  },
  {
    shirt: 0,
    shorts: 4,
    number: 6,
    touches: [5.89, 6.56, 7.14],
    height: 0.97,
    path: [
      [0, 3.1, 17.64],
      [1.43, 4.18, 17.39],
      [2.42, 5.78, 16.66],
      [3.62, 5.36, 17.83],
      [4.6, 3.68, 18.19],
      [5.48, 3.11, 17.87],
      [5.89, 2.88, 17.32],
      [6.56, 1.63, 16.81],
      [7.14, 0.32, 16.63],
      [8.4, -0.61, 17.18],
      [9.32, -0.76, 17.69],
      [10.86, 0.87, 17.53],
      [12.36, 2.52, 17.68],
    ],
  },
  {
    shirt: 0,
    shorts: 3,
    number: 4,
    touches: [8.14, 8.83, 9.53],
    height: 1.01,
    path: [
      [0, -4.76, 16.93],
      [1.4, -2.12, 16.1],
      [2.74, -0.54, 16.65],
      [4.5, 1.79, 18.75],
      [5.65, 0.56, 19.4],
      [7.14, -2.68, 18.05],
      [8.14, -4.03, 16.54],
      [8.83, -4.39, 15.58],
      [9.53, -3.43, 14.61],
      [10.43, -3.38, 14.34],
      [11.56, -4.95, 16.08],
    ],
  },
  {
    shirt: 3,
    shorts: 2,
    number: 9,
    touches: [10.53, 11.28],
    height: 0.98,
    path: [
      [0, -3.19, 13.04],
      [1.8, -1.04, 13.73],
      [3.86, 0.76, 14.83],
      [5.31, 0.84, 16.22],
      [6.96, -1.45, 15.64],
      [8.11, -2.51, 14.99],
      [9.03, -2.19, 14.28],
      [10.53, -1.91, 13.25],
      [11.28, -1.86, 13.21],
      [12.22, -2.95, 12.64],
    ],
  },
  {
    shirt: 8,
    shorts: 4,
    number: 1,
    touches: [],
    height: 1.04,
    path: [
      [0, 5.19, 20.24],
      [1.25, 5.52, 20.22],
      [2.55, 6.25, 20.11],
      [3.6, 6.19, 19.92],
      [4.38, 5.49, 19.81],
      [4.95, 6.19, 19.69],
      [5.48, 5.97, 19.93],
      [6.58, 4.98, 20.23],
      [9.25, 4.73, 20.27],
      [11.73, 4.94, 20.21],
    ],
  },
]

// time, X, Z, height of ball centre, release impulse in Y for the following leg.
const passes: [number, number, number, number, number][] = [
  [0, 0.74, 14.57, 0.12, 0.39],
  [0.53, 1.85, 15.11, 0.12, 0.91],
  [1.3, 3.59, 15.77, 0.12, 1.82],
  [2.33, 7.01, 15.81, 0.12, 0.83],
  [2.89, 6.81, 16.38, 0.12, 0.51],
  [3.37, 6.36, 16.69, 0.12, 0.96],
  [4.01, 4.87, 16.92, 0.12, 0.82],
  [4.38, 4.95, 17.64, 0.12, 0],
  [4.95, 5.58, 19.56, 1.51, 1.1],
  [5.89, 2.48, 17.02, 0.12, 0.76],
  [6.56, 1.03, 16.62, 0.12, 0.81],
  [7.14, -0.28, 16.54, 0.12, 2.52],
  [8.14, -4.17, 15.96, 0.12, 0.67],
  [8.83, -4.05, 15.03, 0.12, 0.58],
  [9.53, -2.97, 14.29, 0.12, 0.8],
  [10.53, -1.69, 13.79, 0.12, 0.46],
  [11.28, -1.44, 13.63, 0.12, 1.12],
  [12.19, -0.49, 14.24, 0.12, 0.91],
  [period, 0.74, 14.57, 0.12, 0],
]
const r = 0.12
export function ballAt(t: number): Vec {
  const sec = cycle(t, period)
  const index = passes.findIndex((p) => p[0] > sec)
  const [a, x, z, height, up] = passes[index - 1],
    [b, xx, zz, destY] = passes[index]
  const dt = sec - a,
    T = b - a,
    u = dt / T,
    gravity = 9.81
  // Choose take-off speed for the shot. Other passes lose energy to the
  // surface with each impact, eventually rolling along the ground.
  let v = destY > r ? (destY - height) / T + 0.5 * gravity * T : up
  let y = height,
    remaining = dt
  for (let n = 0; n < 7; n++) {
    const hit = (v + Math.sqrt(v * v + 2 * gravity * Math.max(0, y - r))) / gravity
    if (remaining <= hit) {
      y += v * remaining - gravity * remaining * remaining * 0.5
      break
    }
    remaining -= hit
    v = (gravity * hit - v) * 0.42
    y = r
    if (v < 0.15) break
  }
  const f = u + 0.114 * u * (1 - u)
  return [lerp(x, xx, f), Math.max(r, y), lerp(z, zz, f)]
}
function at(path: Key[], t: number): Vec {
  const sec = cycle(t, period)
  let i = path.length - 1
  while (i > 0 && path[i][0] > sec) i--
  const key = (n: number): Key => {
    const p = path[(n + path.length) % path.length]
    return [p[0] + Math.floor(n / path.length) * period, p[1], p[2]]
  }
  const prev = key(i - 1),
    start = key(i),
    end = key(i + 1),
    next = key(i + 2)
  const duration = end[0] - start[0],
    u = (sec - start[0]) / duration
  const curve = (axis: 1 | 2) => {
    const a = start[axis],
      b = end[axis]
    const va = (end[axis] - prev[axis]) / (end[0] - prev[0]),
      vb = (next[axis] - start[axis]) / (next[0] - start[0])
    return lerp(a, b, u * u * (3 - 2 * u)) + u * (1 - u) * duration * ((1 - u) * va - u * vb)
  }
  return [curve(1), 0, curve(2)]
}

// Integrate distance over each curved route so a change of direction or
// speed never resets a runner's stride phase.
const steps = 640
const phases = team.map(({ path }) => {
  const accum = [0]
  let last = at(path, 0)
  for (let i = 1; i <= steps; i++) {
    const pos = at(path, (period * i) / steps),
      d = distance(last, pos)
    const stride = lerp(1.36, 2.32, smooth(0.57, 2.18, (d * steps) / period))
    accum.push(accum[i - 1] + d / stride)
    last = pos
  }
  return accum.map((v) => (v * Math.round(accum[steps])) / accum[steps])
})

function rawPlayers(t: number) {
  const time = cycle(t, period)
  const football = ballAt(time)
  return team.map(({ path, shirt, shorts, number, touches, height }, i): Person => {
    const position = at(path, time)
    const before = at(path, time - 0.06),
      after = at(path, time + 0.06)
    const velocity = distance(before, after) / 0.12
    const heading = mix3(football, after, 0.87 + 0.127 * smooth(0.2, 0.93, velocity))
    const closest = touches.find((p) => Math.abs(p - time) < 0.39)
    let kick = 0,
      contact: Person['contact']
    if (closest !== undefined) {
      const rel = time - closest,
        target = ballAt(closest)
      const weight = 1 - smooth(0.02, 0.34, Math.abs(rel))
      heading[0] = lerp(heading[0], target[0], weight)
      heading[2] = lerp(heading[2], target[2], weight)
      kick =
        rel < -0.015
          ? -0.62 * Math.sin(Math.PI * smooth(-0.31, -0.015, rel))
          : 0.89 * Math.sin(Math.PI * smooth(-0.015, 0.29, rel))
      contact = { target, weight: 1 - smooth(0.015, 0.135, Math.abs(rel)) }
    }
    const keeper = number === 1
    const block = keeper ? 1 - smooth(0.032, 0.332, Math.abs(time - 4.95)) : 0
    if (keeper) position[1] = Math.max(0, 0.142 - 4.905 * (time - 4.94) ** 2)
    const yaw = keeper
      ? Math.PI + 0.35 * Math.tanh(position[0] - football[0])
      : Math.atan2(heading[0] - position[0], heading[2] - position[2])
    const k = (time * steps) / period,
      n = Math.floor(k)
    const phase = lerp(phases[i][n], phases[i][n + 1], fract(k)) + 0.13 * i
    return {
      position,
      yaw,
      kit: shirt,
      shorts,
      number,
      height,
      phase,
      contact,
      speed: velocity,
      distance: 0,
      kick,
      keeper: keeper ? 0.3 + 0.7 * block : 0,
      sporty: true,
    }
  })
}
// Unwrap headings before blending so a player turns through a stop
// without spinning a half-turn within a single presented frame.
const headings = (() => {
  const snapshots = Array.from({ length: steps }, (_, i) =>
    rawPlayers((i * period) / steps).map((p) => p.yaw),
  )
  return team.map((_, actor) => {
    const angles: number[] = []
    for (let i = -10; i < steps + 11; i++) {
      const value = snapshots[(i + steps) % steps][actor]
      const prior = angles.at(-1) ?? value
      angles.push(prior + Math.atan2(Math.sin(value - prior), Math.cos(value - prior)))
    }
    return Array.from({ length: steps + 1 }, (_, n) => {
      let sum = 0,
        weights = 0
      for (let j = -10; j <= 10; j++) {
        const w = Math.exp((-j * j) / 38)
        sum += angles[n + 10 + j] * w
        weights += w
      }
      return sum / weights
    })
  })
})()
export function playersAt(t: number) {
  const k = (cycle(t, period) * steps) / period
  return rawPlayers(t).map((p, i) => ({
    ...p,
    yaw: lerp(headings[i][Math.floor(k)], headings[i][Math.floor(k) + 1], fract(k)),
  }))
}
function football(g: Stage, position: Vec) {
  const loc = pitch.project(position),
    radius = pitch.scale(position[2]) * r
  const drop = g.shadow(pitch, position)
  g.glow(drop, radius * (1.65 + 0.51 * position[1]), '#150e0c', 0.87 / (1 + 0.83 * position[1]), 0.52)
  const [x, y] = loc
  const c = g.c,
    angle = g.time * 9.1
  const leather = c.createRadialGradient(x + radius * 0.39, y - radius * 0.44, 0, x, y, radius * 1.1)
  leather.addColorStop(0, '#fffdf0')
  leather.addColorStop(0.59, '#ebd4ae')
  leather.addColorStop(1, '#533d32')
  g.disk(loc, radius, radius, leather)
  c.save()
  c.clip()
  for (let i = 0; i < 9; i++) {
    const lat = ((i % 3) - 1) * 0.85,
      theta = angle + (Math.floor(i / 3) * tau) / 3 + lat * 0.85
    const face = Math.cos(theta)
    if (face < -0.22) continue
    const mid = x + radius * (Math.sin(theta) * Math.cos(lat))
    const row = y + radius * Math.sin(lat)
    g.disk([mid, row], radius * 0.22 * Math.max(0.12, face), radius * 0.218, '#363331', lat * 0.46)
  }
  c.restore()
}
export function match(g: Stage) {
  const t = g.time,
    players = playersAt(t)
  const ball = ballAt(t)
  const cast = players.map((player) => ({ z: player.position[2], draw: () => person(g, pitch, player) }))
  cast.push({ z: ball[2] - 0.15, draw: () => football(g, ball) })
  if (g.rain < 0.38)
    for (const impact of impacts) {
      const elapsed = cycle(t - impact, period)
      if (elapsed > 0.61 || impact === 4.95) continue
      const p = ballAt(impact)
      for (let i = 0; i < 7; i++) {
        const a = impact * 5 + i * 2.61
        const q = pitch.point(
          p[0] + Math.sin(a) * elapsed,
          0.06 + elapsed * 0.3,
          p[2] + Math.cos(a) * elapsed,
        )
        g.glow(q, 5 + elapsed * 19, '#ffc987', 0.16 * (1 - elapsed / 0.61), 0.8)
      }
    }
  for (const actor of cast.sort((a, b) => b.z - a.z)) actor.draw()
}
