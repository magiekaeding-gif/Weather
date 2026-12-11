# Third-party notices

This project uses the following third-party material.

## Fonts (bundled in `fonts/`)

| Font | Copyright | License |
| --- | --- | --- |
| Doto | Copyright 2024 The Doto Project Authors (https://github.com/oliverlalan/Doto) | SIL Open Font License 1.1, see `fonts/LICENSE-doto.txt` |
| Space Mono | Copyright 2016 The Space Mono Project Authors (https://github.com/googlefonts/spacemono) | SIL Open Font License 1.1, see `fonts/LICENSE-space-mono.txt` |

The font files come from the Fontsource packages `@fontsource/doto` and `@fontsource/space-mono` (Latin subset, WOFF2).

## Data services (called at runtime, nothing bundled)

- **Open-Meteo** (https://open-meteo.com): weather forecasts, air quality and geocoding. Licensed under Creative Commons Attribution 4.0 (CC BY 4.0); the free API is for non-commercial use. Open-Meteo combines the output of weather models from national weather services, here: DWD (ICON), ECMWF (IFS), NOAA (GFS), Météo-France (ARPEGE/AROME), UK Met Office and Environment Canada (GEM). See https://open-meteo.com/en/license and https://open-meteo.com/en/terms.
- **BigDataCloud** (https://www.bigdatacloud.com): free client-side reverse geocoding, used only to name a place found by GPS.
