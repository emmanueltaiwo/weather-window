import {
  cities,
  clamp,
  currentWeather,
  isFresh,
  lerp,
  localHour,
  locationAt,
  scene,
  temperature,
  type Weather,
  wrap,
} from './weather.ts'

type ForecastEntry = { sample: Weather; check: number }
export class Session {
  scenes: Weather[] = cities.map((_, i) => scene(i))
  city = 0
  area = 0
  private auto = false
  private manual = new Set<number>()
  get place() {
    return locationAt(this.city, this.area)
  }
  wantsLive = false
  live?: Weather
  private waiting?: Weather
  pending = false
  unavailable = false
  private cache = new Map<string, ForecastEntry>()
  private request?: AbortController
  private nextCheck = 0
  private nextTick = 0
  private tween?: { from: Weather; to: Weather; start: number; duration: number }
  transient: (message: string) => void = () => {}
  get current() {
    return this.live ?? this.waiting ?? this.scenes[this.city]
  }
  get mode() {
    return this.live ? 'live' : this.pending ? 'loading' : this.unavailable ? 'offline' : 'play'
  }
  start() {
    this.auto = true
    return this.now()
  }
  private cancel() {
    this.tween = undefined
    this.request?.abort()
    this.request = undefined
    this.waiting = undefined
    this.pending = false
    this.live = undefined
    this.wantsLive = false
    this.unavailable = false
  }
  stop() {
    this.manual.add(this.city)
    this.cancel()
  }
  reset() {
    this.cancel()
    this.manual.clear()
    this.scenes = cities.map((_, i) => scene(i))
  }
  choose(i: number, area = this.area) {
    const follow = this.auto ? !this.manual.has(i) : this.wantsLive
    this.cancel()
    this.city = i
    this.area = area
    if (follow) void this.now()
  }
  async now(force = false) {
    if (this.pending) return
    this.wantsLive = true
    this.manual.delete(this.city)
    this.tween = undefined
    const city = this.city,
      key = this.place.id,
      cached = this.cache.get(key)
    const start = Date.now()
    if (cached?.sample.observation && isFresh(cached.sample.observation.at, start)) {
      this.live = { ...cached.sample, hour: localHour(city) }
      this.nextCheck = cached.check
      this.unavailable = false
      if (!force && start < cached.check) return
    } else this.live = undefined
    // Keep the local sun and clock aligned during a first network request.
    // A preset thunderstorm or an old city must never flash under a new name.
    if (!this.live) this.waiting = { ...scene(city), hour: localHour(city), rain: 0, cloud: 0.15 }
    this.pending = true
    const req = (this.request = new AbortController())
    const timeout = globalThis.setTimeout(() => req.abort(), 7800)
    try {
      const sample = await currentWeather(city, req.signal, this.area)
      if (this.request !== req || !this.wantsLive || this.place.id !== key) return
      const reading = sample.observation!
      const check = Math.max(Date.now() + 60000, reading.at + reading.interval + 15000)
      this.cache.set(key, { sample, check })
      this.live = { ...sample }
      this.nextCheck = check
      this.unavailable = false
    } catch {
      if (this.request === req) {
        this.nextCheck = Date.now() + 60000
        if (this.live?.observation && isFresh(this.live.observation.at)) {
          this.transient('Refresh unavailable · Showing the last reading')
        } else {
          const repeat = this.unavailable
          this.live = undefined
          this.unavailable = true
          if (!repeat) this.transient('Weather unavailable · Simulated scene')
        }
      }
    } finally {
      globalThis.clearTimeout(timeout)
      if (this.request === req) {
        this.pending = false
        this.request = undefined
        this.waiting = undefined
      }
    }
  }
  // A drag changes the user's own scene. A live response is never mutated.
  play() {
    const w = this.scenes[this.city]
    if (this.waiting) Object.assign(w, this.waiting, { windDirection: undefined, offset: 0 })
    if (this.live) {
      const { rain, hour, rise, set, cloud, wind, windDirection, snow, mist } = this.live
      Object.assign(w, { rain, hour, rise, set, cloud, wind, windDirection, snow, mist, offset: 0 })
      w.offset = temperature(this.city, this.live) - temperature(this.city, w)
    }
    this.stop()
    return w
  }
  to(target: Partial<Weather>, t: number, duration: number) {
    const current = this.play()
    if (target.rain !== undefined) {
      current.snow = current.mist = 0
      if (target.rain === 0) current.cloud = Math.min(0.32, current.cloud)
    }
    if (duration <= 0) {
      Object.assign(current, target)
      return
    }
    this.tween = { from: { ...current }, to: { ...current, ...target }, start: t, duration }
  }
  checkTime() {
    const now = Date.now()
    if (this.live?.observation && !isFresh(this.live.observation.at, now)) {
      this.live = undefined
      this.nextCheck = 0
    }
    if (this.live) this.live.hour = localHour(this.city)
    this.nextTick = now + 1000
    if (this.wantsLive && now >= this.nextCheck && !this.pending) void this.now()
  }
  advance(t: number) {
    if (this.wantsLive && Date.now() >= this.nextTick) this.checkTime()
    if (this.tween) {
      const { from, to, start, duration } = this.tween
      const progress = clamp((t - start) / duration)
      const u = progress * progress * (3 - 2 * progress)
      this.current.hour = wrap(lerp(from.hour, to.hour, u))
      this.current.rain = lerp(from.rain, to.rain, u)
      if (progress === 1) this.tween = undefined
    }
  }
}
