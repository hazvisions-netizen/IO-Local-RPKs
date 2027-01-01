# RainWatch 1.0.0

RainWatch is a compact Lens hosted RPK for the RayNeo iO glasses. It shows the current model temperature and conditions, estimated rain timing, a four-step 60-minute precipitation graph, and a scrollable hourly outlook. Crown turns move between screens; Crown press refreshes the home screen, starts voice search from the graph and returns home from the hourly view. The visible **BACK** cue matches that return action. The Lens `back` event also returns one screen.

## Location and permissions

RainWatch requests `iolocal.location` and `iolocal.listen`, each of which must be enabled separately in Lens. With no configured place or coordinates, it requests one location fix when the app starts and on resume. The app does not watch location continuously. You can enter a place name or UK postcode in Lens settings, enter `latitude,longitude`, or turn Crown to the 60-minute graph and press Crown to start voice search. A recognized place is sent to Open-Meteo geocoding and remains in memory for the current run. Denied or unavailable location, speech and network results are shown on screen.

No background execution or notification API is documented for the hosted RPK surface used by this repository, so RainWatch does not offer rain notifications. The 10–60 minute refresh interval runs only while the app is open. The default is 15 minutes. Crown press on the home screen refreshes immediately.

## Weather data and interpretation

Forecasts come from the free Open-Meteo Forecast API and Open-Meteo Geocoding API. No key or paid subscription is required. The app requests current temperature, weather code and precipitation, hourly temperature/probability/precipitation, plus four 15-minute precipitation steps. Open-Meteo combines national weather service models; its UK data includes the UK Met Office UKV 2 km model for the UK and Ireland, with coarser UKMO Global data also available. Model and variable coverage can change by location.

The next-rain and rain-stopping times are estimates derived from forecast precipitation at 15-minute steps. A small threshold determines when a rain interval begins or ends; it is not a radar observation and does not guarantee local rain timing. Intensity bands are app display categories: light below 2 mm/h, moderate from 2 to below 8 mm/h, and heavy at or above 8 mm/h. The 15-minute graph shows forecast accumulation in mm per 15-minute step. Hourly precipitation and probability remain separate forecast values.

Open-Meteo's free hosted API is intended for non-commercial use and requires attribution under its terms. UK Met Office source data is provided under CC BY-SA 4.0. Review current terms before commercial distribution:

- [Open-Meteo forecast documentation](https://open-meteo.com/en/docs)
- [Open-Meteo UK Met Office model documentation](https://open-meteo.com/en/docs/ukmo-api)
- [Open-Meteo features and model coverage](https://open-meteo.com/en/features)
- [Open-Meteo terms and attribution](https://open-meteo.com/en/terms)

## Emulator preview

The emulator's **Synthetic preview** setting uses fictional London weather and does not contact Open-Meteo or request Lens permissions. It is visibly labelled `SYNTHETIC`. The emulator renders a 540 × 220 canvas, but it does not emulate Lens permission grants, sensor events, app-populated setup callbacks, background operation, or physical glasses rendering. The screenshots in `screenshots/apps/` are synthetic emulator previews only.

## Build

```powershell
node --check apps/rainwatch/main.js
node --test apps/rainwatch/rainwatch.test.mjs
node tools/pack-rpk.mjs apps/rainwatch "Latest RPK's Developed (Current Versions)/RainWatch/rainwatch-1.0.0.rpk"
```

The package is for local testing and has not been published or installed on Lens or physical glasses.
