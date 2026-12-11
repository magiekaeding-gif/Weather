# Weather

A minimal weather app with a dotted, black-and-white look. It runs in the browser, installs on a phone like a normal app, and keeps working offline with the last forecast.

**Live app: https://magiekaeding-gif.github.io/weather/**

## What it looks like

Pure black screen, white lines, and everything drawn in dots. The top card shows the current temperature in a dot-matrix font and the next 24 hours as a field of red dots: one dot per degree, with a white dot on top of each column marking the temperature. Below it are weather icons and the chance and amount of rain (blue) or snow (white) for every 2 hours. Under that come small info tiles that appear only when something is unusual, and a list of the next 7 days. Saved places, search, settings and location sit in a bar at the bottom that is always visible.

## What it does

- **24-hour view** that starts at the current hour: temperature as a grid of dots (one dot per degree), weather icons, rain or snow chance and amount for every 2 hours, sunrise and sunset marks. Swipe sideways to see the full 24 hours.
- **7-day list** starting tomorrow. Tap a day to expand it into the same hourly chart for that day.
- **Rain and snow are told apart**: rain in blue (mm), snow in white (cm), dry hours in gray.
- **Info tiles only when they matter**: UV, wind gusts, visibility and air quality appear only when they reach levels you choose. Otherwise the app says "All normal".
- **Places**: search by city name or postcode, use your GPS location, and save places as chips. Press and hold a chip (or open Settings) to rename, reorder or remove places.
- **Always reachable controls**: saved places, search, settings and location stay at the bottom while everything else scrolls.
- **Installable and offline-ready**: opens instantly with the last forecast, refreshes in the background, shows an offline notice when there is no connection.
- **Units**: °C, K or °F, mm or inches, 12 or 24 hour clock.

## Install it

The app is a Progressive Web App (PWA). Nothing is downloaded from an app store.

**Android (Chrome):** open the live app link, tap the ⋮ menu, then **Install app** (or **Add to Home screen**). It then opens full screen from your home screen.

**Desktop (Chrome, Edge, Brave):** open the link and use the install icon in the address bar.

It was built for and tested on Android with Chrome. Other browsers may work but are untested, including Safari on iPhone.

## How the weather data works

Weather comes from [Open-Meteo](https://open-meteo.com), a free service that republishes the forecast models of national weather services. Instead of relying on one model, the app requests several independent ones and shows their **average**:

| Model | Provider |
| --- | --- |
| ICON | Deutscher Wetterdienst (Germany) |
| IFS | ECMWF (European centre) |
| GFS | NOAA (USA) |
| ARPEGE / AROME | Météo-France |
| UK Met Office models | UK Met Office |
| GEM | Environment Canada |

Temperatures, precipitation, snowfall, wind gusts, UV and visibility are averaged per hour and per day. Models that do not provide a value for a given hour (for example beyond their forecast range) are skipped for that hour. Weather icons use the most common condition among the models, kept consistent with the averaged precipitation. Sunrise and sunset come from Open-Meteo directly.

**About accuracy:** these are model forecasts, not measurements, and averaging several models usually reduces the error of any single one, but it cannot remove it. Other apps use other models and local corrections, so differences of a degree or two are normal. No accuracy testing against weather stations has been done for this project.

Other services used: Open-Meteo Air Quality (US AQI), Open-Meteo Geocoding (search), and BigDataCloud's free client-side reverse geocoding (to name the place found by GPS).

## Privacy

There is no account, no analytics and no tracking code. Saved places, settings and the last forecasts are stored only in your browser (localStorage). Requests go directly from your device to the services above: the coordinates of the place you view, the text you type in search, and, if you use the location button, your GPS coordinates.

## Run it yourself

No build step and no dependencies. Serve the folder with any static web server (a service worker needs `http://localhost` or `https://`):

```bash
git clone https://github.com/magiekaeding-gif/weather.git
cd weather
python3 -m http.server 8000
# open http://localhost:8000
```

**Publish your own copy for free with GitHub Pages:** fork or copy the repository, then go to *Settings > Pages*, choose *Deploy from a branch*, branch `main`, folder `/ (root)`. Your app appears at `https://YOUR-NAME.github.io/REPOSITORY-NAME/`.

**Updating:** after changing files, change the version name `V` at the top of `sw.js` (for example `weather-v9`). Phones then download the new files, and the app shows "Update ready · Reload".

## Project structure

| File | Purpose |
| --- | --- |
| `index.html` | Page structure: main screen, dock, search, places and settings pages |
| `styles.css` | All styling (dotted outlines, colors, layout) |
| `app.js` | The user interface and all behavior |
| `api.js` | Talks to Open-Meteo, averages the models, GPS place names |
| `chart.js` | Draws the dotted temperature and rain chart |
| `icons.js` | The dotted icon set and the weather code to icon mapping |
| `sw.js` | Service worker: offline support and caching |
| `manifest.webmanifest` | Install information (name, icons, colors) |
| `icons/` | App icons |
| `fonts/` | Bundled fonts, so the app looks the same offline |
| `docs/` | Design guide |

Plain HTML, CSS and JavaScript (ES modules). The chart and icons are generated SVG. The code is commented, starting with the header of each file.

## Design

The look is a minimal dot-matrix style: black background, white lines, red for heat, blue for rain. The rules are written down in [docs/DESIGN.md](docs/DESIGN.md) so the same style can be reused in other small apps.

## About this project

This project was made with AI. The idea, the design direction (a calm, dotted, black-and-white interface), the layout, the features and every design decision come from the repository owner, [@magiekaeding-gif](https://github.com/magiekaeding-gif), who also tested the app on a phone and steered it through many rounds of feedback. All code, the mockups and the documentation were written by **Claude**, an AI assistant from Anthropic, in a conversation with the owner. The owner did not write the code by hand, and the code has not been reviewed by an independent developer. It works well for its author's daily use, but it may contain mistakes or unhandled cases. Issues and suggestions are welcome.

## Credits and licenses

- Code: [MIT License](LICENSE).
- Weather data: [Open-Meteo.com](https://open-meteo.com) (CC BY 4.0, free for non-commercial use), built from the national weather services listed above.
- Fonts: Doto and Space Mono, both under the SIL Open Font License 1.1. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- The visual style is inspired by Nothing's design language. This project is not affiliated with Nothing or any weather service.
