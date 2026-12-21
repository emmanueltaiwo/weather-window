// Each view has its own fixed forecast point. The numeric shoreline masks are
// shared with waterLight() in view.glsl. Streets and the pitch have no water.
export const lagosViews = [
  { id: 'lagos', name: 'Ikoyi', detail: 'Link Bridge', lat: 6.4502, lon: 3.4558, water: 1 },
  { id: 'mushin', name: 'Mushin', detail: 'Market street', lat: 6.52799, lon: 3.35411, water: 0 },
  { id: 'ajegunle', name: 'Ajegunle', detail: 'Street football', lat: 6.4568, lon: 3.3415, water: 0 },
  { id: 'makoko', name: 'Makoko', detail: 'Lagoon', lat: 6.49556, lon: 3.39417, water: 3 },
  { id: 'oshodi', name: 'Oshodi', detail: 'Motor park', lat: 6.55659, lon: 3.35271, water: 0 },
  { id: 'tarkwa', name: 'Tarkwa Bay', detail: 'Beach', lat: 6.3999, lon: 3.3956, water: 4 },
] as const
export const cities = [
  {
    name: 'Lagos',
    id: 'lagos',
    lat: lagosViews[0].lat,
    lon: lagosViews[0].lon,
    zone: 'Africa/Lagos',
    rise: 6.62,
    set: 18.79,
    hour: 16.7,
    low: 24,
    high: 30,
    cloud: 0.254,
    rain: 0,
    seed: 2.52,
  },
  {
    name: 'Tokyo',
    id: 'tokyo',
    lat: 35.66,
    lon: 139.74,
    zone: 'Asia/Tokyo',
    rise: 5.51,
    set: 18.1,
    hour: 19.35,
    low: 16,
    high: 25,
    cloud: 0.082,
    rain: 0,
    seed: 7.34,
  },
  {
    name: 'London',
    id: 'london',
    lat: 51.5,
    lon: -0.12,
    zone: 'Europe/London',
    rise: 6.1,
    set: 19.42,
    hour: 9.2,
    low: 10,
    high: 19,
    cloud: 0.6,
    rain: 0.36,
    seed: 4.63,
  },
  {
    name: 'New York',
    id: 'newyork',
    lat: 40.75,
    lon: -73.98,
    zone: 'America/New_York',
    rise: 6.45,
    set: 18.92,
    hour: 18.4,
    low: 15,
    high: 24,
    cloud: 0.37,
    rain: 0,
    seed: 11.35,
  },
] as const

export function locationAt(city: number, area = 0) {
  return city === 0 ? lagosViews[area] : cities[city]
}
export function viewSlug(city: number, area = 0) {
  return locationAt(city, area).name.toLowerCase().replaceAll(' ', '-')
}
export function viewFromHash(hash: string) {
  const target = hash.slice(1).toLowerCase()
  const city = cities.findIndex((c) => c.name.toLowerCase().replaceAll(' ', '-') === target)
  if (city >= 0) return { city, area: 0 }
  const area = lagosViews.findIndex((_, i) => viewSlug(0, i) === target)
  return area < 0 ? undefined : { city: 0, area }
}

export type Weather = {
  hour: number
  rise: number
  set: number
  rain: number
  cloud: number
  wind: number
  snow: number
  mist: number
  temperature?: number
  label?: string
  windDirection?: number
  offset?: number
  observation?: {
    at: number
    interval: number
    apparent: number
    humidity: number
    precipitation: number
    code: number
    isDay: boolean
    location: string
  }
}
export const clamp = (n: number, low = 0, high = 1) => Math.max(low, Math.min(n, high))
export const wrap = (h: number) => ((h % 24) + 24) % 24
export const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount
export const smooth = (a: number, b: number, t: number) => {
  const k = clamp((t - a) / (b - a))
  return k * k * (3 - 2 * k)
}
export function random(seed: number) {
  let a = seed | 0
  return () => {
    a = (Math.imul(1664525, a) + 1013904223) | 0
    return (a >>> 0) / 4294967296
  }
}

export function scene(index: number): Weather {
  const { hour, rise, set, rain, cloud } = cities[index]
  return { hour, rise, set, rain, cloud, wind: 12, snow: 0, mist: 0 }
}

export function phase(w: Weather) {
  const { hour, rise, set } = w
  // A continuous solar clock, even on a short winter day.
  const angle =
    hour >= rise && hour < set ? (hour - rise) / (set - rise) : 1 + wrap(hour - set) / (24 - set + rise)
  const altitude = Math.sin(angle * Math.PI)
  const day = smooth(-0.175, 0.19, altitude)
  const sunset = (1 - smooth(0.012, 0.43, Math.abs(altitude))) * smooth(-0.39, -0.03, altitude)
  const dusk = 1 - smooth(0.05, 0.36, Math.abs(altitude + 0.075))
  const night = 1 - smooth(-0.28, 0.035, altitude)
  const storm = clamp(Math.max(w.rain * 1.09, w.snow * 0.73, (w.cloud - 0.59) * 1.62))
  return { angle, altitude, day, sunset, dusk, night, storm }
}

