import { clamp, random } from './weather'

const layers = {
  wind: 4,
  traffic: 5,
  shower: 4,
  drops: 5,
  birds: 14,
  night: 10,
  glass: 1,
  surf: 13,
  horns: 17,
}
type Ambience = keyof typeof layers
const TAU = Math.PI * 2
function makeBed(context: AudioContext, kind: Ambience, seconds: number) {
  const sr = context.sampleRate,
    n = Math.ceil(seconds * sr)
  const buffer = context.createBuffer(2, n, sr)
  const rng = random(1127 + Object.keys(layers).indexOf(kind) * 671)
  for (let channel = 0; channel < 2; channel++) {
    const out = buffer.getChannelData(channel)
    let low = 0,
      mid = 0,
      high = 0,
      travel = 0
    const slow = rng() * 6
    if (kind === 'wind' || kind === 'traffic' || kind === 'shower' || kind === 'glass')
      for (let i = 0; i < n; i++) {
        const t = i / sr,
          x = rng() * 2 - 1
        low += 0.023 * (x - low)
        mid += 0.156 * (x - mid)
        high += 0.53 * (x - high)
        travel += 0.006 * (low - travel)
        if (kind === 'traffic') out[i] = (low - travel) * (0.64 + 0.14 * Math.cos((TAU * t) / seconds + slow))
        if (kind === 'wind')
          out[i] =
            (low * 0.82 + mid * 0.19) *
            (0.52 + 0.087 * Math.sin((TAU * t) / seconds) + 0.063 * Math.cos((TAU * 3 * t) / seconds + slow))
        if (kind === 'shower')
          out[i] =
            (0.088 * x + mid * 0.58 + low * 0.72 + high * 0.11) *
            (0.912 + 0.08 * Math.sin((TAU * 2 * t) / seconds))
        if (kind === 'glass') out[i] = (high - mid) * (0.77 + 0.21 * Math.sin((TAU * 51 * t) / seconds))
      }
    if (kind === 'surf') {
      // Three rolling crests in the surf, each followed by a slower wash.
      for (let i = 0; i < n; i++) {
        const u = i / n
        const x = rng() * 2 - 1
        low += 0.019 * (x - low)
        mid += 0.14 * (x - mid)
        const phase = TAU * (3 * u + 0.065 * Math.sin(TAU * u)) + channel * 0.17
        const wash = 0.5 - 0.5 * Math.cos(phase)
        const crest = Math.max(0, Math.sin(phase + 0.2)) ** 3
        out[i] = (low * 1.05 + mid * 0.53) * (0.23 + 0.72 * wash) + (x * 0.086 + mid * 0.26) * crest
      }
    }
    if (kind === 'horns') {
      // A pair of distant street horns. Use harmonics with a short return echo.
      for (const [at, freq, duration, pan] of [
        [2.81, 397, 0.16, 0],
        [3.08, 397, 0.22, 0],
        [8.34, 344, 0.32, 1],
        [14.21, 418, 0.2, 1],
      ]) {
        for (let i = 0; i < sr * (duration + 0.23); i++) {
          const t = i / sr
          const u = Math.min(t, duration)
          const env = Math.min(1, t * 58) * Math.exp(-22 * (t - u))
          const p = TAU * freq * t * (1.008 - t * 0.018)
          const s = env * (Math.sin(p) + 0.58 * Math.sin(p * 1.225) + 0.29 * Math.sin(2 * p))
          const start = Math.floor(at * sr) + i
          out[start] += s * (channel === pan ? 0.071 : 0.048)
          out[start + Math.floor(sr * 0.098)] += s * 0.009
        }
      }
    }
    if (kind === 'drops') {
      // Each tiny water impact excites a short rising resonance. Layers of
      // near, sparse taps over much softer spray preserve the sense of scale.
      for (let k = 0; k < seconds * 214; k++) {
        const start = Math.floor(rng() * n)
        const f = 520 + rng() ** 1.61 * 2840,
          amp = 0.048 + 0.69 * rng() ** 8
        const len = 0.009 + Math.pow(rng(), 2) * 0.053
        for (let i = 0; i < len * sr; i++) {
          const t = i / sr,
            u = t / len
          out[(i + start) % n] +=
            amp *
            Math.min(1, u * 68) *
            Math.exp(-u * 7) *
            (0.68 * Math.sin(TAU * f * t * (1 + u * 0.24)) + 0.52 * (rng() * 2 - 1))
        }
      }
    }
    if (kind === 'birds') {
      for (const at of [0.16, 0.41, 0.62, 3.7, 3.97, 8.3, 8.73, 9.22, 12.4]) {
        const duration = 0.112 + rng() * 0.098,
          base = channel ? 1880 : 2240
        const start = Math.round((at + 0.035 * rng()) * sr),
          variation = rng() * 0.33
        let phase = 0
        for (let i = 0; i < sr * duration; i++) {
          const u = i / (sr * duration)
          phase +=
            (TAU * (base * (0.94 + 0.27 * Math.sin(u * 4 + variation) + 0.037 * Math.sin(u * 22)))) / sr
          out[start + i] += 0.21 * Math.sin(u * Math.PI) ** 2 * Math.sin(phase)
        }
      }
    }
    if (kind === 'night') {
      for (let k = 0; k < 16; k++) {
        const at = (k * 0.61 + rng() * 0.16) * sr,
          f = 3380 + rng() * 420
        for (let j = 0; j < 4; j++)
          for (let i = 0; i < sr * 0.041; i++) {
            out[Math.round(at + sr * j * 0.061 + i)] +=
              0.092 * Math.sin((f * TAU * i) / sr) * Math.sin((i / (sr * 0.041)) * Math.PI) ** 2
          }
      }
    }
  }
  return buffer
}

