import { cities, condition, displayClock, localHour } from './weather'
import type { Session } from './session'
import { closeOnBackdrop } from './places'

const report = document.querySelector<HTMLDialogElement>('#report')!
const refresh = report.querySelector<HTMLButtonElement>('#refresh')!
const readings = report.querySelector<HTMLElement>('#measurements')!

export function wireReport(session: Session) {
  closeOnBackdrop(report)
  report.querySelector<HTMLButtonElement>('#close-report')!.onclick = () => report.close()
  refresh.onclick = () => {
    void session.now(true)
  }
  report.querySelector<HTMLButtonElement>('#simulate')!.onclick = () => {
    session.play()
    report.close()
  }
  return report
}
export function updateReport(session: Session, f: boolean, hour24: boolean) {
  const w = session.live,
    obs = w?.observation
  if (!w || !obs) {
    if (report.open) report.close()
    return
  }
  const locale = cities[session.city]
  const city = session.city === 0 ? session.place.name + ', Lagos' : locale.name
  const date = new Date(obs.at)
  const stamp = displayClock(localHour(session.city, date), hour24)
  const when = new Intl.DateTimeFormat('en-GB', {
    timeZone: locale.zone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
  const temp = (n: number) => (f ? n * 1.8 + 32 : n).toFixed(1) + (f ? '°F' : '°C')
  const from = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((w.windDirection ?? 0) / 45) % 8]
  document.querySelector('#source')!.textContent = 'Open-Meteo · ' + stamp
  report.querySelector('#report-location')!.textContent = city
  report.querySelector('#report-title')!.textContent = temp(w.temperature!) + ' · ' + condition(w)
  report.querySelector('#report-date')!.textContent =
    'Weather estimate for ' + stamp + ' local time · ' + when
  refresh.disabled = session.pending
  refresh.textContent = session.pending ? 'Checking…' : 'Refresh'
  const details = [
    ['Feels like', temp(obs.apparent)],
    ['Humidity', Math.round(obs.humidity) + '%'],
    ['Wind', Math.round(w.wind) + ' km/h' + (w.wind > 0 ? ' ' + from : '')],
    ['Cloud cover', Math.round(w.cloud * 100) + '%'],
    ['Precipitation · ' + Math.round(obs.interval / 60000) + ' min', obs.precipitation.toFixed(2) + ' mm'],
    ['Local time', displayClock(w.hour, hour24)],
    ['Sunrise', displayClock(w.rise, hour24)],
    ['Sunset', displayClock(w.set, hour24)],
  ]
  readings.replaceChildren(
    ...details.map(([label, value]) => {
      const group = document.createElement('div'),
        dt = document.createElement('dt'),
        dd = document.createElement('dd')
      dt.textContent = label
      dd.textContent = value
      group.append(dt, dd)
      return group
    }),
  )
}
