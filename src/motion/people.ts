import { clamp, lerp, smooth } from '../weather'
import { Camera, Stage, fract, mix2, mix3, tau, type Vec, type Point } from './stage'

export interface Person {
  position: Vec
  yaw: number
  distance: number
  speed: number
  kit: number
  shorts?: number
  height?: number
  number?: number
  kick?: number
  contact?: { target: Vec; weight: number }
  phase?: number
  keeper?: number
  woman?: boolean
  basket?: boolean
  umbrella?: boolean
  sporty?: boolean
  beach?: boolean
  look?: number
  lean?: number
}

// Palettes are ordered from the core shadow of a fold to its rim light.
const fabric = [
  ['#47110e', '#b00f20', '#e62828', '#ffa38c'], // red
  ['#5c3103', '#ca7511', '#ffc113', '#fff594'], // gold
  ['#112447', '#164589', '#2466ac', '#8ab4db'], // blue
  ['#5e5656', '#b8b1a8', '#f3f0e8', '#fffbe7'], // linen
  ['#101316', '#151e2b', '#303746', '#777b80'], // navy
  ['#10332a', '#226246', '#39a36e', '#a6d787'], // green
  ['#4c1c48', '#94245c', '#d8548f', '#fabb95'], // rose
  ['#321c14', '#663c26', '#a97539', '#ffdb7a'], // ochre
  ['#0b333b', '#075462', '#118d9b', '#96e7ce'], // teal
  ['#431214', '#7d2723', '#ca5430', '#f89d61'], // rust
]
const skinTones = [
  ['#150e10', '#3a201b', '#6e3b26', '#b97742'],
  ['#291611', '#572b20', '#985732', '#e49c60'],
  ['#161115', '#2e1c18', '#573123', '#ad7045'],
  ['#211211', '#49221a', '#7c482d', '#d7945a'],
]
const rubber = ['#0e1012', '#171820', '#372d26', '#896d4e']

// Two-bone IK in the sagittal plane. While the ankle is in stance its
// world-space velocity is zero. The knee bends toward the direction of travel.
export function knee(hip: Vec, ankle: Vec): Vec {
  const dy = ankle[1] - hip[1],
    dz = ankle[2] - hip[2]
  const span = Math.max(0.001, Math.hypot(dy, dz))
  const half = span / 2
  const turn = Math.sqrt(Math.max(0.0001, 0.454 * 0.454 - half * half))
  return [
    (hip[0] + ankle[0]) * 0.5,
    hip[1] + dy * 0.5 + (turn * dz) / span,
    hip[2] + dz * 0.5 - (turn * dy) / span,
  ]
}

