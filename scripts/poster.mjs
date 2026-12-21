import { browser, appUrl } from './browser.mjs'
import { mkdir } from 'node:fs/promises'
import { strict as assert } from 'node:assert'

const b = await browser()
try {
  await mkdir('release', { recursive: true })
  await mkdir('public', { recursive: true })
  for (const [width, height, deviceScaleFactor, path, hash = ''] of [
    [800, 800, 1.8, 'release/WeatherWindow.png'],
    [1200, 630, 1, 'public/cover.png'],
    [800, 800, 1.8, 'release/Lagos.png', '#mushin'],
  ]) {
    const page = await b.newPage({
      viewport: { width, height },
      deviceScaleFactor,
      reducedMotion: 'no-preference',
    })
    await page.goto(appUrl + '?mode=play' + hash)
    await page.waitForSelector('body[data-ready]')
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
    await page.mouse.move(12, 12)
    await page.waitForFunction(() => document.querySelector('#ruler').style.opacity === '0')
    assert.equal(await page.locator('#clock').innerText(), '6:12 PM')
    await page.screenshot({ path })
    await page.close()
  }
} finally {
  await b.close()
}
