# The Weather Window

A window into Lagos, London, New York and Tokyo by [Emmanuel Taiwo](https://x.com/emmanueltaiwo). Start with the weather outside, then drag the glass to see sunset, summon a storm or write in the mist.

[Open The Weather Window](https://weather.emmanueltaiwo.dev/) · [Download the standalone app](https://weather.emmanueltaiwo.dev/WeatherWindow.html) · [Try the simulator](https://weather.emmanueltaiwo.dev/?mode=play)

[![Sunset over the Lekki–Ikoyi Link Bridge](public/cover.png)](https://weather.emmanueltaiwo.dev/)

## Open the window

Open `WeatherWindow.html` in a modern browser if you have the standalone release. The app loads a current weather estimate for Ikoyi, Lagos. The artwork, animation, font and sound are bundled into that one file. Current weather needs a connection. You can also open the built file with `?mode=play` to start in simulation without contacting the weather service.

In Lagos, tap the place name at the top of the glass or tap Lagos again to choose a view. On a wide screen, use the little arrows to cycle between them. A link with a location hash opens directly to that scene.

| View | Link suffix | Look for |
| --- | --- | --- |
| Ikoyi | [`#ikoyi`](https://weather.emmanueltaiwo.dev/#ikoyi) | Vehicles crossing the Link Bridge and boats leaving wakes |
| Mushin | [`#mushin`](https://weather.emmanueltaiwo.dev/#mushin) | Danfos, a keke and traders walking past the stalls |
| Ajegunle | [`#ajegunle`](https://weather.emmanueltaiwo.dev/#ajegunle) | A six-player street match with passes, a save and a counterattack |
| Makoko | [`#makoko`](https://weather.emmanueltaiwo.dev/#makoko) | Paddlers, ripples and broken reflections on the lagoon |
| Oshodi | [`#oshodi`](https://weather.emmanueltaiwo.dev/#oshodi) | Commuters crossing the motor park and buses on the flyover |
| Tarkwa Bay | [`#tarkwa-bay`](https://weather.emmanueltaiwo.dev/#tarkwa-bay) | Walkers, breaking waves and a passing boat |
| Tokyo | [`#tokyo`](https://weather.emmanueltaiwo.dev/#tokyo) | An aircraft, the expressway and tower beacons |
| London | [`#london`](https://weather.emmanueltaiwo.dev/#london) | Double-deckers, ferries and clock hands set to London time |
| New York | [`#new-york`](https://weather.emmanueltaiwo.dev/#new-york) | Taxis, rooftop steam and a helicopter crossing Midtown |

The scenes are original illustrations of imagined viewpoints. They use generated day and night backgrounds with independently drawn moving subjects, sound and weather effects. There are no webcams or prerecorded city videos.

## Controls

| Gesture | Keys | What happens |
| --- | --- | --- |
| Tap **Live** or **Go live** | `N` | Inspect the reading or reconnect to current conditions |
| Drag left or right | `←` `→` | Simulate another time of day |
| Drag down or up | `↓` `↑` | Increase or decrease precipitation, up to a thunderstorm |
| Tap the mug | `F` | Fog the window, then trace a shape with a finger or mouse |
| Turn the latch | `H` | Hide or restore the readings |
| Tap a city | `1` through `4` | Switch cities with the blind |
| Tap the Lagos view name | `V` or `[` and `]` | Open the chooser or cycle through six places |
| Tap the speaker | `S` | Toggle the synthesized soundscape |
| Tap the books or help button | `?` | Choose temperature units, clock format or reduced motion, or reset the scenes |

Sound starts with a user gesture. The app follows your device’s reduced motion setting at launch. The same preference is available in the guide. It pauses the scenes and disables lightning flashes.

## How Live works

Each view has a fixed forecast coordinate. The app requests it directly from [Open-Meteo](https://open-meteo.com/en/docs) without asking for your device location. It uses local IANA time zones, sunrise and sunset, temperature, wind, cloud cover and the WMO weather code. Only a thunderstorm code can make the live scene flash. The displayed temperature is rounded. Tap **Live** for a decimal reading, local date and sample time, apparent temperature, humidity, precipitation over the reported interval, wind and daily sunlight times.

Open-Meteo provides model estimates in 15-minute intervals. A grid cell can cover several streets or neighborhoods. The weather on your street can differ from the estimate. The animation interprets those data and does not represent observed traffic, a real match or the precise positions of celestial bodies.

The app checks for updates at the next reported interval, retries transient gateway failures and keeps an in-memory cache per view. It validates the forecast point, units, ranges, time zone and timestamps. Samples 25 minutes old or more are never labeled live. A failed refresh may keep a still-fresh sample with its original timestamp. Without a usable reading the app marks the scene **Offline · Simulated** and tries again when connectivity returns. Dragging marks the scene **Simulated** and saves the change for that city during the session. Tap **Go live** to resume updates.

## Develop and test

Use Node.js 24 and npm. The runtime textures are checked in, so there is no image generation or encoding step to get started.

```sh
npm ci
npm run dev
```

To build both the static website and the portable HTML file and run all checks, use the following commands from the project root.

```sh
npm run build
npm test
npm run test:ui
```

The browser tests use Chrome or Chromium via Playwright Core. Set `CHROMIUM_PATH` to your browser executable if necessary. Tests use controlled weather fixtures and exercise touch, keyboard, WebGL, the Canvas fallback, failures and reduced motion. For every view, they compare the pixels of the moving foreground separately from the sky and precipitation.

For an additional check against the weather provider, run `npm run test:live`. It loads the static build from disk through a local browser fixture and makes real requests for all nine views. It checks the requested coordinates, current conditions and details panel. To test the deployed site instead, run `npm run test:live -- https://weather.emmanueltaiwo.dev/`. This optional check needs internet access and counts toward the provider’s call limit.

The hosted build starts at `dist/index.html` and uses relative URLs. Set `SITE_URL` to the public base URL including a trailing slash at build time to add an absolute social image URL. Publish the contents of `dist` without the optional standalone `WeatherWindow.html`, or use the website ZIP. No backend or client credential is needed for the non-commercial API.

## Inside the scene

- `src/weather.ts` and `src/session.ts` handle requests, time zones, validity, caching and the transition between weather and simulation.
- `src/motion/` draws articulated characters, a choreographed match, vehicles, watercraft and aircraft. Screen-space masks keep them behind pillars and railings.
- `src/glsl/` renders volumetric clouds, sunlight, animated water, weather and the glass. `src/canvas.ts` provides a simpler 2D path when WebGL 2 is unavailable.
- `src/water.ts` merges droplets and tracks paths on the pane. `src/sound.ts` synthesizes the soundscape with Web Audio.
- [Artwork notes](art/credits.md) include the original PNGs, prompts and coordinate sources. Run `npm run art` to regenerate the compressed textures. A scene name such as `npm run art -- mushin` limits the export.

## Record a demo

After building, run one of these commands with Chrome and FFmpeg installed. The recorder accepts `CHROMIUM_PATH` and `FFMPEG_PATH`. It drives the real controls with a fixed presentation clock and renders stereo audio on the same timeline. It saves a square 1440 × 1440 H.264 MP4 at 60 fps, an event journal and intermediate files in `.lab/`. The live take requires fresh responses over the network. The other films use the labeled simulation.

```sh
node scripts/record.mjs moving-tour
node scripts/record.mjs feature
node scripts/record.mjs live
```

## Credits

The project uses the [MIT license](LICENSE). Inter is distributed under the SIL Open Font License in [THIRD-PARTY.txt](THIRD-PARTY.txt). Weather estimates are provided by [Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Values are rounded, converted to the selected units and interpreted visually. The free endpoint has [non-commercial use terms and call limits](https://open-meteo.com/en/terms). Check those terms for your deployment.