export function person(g: Stage, cam: Camera, actor: Person) {
  const { c, time } = g
  const { position, yaw, woman, kit, keeper, kick = 0, umbrella, basket, sporty } = actor
  const size = actor.height ?? 1,
    scale = cam.scale(position[2]) * size
  const actorPoint = cam.project(position)
  if (
    scale < 3 ||
    actorPoint[0] < -scale ||
    actorPoint[0] > 1536 + scale ||
    actorPoint[1] > 1024 + 2.55 * scale
  )
    return
  const visualYaw = yaw - Math.atan2(position[0], position[2])
  const across = Math.sin(visualYaw),
    back = Math.cos(visualYaw)
  const model = cam.body(position, yaw, size)
  const world = (a: Vec) => model(...a)
  const nearSide = across > 0 ? 1 : -1
  const seed = (actor.number ?? kit) * 0.842
  const speed = actor.speed
  const running = sporty ? smooth(0.57, 2.18, speed) : smooth(1.55, 3.87, speed)
  const moving = smooth(0.02, 0.78, speed)
  const duty = lerp(0.625, 0.32, running)
  const stride = lerp(1.36, 2.32, running)
  const gait = fract(actor.phase ?? actor.distance / stride + seed)
  const breath = Math.sin(time * 3.32 + seed)
  const load = Math.cos(2 * tau * (gait - duty / 2))
  const lift = moving * lerp(0.028, -0.063, running) * load
  const hipY = 0.898 + lift - 0.038 * running - 0.097 * (keeper ?? 0) + 0.004 * breath - (sporty ? 0.037 : 0)
  const spine = 0.018 + running * 0.182 + (actor.lean ?? 0) + 0.14 * (keeper ?? 0) + (sporty ? 0.056 : 0)
  const sway = 0.026 * Math.sin(gait * tau) * moving + 0.012 * breath
  const hips: Vec = [sway, hipY, 0]
  const chest: Vec = [sway * 0.44, hipY + 0.43 - 0.066 * running, spine]
  const neck: Vec = [chest[0], chest[1] + 0.132, spine + 0.014]
  const head: Vec = [neck[0], neck[1] + 0.116, neck[2] + 0.039 + 0.053 * running]
  const cloth = fabric[kit % fabric.length]
  const shorts = fabric[actor.shorts ?? 4]
  const skin = skinTones[Math.abs((actor.number ?? kit) + 3) % skinTones.length]
  const offset = (p: Vec, x: number, y: number, z: number): Vec => [p[0] + x, p[1] + y, p[2] + z]
  const pose = (side: number) => {
    const u = fract(gait + (side < 0 ? 0.5 : 0)),
      step = (u - duty) / (1 - duty)
    const swing = u < duty ? 0 : Math.sin(step * Math.PI)
    const travel = u < duty ? duty / 2 - u : -duty / 2 + duty * smooth(0.08, 0.95, step)
    const liftFoot = moving * swing * (0.143 + 0.34 * running)
    const strideZ = travel * stride * moving - 0.181 * running * swing
    const shot = side > 0 ? kick : 0
    const heel: Vec = [
      side * (0.105 + (keeper ?? 0) * 0.25),
      0.084 + liftFoot * (1 - Math.abs(shot)) + 0.265 * Math.abs(shot),
      lerp(strideZ, 0.71 * shot, Math.abs(shot)),
    ]
    if (actor.contact && side === 1) {
      const { target, weight } = actor.contact
      const dx = (target[0] - position[0]) / size,
        dz = (target[2] - position[2]) / size
      const forward = dx * Math.sin(yaw) + dz * Math.cos(yaw)
      heel[0] = lerp(heel[0], clamp(dx * Math.cos(yaw) - dz * Math.sin(yaw), -0.26, 0.49), weight)
      heel[1] = lerp(heel[1], 0.096, weight)
      heel[2] = lerp(heel[2], clamp(forward - 0.255, -0.33, 0.56), weight)
    }
    const toe = offset(heel, side * 0.018, -0.042 - 0.075 * swing, 0.148)
    const hip = offset(hips, 0.097 * side, 0, 0)
    const joint = knee(hip, heel)
    const armMotion = clamp(-strideZ * 1.16, -0.48, 0.48)
    const shoulder = offset(chest, side * 0.178, 0.055, -0.082 * armMotion)
    let elbow = offset(shoulder, side * (0.06 + 0.065 * running), -0.282 + 0.055 * running, armMotion * 0.46)
    let hand = offset(
      elbow,
      side * 0.008,
      -0.253 + 0.173 * running,
      0.122 + 0.114 * running + armMotion * 0.384,
    )
    if (keeper) {
      elbow = offset(shoulder, side * (0.11 + keeper * 0.151), -0.301 + keeper * 0.251, 0.062)
      hand = offset(
        elbow,
        side * (0.124 + keeper * 0.046),
        -0.272 + keeper * 0.391,
        0.116 + 0.056 * Math.sin(time * 4),
      )
    }
    if ((umbrella || basket) && side === nearSide) {
      elbow = offset(shoulder, side * 0.227, basket ? 0.064 : -0.16, 0.122)
      hand = offset(shoulder, side * 0.093, basket ? 0.371 : -0.105, basket ? 0.02 : 0.332)
    }
    return { side, hip, joint, heel, toe, shoulder, elbow, hand }
  }
  const limbs = [pose(-nearSide), pose(nearSide)]
  const project = (v: Vec): Point => cam.project(world(v))
  const sh = (p: Vec) => g.shadow(cam, world(p))
  const shoeColor = actor.beach ? skin : rubber
  const capsule = (a: Vec, b: Vec, ra: number, rb: number, palette: string[], shade = 1) => {
    const A = project(a),
      B = project(b)
    const vx = B[0] - A[0],
      vy = B[1] - A[1]
    const inv = scale / Math.max(0.001, Math.hypot(vx, vy))
    const nx = vy * inv,
      ny = -vx * inv
    const A0: Point = [A[0] - nx * ra, A[1] - ny * ra],
      A1: Point = [A[0] + nx * ra, A[1] + ny * ra]
    const B0: Point = [B[0] - nx * rb, B[1] - ny * rb],
      B1: Point = [B[0] + nx * rb, B[1] + ny * rb]
    const grad = scale > 16 ? g.gradient(A0, A1, ...palette) : palette[2]
    const midx = (A[0] + B[0]) * 0.5,
      midy = (A[1] + B[1]) * 0.5
    c.beginPath()
    c.moveTo(...A0)
    c.quadraticCurveTo(midx - nx * (ra + rb) * 0.63, midy - ny * (ra + rb) * 0.63, ...B0)
    c.quadraticCurveTo(B[0] + ny * rb * 1.03, B[1] - nx * rb * 1.03, ...B1)
    c.quadraticCurveTo(midx + nx * (ra + rb) * 0.56, midy + ny * (ra + rb) * 0.56, ...A1)
    c.quadraticCurveTo(A[0] - ny * ra, A[1] + nx * ra, ...A0)
    c.fillStyle = grad
    c.fill()
    if (shade < 1) {
      c.fillStyle = '#130d2373'
      c.fill()
    }
  }
  // Contact occlusion at the feet, independent of the longer cast shadow.
  const ground: Vec = [position[0], 0, position[2]]
  const foot = cam.project(ground)
  g.glow(foot, 0.43 * scale, '#291613', 0.44 / (1 + position[1] * 4), 0.29)
  if (!actor.beach || actorPoint[1] < 822) {
    c.save()
    c.globalAlpha *= g.opacity * 0.9
    const shade = '#271510'
    c.beginPath()
    for (const limb of limbs) {
      c.moveTo(...sh(limb.toe))
      for (const q of [limb.heel, limb.joint, limb.hip, limb.shoulder, limb.elbow, limb.hand])
        c.lineTo(...sh(q))
    }
    c.strokeStyle = shade
    c.lineWidth = scale * 0.112
    c.stroke()
    g.path([sh(hips), sh(chest), sh(neck)], shade, scale * 0.191)
    g.path([sh(neck), sh(head)], shade, scale * 0.102)
    g.disk(sh(head), scale * 0.109, scale * 0.083, shade)
    c.restore()
  }
  const drawLeg = ({ hip, joint, heel, toe }: ReturnType<typeof pose>, facing: boolean) => {
    const shade = facing ? 1 : 0.8
    capsule(heel, toe, 0.063, 0.041, shoeColor, shade)
    capsule(joint, heel, 0.071, 0.039, skin, shade)
    g.disk(project(joint), 0.059 * scale, 0.064 * scale, skin[1])
    if (sporty && !woman)
      capsule(mix3(joint, heel, 0.7), heel, 0.049, 0.043, kit === 3 ? fabric[3] : shorts, shade)
    capsule(hip, joint, 0.103, 0.065, skin, shade)
    const hem = actor.sporty || actor.beach ? 0.68 : 1
    if (!woman || sporty) {
      capsule(hip, mix3(hip, joint, hem), 0.116, 0.102, shorts, shade)
      if (hem === 1) capsule(joint, heel, 0.095, 0.062, shorts, shade)
    }
    if (sporty) {
      const sole = mix2(project(heel), project(toe), 0.55)
      g.disk([sole[0], sole[1] + scale * 0.028], 0.08 * scale, 0.011 * scale, '#e6ddc3b0')
    }
  }
  const drawArm = ({ shoulder, elbow, hand }: ReturnType<typeof pose>, front: boolean) => {
    capsule(shoulder, elbow, 0.062, 0.044, skin, front ? 1 : 0.8)
    capsule(elbow, hand, 0.052, 0.034, skin, front ? 1 : 0.8)
    capsule(shoulder, mix3(shoulder, elbow, 0.59), 0.08, 0.069, cloth, front ? 1 : 0.8)
    g.disk(project(hand), 0.045 * scale, 0.057 * scale, keeper ? '#f9e9cc' : skin[1])
  }
  drawArm(limbs[0], false)
  drawLeg(limbs[0], false)
  drawLeg(limbs[1], true)
  const hip = project(hips),
    shoulder = project(chest)
  const width = scale * (0.133 + 0.081 * Math.abs(back))
  const hem = scale * (0.113 + 0.069 * Math.abs(back))
  const bodice = g.gradient([shoulder[0] - width, shoulder[1]], [shoulder[0] + width, shoulder[1]], ...cloth)
  if (woman && !sporty) {
    const end: Vec = [sway, 0.256, 0.01],
      ll = project(end)
    const hemWidth = scale * (0.211 + moving * 0.055)
    g.poly(
      [
        [hip[0] - hem, hip[1] - scale * 0.071],
        [hip[0] + hem, hip[1] - scale * 0.072],
        [ll[0] + hemWidth, ll[1]],
        [ll[0], ll[1] + scale * 0.025],
        [ll[0] - hemWidth, ll[1]],
      ],
      bodice,
    )
    for (let i = 0; i < 15; i++) {
      const onSkirt = mix2(hip, ll, (Math.floor(i / 3) + 0.5) / 5)
      const x = onSkirt[0] + scale * (((i % 3) - 1) * 0.105 + Math.sin(i * 2) * 0.022)
      g.disk([x, onSkirt[1]], scale * 0.028, scale * 0.035, i % 2 ? '#f2bd4cbd' : '#fff0bb82')
    }
  }
  capsule(chest, offset(neck, 0, 0.072, 0.029), 0.086, 0.075, skin)
  const left: Point = [shoulder[0] - width, shoulder[1] - 0.039 * scale]
  const right: Point = [shoulder[0] + width, shoulder[1] - 0.039 * scale]
  const a: Point = [hip[0] + hem, hip[1] + scale * 0.025]
  const b: Point = [hip[0] - hem, hip[1] + scale * 0.025]
  c.beginPath()
  c.moveTo(...left)
  c.quadraticCurveTo(shoulder[0], shoulder[1] - 0.164 * scale, ...right)
  c.quadraticCurveTo(lerp(a[0], right[0], 0.56), lerp(a[1], right[1], 0.54), ...a)
  c.quadraticCurveTo(hip[0], hip[1] + scale * 0.061, ...b)
  c.quadraticCurveTo(lerp(b[0], left[0], 0.56) + scale * 0.024, lerp(b[1], left[1], 0.45), ...left)
  c.fillStyle = bodice
  c.fill()
  if (scale > 26) {
    g.poly([mix2(a, right, 0.13), mix2(a, b, 0.94), mix2(a, right, 0.058)], '#0d12153b')
    g.poly([mix2(b, left, 0.49), mix2(a, right, 0.24), mix2(b, left, 0.37)], '#f7c68f23')
    g.path(
      [left, [shoulder[0], shoulder[1] - 0.084 * scale], right],
      sporty && kit !== 3 ? '#fff4d696' : '#42251d55',
      0.016 * scale,
    )
    if (sporty && back > 0.28 && actor.number) {
      c.save()
      c.translate(lerp(shoulder[0], hip[0], 0.37), lerp(shoulder[1], hip[1], 0.37))
      c.rotate(Math.atan2(shoulder[0] - hip[0], hip[1] - shoulder[1]))
      c.scale(0.55 + back * 0.45, 1)
      c.font = '800 ' + 0.192 * scale + 'px Inter,sans-serif'
      c.fillStyle = kit === 1 || kit === 3 ? '#1b2839' : '#fff7d5'
      c.textAlign = 'center'
      c.fillText(String(actor.number), 0, 0.057 * scale)
      c.restore()
    }
  }
  drawArm(limbs[1], true)
  const face = project(head)
  const turn = across + (actor.look ?? 0)
  const r = scale * 0.121
  const shade = g.gradient([face[0] - r, face[1]], [face[0] + r, face[1]], ...skin)
  g.disk(face, r * 0.84, r * 1.087, shade, -0.133 * turn)
  if (Math.abs(turn) > 0.18)
    g.disk([face[0] + turn * 0.78 * r, face[1] + 0.12 * r], r * 0.219, r * 0.158, skin[2])
  g.disk(
    [face[0] - 0.12 * r * turn, face[1] - 0.48 * r],
    r * (woman ? 0.987 : 0.88),
    r * (woman ? 0.908 : 0.764),
    '#191616',
  )
  if (back > 0.3) g.disk([face[0] - 0.181 * r * turn, face[1] - 0.045 * r], r * 0.778, r * 0.659, '#1c1918')
  if (woman) g.disk([face[0] - 0.75 * r * turn, face[1] - 0.884 * r], r * 0.55, r * 0.67, '#2a1e19')
  if (umbrella) {
    const grip = project(limbs[1].hand)
    const top: Point = [grip[0], face[1] - 0.398 * scale],
      R = scale * 0.56
    g.path([grip, top], '#3b3833', 0.018 * scale)
    for (let j = 0; j < 6; j++) {
      const k = -1 + (2 * j) / 6
      const target: Point = [top[0] + R * k, top[1] + R * (0.46 + 0.067 * (1 - k * k))]
      const end: Point = [target[0] + R / 3, target[1]]
      c.beginPath()
      c.moveTo(...top)
      c.quadraticCurveTo(target[0], top[1] + 0.1 * R, ...target)
      c.quadraticCurveTo(target[0] + R / 6, target[1] - 0.05 * R, ...end)
      c.quadraticCurveTo(end[0], top[1] + 0.119 * R, ...top)
      c.fillStyle = cloth[1 + (j % 3)]
      c.fill()
    }
  } else if (basket) {
    const basin: Point = [face[0], face[1] - 0.204 * scale]
    g.disk(basin, 0.258 * scale, 0.077 * scale, '#604626')
    for (let h = 0; h < 7; h++)
      g.disk(
        [
          basin[0] + Math.sin(h * 3.73) * scale * 0.18,
          basin[1] - Math.cos(h) * 0.044 * scale - 0.034 * scale,
        ],
        0.062 * scale,
        0.074 * scale,
        h % 2 ? '#da9321' : '#b4a22d',
      )
    g.poly(
      [
        [basin[0] - 0.28 * scale, basin[1]],
        [basin[0] + 0.28 * scale, basin[1]],
        [basin[0] + 0.16 * scale, basin[1] + scale * 0.094],
        [basin[0] - 0.14 * scale, basin[1] + scale * 0.094],
      ],
      g.gradient(
        [basin[0] - 0.246 * scale, basin[1]],
        [basin[0] + 0.246 * scale, basin[1]],
        '#463a2c',
        '#ba8a55',
        '#f1c17b',
      ),
    )
  }
}