export function temperature(index: number, w: Weather, fahrenheit = false) {
  const { high, low } = cities[index]
  const celsius =
    w.temperature ??
    lerp(low, high, 0.5 + 0.5 * Math.cos(((w.hour - 15) * Math.PI) / 12)) - w.rain * 3.3 + (w.offset ?? 0)
  return Math.round(fahrenheit ? celsius * 1.8 + 32 : celsius)
}
export function condition(w: Weather, daylight = phase(w).day > 0.45) {
  if (w.label) return w.label
  if (w.snow > 0) return 'Snow'
  if (w.rain >= 0.79) return 'Thunderstorm'
  if (w.rain >= 0.56) return 'Heavy rain'
  if (w.rain >= 0.26) return 'Rain'
  if (w.rain >= 0.035) return 'Drizzle'
  if (w.mist > 0.1) return 'Fog'
  if (w.cloud >= 0.83) return 'Overcast'
  if (w.cloud >= 0.5) return 'Cloudy'
  if (w.cloud >= 0.25) return 'Partly cloudy'
  return daylight ? 'Sunny' : 'Clear'
}
export function displayClock(hour: number, clock24 = false) {
  const t = Math.round(wrap(hour) * 60) % 1440,
    h = Math.floor(t / 60)
  const padded = (v: number) => String(v).padStart(2, '0')
  return (clock24 ? padded(h) : h % 12 || 12) + ':' + padded(t % 60) + (clock24 ? '' : h < 12 ? ' AM' : ' PM')
}
export function localHour(index: number, date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: cities[index].zone,
  })
  return parseTime(fmt.format(date))
}

function parseTime(iso: string) {
  const m = /(?:^|T)(\d\d):(\d\d)$/.exec(iso)
  if (!m || +m[1] >= 24 || +m[2] >= 60) throw Error('Invalid local time')
  return +m[1] + +m[2] / 60
}