class Mixer {
  private output: GainNode
  private effects: GainNode
  private layers = {} as Record<Ambience, GainNode>
  private noise: AudioBuffer
  private rng = random(831939)
  private previous = ''
  private lastScrub = 0
  private lastWipe = 0
  private lastRipple = 0
  constructor(readonly ctx: AudioContext) {
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -13
    comp.ratio.value = 3.6
    comp.attack.value = 0.004
    comp.release.value = 0.24
    this.output = ctx.createGain()
    this.output.gain.value = 0.77
    this.output.connect(comp)
    comp.connect(ctx.destination)
    this.effects = ctx.createGain()
    this.effects.gain.value = 0.87
    this.effects.connect(this.output)
    this.noise = ctx.createBuffer(2, ctx.sampleRate * 4, ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const c = this.noise.getChannelData(ch)
      for (let i = 0; i < c.length; i++) c[i] = this.rng() * 2 - 1
    }
    for (const k in layers) {
      const key = k as Ambience
      const gain = ctx.createGain(),
        src = ctx.createBufferSource()
      src.buffer = makeBed(ctx, key, layers[key])
      src.loop = true
      gain.gain.value = 0
      src.connect(gain)
      gain.connect(this.output)
      src.start()
      this.layers[key] = gain
    }
  }
  volume(enabled: boolean) {
    this.output.gain.setTargetAtTime(enabled ? 0.77 : 0, this.ctx.currentTime, 0.028)
  }
  mix(day: number, rain: number, city: number, place: string) {
    const key = [Math.round(day * 40), Math.round(rain * 40), place].join('|')
    if (key === this.previous) return
    this.previous = key
    const now = this.ctx.currentTime
    const set = (k: Ambience, g: number) => this.layers[k].gain.setTargetAtTime(g, now, 0.16)
    set('wind', 0.39 + rain * 0.29)
    const urban = place === 'oshodi' || place === 'mushin'
    const beach = place === 'tarkwa',
      lagoon = place === 'makoko'
    set(
      'traffic',
      beach ? 0.035 : lagoon ? 0.12 : urban ? 0.58 : city === 3 ? 0.52 : city === 1 ? 0.45 : 0.35,
    )
    set('surf', beach ? 0.52 : lagoon ? 0.21 : place === 'lagos' ? 0.08 : 0)
    set('horns', urban ? (place === 'oshodi' ? 0.26 : 0.185) * (1 - rain * 0.76) * (0.6 + 0.4 * day) : 0)
    set('drops', Math.pow(rain, 0.72) * 0.18)
    set('shower', rain * 0.228)
    set('birds', day * (1 - rain) ** 3 * (city === 0 ? 0.235 : 0.132))
    set('night', (1 - day) * (0.14 - 0.14 * rain))
  }
  private tap(
    start: number,
    freq: number,
    end: number,
    duration: number,
    amp: number,
    shape: OscillatorType = 'sine',
    pan = 0,
  ) {
    const g = this.ctx.createGain(),
      tone = this.ctx.createOscillator()
    const p = this.ctx.createStereoPanner()
    p.pan.value = clamp(pan, -1, 1)
    tone.type = shape
    tone.frequency.setValueAtTime(freq, start)
    tone.frequency.exponentialRampToValueAtTime(end, start + duration)
    g.gain.setValueAtTime(0.00001, start)
    g.gain.linearRampToValueAtTime(amp, start + Math.min(0.007, duration * 0.079))
    g.gain.exponentialRampToValueAtTime(0.00001, start + duration)
    tone.connect(g).connect(p).connect(this.effects)
    tone.start(start)
    tone.stop(start + duration + 0.05)
  }
  private burst(
    start: number,
    duration: number,
    frequency: number,
    amount: number,
    attack = 0.003,
    kind: BiquadFilterType = 'lowpass',
    q = 0.68,
  ) {
    const node = this.ctx.createBufferSource(),
      filter = this.ctx.createBiquadFilter(),
      g = this.ctx.createGain()
    node.buffer = this.noise
    node.loop = true
    filter.type = kind
    filter.frequency.value = frequency
    filter.Q.value = q
    g.gain.setValueAtTime(0, start)
    g.gain.linearRampToValueAtTime(amount, start + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    node.connect(filter).connect(g).connect(this.effects)
    node.start(start, this.rng() * 2)
    node.stop(start + duration + 0.05)
  }
  click(amount = 1) {
    const t = this.ctx.currentTime
    this.burst(t, 0.067, 2170, 0.27 * amount)
    this.tap(t, 857, 446, 0.065, 0.095 * amount)
    this.tap(t + 0.014, 336, 226, 0.102, 0.195 * amount)
    this.burst(t + 0.038, 0.043, 3500, 0.15 * amount)
  }
  city(key: number) {
    const t = this.ctx.currentTime
    this.click()
    for (const at of [0.025, 0.49]) {
      this.burst(t + at, 0.52, 1400, 0.148, 0.12, 'bandpass', 0.51)
      for (let i = 0; i < 12; i++) {
        const s = t + at + i * 0.028
        const vel = 0.28 + Math.sin(i * 0.28) * 0.73
        const f = 480 + this.rng() * 176
        this.burst(s, 0.082, 2410, 0.174 * vel)
        this.tap(s, f, f * 0.84, 0.061, 0.091 * vel)
      }
    }
    this.tap(t + 0.385, 206, 127, 0.163, 0.34)
    this.burst(t + 0.383, 0.166, 741, 0.52)
    const base = [740, 880, 659, 988][key]
    for (const [m, v] of [
      [1, 0.077],
      [2.002, 0.032],
      [3.07, 0.013],
    ]) {
      this.tap(t + 0.49, base * m, base * m * 0.994, 1.65, v)
    }
  }
  kick(amount: number) {
    const t = this.ctx.currentTime + 0.068
    this.burst(t, 0.091, 1200, 0.18 * amount)
    this.burst(t + 0.021, 0.15, 520, 0.28 * amount)
    this.tap(t, 181, 108, 0.277, 0.147 * amount)
    this.tap(t + 0.084, 156, 97, 0.25, 0.036 * amount)
  }
  thunder() {
    // Light reaches the room first. Multiple echoes travel back from the city.
    const t = this.ctx.currentTime + 0.29
    this.burst(t, 0.698, 1470, 0.535)
    this.burst(t, 0.34, 4600, 0.188)
    this.burst(t + 0.021, 1.2, 297, 1.58, 0.024)
    this.tap(t + 0.038, 128, 33, 0.73, 0.42)
    this.tap(t + 0.043, 85, 28, 1.03, 0.29)
    this.burst(t + 0.042, 1.27, 446, 0.53, 0.036, 'bandpass', 1.33)
    for (let i = 0; i < 18; i++) {
      const start = t + 0.032 + i * 0.093 + this.rng() * 0.061
      this.burst(
        start,
        1.9 + this.rng() * 1.62,
        60 + this.rng() * 101,
        (1.18 + this.rng() * 0.35) * (1 - i / 19),
        0.039 + this.rng() * 0.23,
        'lowpass',
        1.55,
      )
    }
  }
  scrub() {
    const t = this.ctx.currentTime
    if (t - this.lastScrub < 0.053) return
    this.lastScrub = t
    this.burst(t, 0.043, 5200, 0.066)
    this.tap(t, 1310, 758, 0.044, 0.044)
  }
  breathe() {
    const t = this.ctx.currentTime
    this.burst(t, 0.94, 1660, 0.274, 0.215, 'bandpass', 0.74)
    this.burst(t, 0.68, 350, 0.57, 0.095, 'bandpass', 0.85)
    this.tap(t, 1510, 1505, 0.73, 0.071)
    this.tap(t, 3951, 3909, 0.28, 0.037)
  }
  wipe(speed: number) {
    const t = this.ctx.currentTime
    if (t - this.lastWipe < 0.028) return
    this.lastWipe = t
    const amt = this.layers.glass.gain
    amt.cancelScheduledValues(t)
    amt.setTargetAtTime(0.09 * clamp(speed), t, 0.021)
    amt.setTargetAtTime(0, t + 0.061, 0.048)
    if (t - this.lastRipple > 0.18 && speed > 0.38) {
      const base = 550 + this.rng() * 220
      this.tap(t, base, base * 1.16, 0.139, 0.025)
      this.lastRipple = t
    }
  }
}
export class Sound {
  private graph?: Mixer
  enabled = true
  unlock() {
    if (!this.enabled || typeof AudioContext === 'undefined') return
    try {
      this.graph ??= new Mixer(new AudioContext())
      if (this.graph.ctx.state === 'suspended') void this.graph.ctx.resume().catch(() => {})
    } catch {
      this.enabled = false
    }
  }
  toggle() {
    this.enabled = !this.enabled
    this.unlock()
    this.graph?.volume(this.enabled)
    this.play?.click(0.62)
  }
  get play() {
    return this.enabled ? this.graph : undefined
  }
  visibility() {
    if (!this.graph) return
    if (document.hidden) void this.graph.ctx.suspend().catch(() => {})
    else if (this.enabled) void this.graph.ctx.resume().catch(() => {})
  }
}
