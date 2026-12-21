import { cities } from '../src/weather.ts'

// A full Open-Meteo shaped fixture with an epoch aligned to the clock under test.
export function sample(code = 1, zone = 'Africa/Lagos', now = new Date()) {
  const stamp = Math.floor(now.getTime() / 900000) * 900
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    hourCycle: 'h23',
    hour: 'numeric',
    minute: 'numeric',
  })
  const [h, m] = fmt
    .format(new Date(stamp * 1000))
    .split(':')
    .map(Number)
  const midnight = stamp - h * 3600 - m * 60
  const city = cities.find((c) => c.zone === zone)
  return {
    timezone: zone,
    latitude: city.lat,
    longitude: city.lon,
    daily_units: { sunrise: 'unixtime', sunset: 'unixtime' },
    current_units: {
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
    },
    current: {
      time: stamp,
      interval: 900,
      weather_code: code,
      temperature_2m: 18.65,
      cloud_cover: 32,
      wind_speed_10m: 11,
      wind_direction_10m: 207,
      apparent_temperature: 20.3,
      relative_humidity_2m: 87,
      precipitation: 0,
      is_day: h >= 6 && h < 18 ? 1 : 0,
    },
    daily: { sunrise: [midnight + 19800], sunset: [midnight + 66960] },
  }
}