// Numeric WMO codes describe the kind of precipitation. Millimetres help
// vary its intensity, and only thunder codes can trigger electrical storms.
const conditions = new Map<number, [string, number, number]>([
  [0, ['Clear', 0, 0]],
  [1, ['Mostly clear', 0, 0]],
  [2, ['Partly cloudy', 0, 0]],
  [3, ['Overcast', 0, 0]],
  [45, ['Fog', 0, 0]],
  [48, ['Freezing fog', 0, 0]],
  [51, ['Light drizzle', 0.1, 0]],
  [53, ['Drizzle', 0.16, 0]],
  [55, ['Dense drizzle', 0.23, 0]],
  [56, ['Freezing drizzle', 0.14, 0]],
  [57, ['Freezing drizzle', 0.23, 0]],
  [61, ['Light rain', 0.3, 0]],
  [63, ['Rain', 0.48, 0]],
  [65, ['Heavy rain', 0.71, 0]],
  [66, ['Freezing rain', 0.33, 0]],
  [67, ['Freezing rain', 0.66, 0]],
  [71, ['Light snow', 0, 0.37]],
  [73, ['Snow', 0, 0.64]],
  [75, ['Heavy snow', 0, 1]],
  [77, ['Snow grains', 0, 0.27]],
  [80, ['Light showers', 0.3, 0]],
  [81, ['Showers', 0.47, 0]],
  [82, ['Heavy showers', 0.76, 0]],
  [85, ['Snow showers', 0, 0.55]],
  [86, ['Heavy snow', 0, 0.95]],
  [95, ['Thunderstorm', 0.9, 0]],
  [96, ['Thunder & hail', 0.96, 0]],
  [99, ['Thunder & hail', 1, 0]],
])
export const freshness = 25 * 60 * 1000
export function isFresh(at: number, now = Date.now()) {
  const age = now - at
  return age >= -120000 && age < freshness
}
const expectedUnits = {
  time: 'unixtime',
  interval: 'seconds',
  temperature_2m: '°C',
  apparent_temperature: '°C',
  relative_humidity_2m: '%',
  cloud_cover: '%',
  wind_speed_10m: 'km/h',
  wind_direction_10m: '°',
  precipitation: 'mm',
  weather_code: 'wmo code',
}
export function parseForecast(index: number, data: unknown, date = new Date(), area = 0): Weather {
  const {
    current: c,
    daily: d,
    current_units: units,
    daily_units,
    latitude,
    longitude,
    timezone,
  } = data as {
    current: Record<string, number>
    daily: { sunrise: number[]; sunset: number[] }
    current_units: Record<string, string>
    daily_units: Record<string, string>
    latitude: number
    longitude: number
    timezone: string
  }
  const place = locationAt(index, area)
  // The API returns the centre of a forecast cell. Allow grid rounding, but
  // reject a different city even if the timezone happens to be the same.
  if (
    !c ||
    !d ||
    !units ||
    timezone !== cities[index].zone ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(place.lat - latitude) > 0.35 ||
    Math.abs(place.lon - longitude) > 0.35 ||
    Object.entries(expectedUnits).some(([key, unit]) => units[key] !== unit) ||
    daily_units?.sunrise !== 'unixtime' ||
    daily_units?.sunset !== 'unixtime' ||
    ![
      c.time,
      c.interval,
      c.weather_code,
      c.temperature_2m,
      c.apparent_temperature,
      c.relative_humidity_2m,
      c.cloud_cover,
      c.precipitation,
      c.wind_speed_10m,
      c.wind_direction_10m,
      c.is_day,
      d.sunrise?.[0],
      d.sunset?.[0],
    ].every(Number.isFinite)
  )
    throw Error('Incomplete or mismatched weather data')
  const at = c.time * 1000
  if (!isFresh(at, date.getTime())) throw Error('Weather timestamp outside the current interval')
  if (
    c.interval <= 0 ||
    c.interval > 3600 ||
    c.temperature_2m < -95 ||
    c.temperature_2m > 60 ||
    c.apparent_temperature < -130 ||
    c.apparent_temperature > 100 ||
    c.relative_humidity_2m < 0 ||
    c.relative_humidity_2m > 100 ||
    c.cloud_cover < 0 ||
    c.cloud_cover > 100 ||
    c.precipitation < 0 ||
    c.wind_speed_10m < 0 ||
    c.wind_direction_10m < 0 ||
    c.wind_direction_10m > 360 ||
    (c.is_day !== 0 && c.is_day !== 1)
  )
    throw Error('Invalid weather reading')
  const rise = localHour(index, new Date(d.sunrise[0] * 1000)),
    set = localHour(index, new Date(d.sunset[0] * 1000))
  if (
    rise >= set ||
    d.sunrise[0] >= d.sunset[0] ||
    Math.abs(c.time - d.sunrise[0]) > 86400 ||
    Math.abs(c.time - d.sunset[0]) > 86400
  )
    throw Error('Invalid sunlight times')
  const code = c.weather_code
  const weather = conditions.get(code)
  if (!weather) throw Error('Unsupported weather code')
  const [label, intensity, snow] = weather
  const rain =
    intensity > 0 ? Math.min(code >= 95 ? 1 : 0.77, intensity + 0.025 * Math.min(3, c.precipitation)) : 0
  return {
    hour: localHour(index, date),
    rise,
    set,
    rain,
    snow,
    wind: c.wind_speed_10m,
    windDirection: c.wind_direction_10m,
    cloud: c.cloud_cover / 100,
    temperature: c.temperature_2m,
    mist: code === 45 || code === 48 ? 0.88 : 0,
    label,
    observation: {
      at,
      interval: c.interval * 1000,
      apparent: c.apparent_temperature,
      humidity: c.relative_humidity_2m,
      precipitation: c.precipitation,
      code,
      isDay: c.is_day === 1,
      location: place.id,
    },
  }
}

// Only the selected view's fixed coordinates are sent. No user location is requested.
export function forecastURL(index: number, area = 0) {
  const city = locationAt(index, area)
  const query = new URLSearchParams({
    latitude: String(city.lat),
    longitude: String(city.lon),
    current:
      'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,is_day',
    daily: 'sunrise,sunset',
    timezone: cities[index].zone,
    timeformat: 'unixtime',
    temperature_unit: 'celsius',
    wind_speed_unit: 'kmh',
    precipitation_unit: 'mm',
    forecast_days: '1',
  })
  return 'https://api.open-meteo.com/v1/forecast?' + query.toString()
}
export async function currentWeather(index: number, signal: AbortSignal, area = 0) {
  const request = () =>
    fetch(forecastURL(index, area), {
      signal,
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
  let response = await request()
  // A short transient outage should not replace an entire view with a
  // simulation. Respect rate limits and the session's original timeout.
  if ([502, 503, 504].includes(response.status) && !response.headers?.has('retry-after')) {
    await new Promise<void>((resolve) => globalThis.setTimeout(resolve, 650))
    signal.throwIfAborted()
    response = await request()
  }
  if (!response.ok) throw Error('Weather service unavailable')
  return parseForecast(index, await response.json(), new Date(), area)
}
