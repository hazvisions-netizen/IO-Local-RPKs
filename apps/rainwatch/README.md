# RainWatch 1.0.0

RainWatch is a compact Lens hosted RPK for the RayNeo iO glasses. It shows the current model temperature and conditions, estimated rain timing, a four-step 60-minute precipitation graph, and a scrollable hourly outlook. Crown turns move between screens; Crown press refreshes the home screen, starts voice search from the graph and returns home from the hourly view. From the graph, turn Crown backwards to return home. The current hosted-app event list does not document a back-gesture event, so the app uses these Crown actions as its back controls.

## Location and permissions

RainWatch requests `iolocal.location`, `iolocal.listen` and `iolocal.notice`, each enabled separately in Lens. With no configured place or coordinates, it requests one location fix when the app starts and on resume. The app does not watch location continuously. You can enter a place name or UK postcode in Lens settings, enter `latitude,longitude`, or turn Crown to the 60-minute graph and press Crown to start voice search. A recognized place is sent to Open-Meteo geocoding and remains in memory for the current run. Denied or unavailable location, speech and network results are shown on screen.

Automatic location uses one precise latitude/longitude fix, which is sent to Open-Meteo with the forecast request. Voice search uses Lens microphone speech-to-text and sends the recognized place text to Open-Meteo Geocoding; nearby speech can be transcribed while listening. RainWatch does not save the fix or transcript.

Rain notices are optional and off by default. If enabled in Lens setup and the Lens notice permission is on, RainWatch schedules one `iolocal.notice.at()` notice for the next estimated rain period: it uses 15-minute forecast steps for the next hour, then hourly forecast precipitation with at least 40% probability. The notice can be scheduled while RainWatch is open and shown after the app closes; Lens does not run RainWatch in the background. It is replaced as forecasts change and cancelled when rain notices are switched off or no rain period is predicted. The user can set a 0–30 minute lead (default 10). Forecast uncertainty applies to notices too. Lens notice delivery and the exact permission flow need checking on the installed app and glasses; the emulator does not simulate notices. The 15–60 minute refresh interval runs only while the app is open. The default is 30 minutes. Crown press on the home screen refreshes immediately.

## Weather data and interpretation

Forecasts come from the free Open-Meteo Forecast API and Open-Meteo Geocoding API. No key or paid subscription is required. The app requests current temperature, weather code and precipitation, hourly temperature/probability/precipitation, plus four 15-minute precipitation steps. Open-Meteo combines national weather service models; its UK data includes the UK Met Office UKV 2 km model for the UK and Ireland, with coarser UKMO Global data also available. Model and variable coverage can change by location.

The next-rain and rain-stopping times are estimates derived from forecast precipitation at 15-minute steps. Open-Meteo says 15-minute data outside Central Europe and North America is interpolated from hourly model output; UKV itself updates hourly. The graph therefore does not represent a UK radar nowcast, and the displayed quarter-hour timing may be less precise than the interval suggests. A small threshold determines when a rain interval begins or ends; it is not a radar observation and does not guarantee local rain timing. Intensity bands are app display categories: light below 2 mm/h, moderate from 2 to below 8 mm/h, and heavy at or above 8 mm/h. The graph shows forecast accumulation in mm per 15-minute step. Hourly precipitation and probability remain separate forecast values.

RainViewer's public API provides frequently refreshed past radar tiles, but its current public API documentation says future nowcast radar data has been discontinued. The Met Office Weather DataHub has a free global site-specific plan with an API key and hourly forecasts; it is a possible alternative if you prefer a direct UK source, but it does not remove the near-term interval limitation in this app. Neither is currently integrated.

Open-Meteo's free hosted API is intended for non-commercial use and requires attribution under its terms. UK Met Office source data is provided under CC BY-SA 4.0. Review current terms before commercial distribution:

- [Open-Meteo forecast documentation](https://open-meteo.com/en/docs)
- [Open-Meteo UK Met Office model documentation](https://open-meteo.com/en/docs/ukmo-api)
- [Open-Meteo features and model coverage](https://open-meteo.com/en/features)
- [Open-Meteo terms and attribution](https://open-meteo.com/en/terms)
- [RainViewer API coverage and terms](https://www.rainviewer.com/api.html)
- [Met Office DataHub free plan](https://datahub.metoffice.gov.uk/pricing/site-specific)

## Emulator preview

The emulator's **Synthetic preview** setting uses fictional London weather and does not contact Open-Meteo or request Lens permissions. It is visibly labelled `SYNTHETIC`. The emulator renders a 540 × 220 canvas, but it does not emulate Lens permission grants, sensor events, app-populated setup callbacks, notices, background operation, or physical glasses rendering. A mocked API test checks notice scheduling logic; it does not prove Lens delivery. The screenshots in `screenshots/apps/` are synthetic emulator previews only.

The most recent successful forecast stays in memory if a later refresh fails, with the error shown on screen. It is fetched again after a restart; RainWatch does not persist weather or location data.

## Build

```powershell
node --check apps/rainwatch/main.js
node --test apps/rainwatch/rainwatch.test.mjs
node tools/pack-rpk.mjs apps/rainwatch "Latest RPK's Developed (Current Versions)/RainWatch/rainwatch-1.0.0.rpk"
```

The package is for local testing and has not been published or installed on Lens or physical glasses.
