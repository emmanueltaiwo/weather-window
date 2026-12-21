// Keep the hosted build cacheable while making a fully local, single-file edition.
import { readFile, readdir, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const modules = ['@fontsource-variable/inter']
const licenses = (
  await Promise.all(
    modules.map(async (name) => name + '\n' + (await readFile('node_modules/' + name + '/LICENSE', 'utf8'))),
  )
).join('\n\n')
await writeFile('dist/THIRD-PARTY.txt', licenses)
const license = await readFile('LICENSE', 'utf8')
const [html, style, script] = await Promise.all(
  ['index.html', 'style.css', 'app.js'].map((name) => readFile('dist/' + name, 'utf8')),
)
if (!html.includes('./app.js') || !html.includes('./style.css')) throw Error('Unexpected Vite entry point')

const assets = new Map()
for (const name of await readdir('dist')) {
  const mime = name.endsWith('.woff2') ? 'font/woff2' : name.endsWith('.webp') ? 'image/webp' : null
  if (mime)
    assets.set(name, 'data:' + mime + ';base64,' + (await readFile('dist/' + name)).toString('base64'))
}
const inline = (name) => {
  if (!assets.has(name)) throw Error('Missing asset ' + name)
  return assets.get(name)
}
const css = style.replace(/url\(\.\/([\w.-]+)\)/g, (_, name) => 'url(' + inline(name) + ')')
const js = script.replace(/new URL\("([\w.-]+\.webp)",import\.meta\.url\)\.href/g, (_, name) =>
  JSON.stringify(inline(name)),
)
if (/new URL\("[^"]+\.webp"|\.woff2\)/.test(js + css))
  throw Error('Unresolved external resource in standalone build')
const icon = (await readFile('dist/mark.svg')).toString('base64')
const bundled = html
  .replace('href="./mark.svg"', 'href="data:image/svg+xml;base64,' + icon + '"')
  .replace(/<link[^>]+href="\.\/style.css"[^>]*>/, () => '<style>' + css + '</style>')
  .replace(
    /<script[^>]+src="\.\/app.js"[^>]*><\/script>/,
    () => '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') + '</script>',
  )
  .replace(
    '</body>',
    () =>
      '<script type="text/plain" id="third-party-licenses">' +
      (license + '\n' + licenses).replace(/<\/script/gi, '<\\/script') +
      '</script></body>',
  )
if (/\b(?:src|href)="\.\//.test(bundled)) throw Error('A local resource is missing from the standalone build')
await writeFile('dist/WeatherWindow.html', bundled)

// The hosted app starts with small, transparent backgrounds. Create these
// after inlining so the portable file contains only the full-size artwork.
for (const name of assets.keys()) {
  if (!name.endsWith('.webp') || name === 'enamel.webp') continue
  if (name.endsWith('-thumb.webp')) {
    const thumb = await sharp('dist/' + name)
      .resize(312, 208)
      .webp({ quality: 76 })
      .toBuffer()
    await writeFile('dist/' + name, thumb)
    continue
  }
  const frame = name === 'room.webp'
  // The full-height palm in the beach view uses a narrower crop on phones.
  // Give it enough vertical detail to avoid fetching two full-size files.
  const width = frame ? 768 : name.startsWith('tarkwa') ? 708 : 606
  await sharp('dist/' + name)
    .resize(width, (width * 2) / 3)
    .webp({ quality: frame ? 81 : 69, alphaQuality: 83, effort: 4 })
    .toFile('dist/' + name.replace('.webp', '.small.webp'))
}
const site = process.env.SITE_URL ? new URL(process.env.SITE_URL) : undefined
const cover = site ? new URL('cover.png', site).href : './cover.png'
const alt = 'Sunset from a wooden window overlooking the Lekki–Ikoyi Link Bridge in Lagos.'
const tags = [
  ['og:image', cover],
  ['og:image:width', '1200'],
  ['og:image:height', '630'],
  ['og:image:type', 'image/png'],
  ['og:image:alt', alt],
  ...(site ? [['og:url', site.href]] : []),
]
  .map(([k, v]) => '<meta property="' + k + '" content="' + v + '" />')
  .join('\n')
await writeFile(
  'dist/index.html',
  html.replace('</head>', () =>
    [
      tags,
      '<meta name="twitter:image" content="' + cover + '" />',
      '<meta name="twitter:image:alt" content="' + alt + '" />',
      ...(site ? ['<link rel="canonical" href="' + site.href + '" />'] : []),
      '</head>',
    ].join('\n'),
  ),
)
console.log(
  'Built dist/WeatherWindow.html (' + (Buffer.byteLength(bundled) / 1e6).toFixed(2) + ' MB, offline)',
)
