# Apps

Current published io-local hosted RPK apps. Screenshots show the emulator's glasses display with synthetic preview data; they are not photos from physical glasses.

## Home Control

**Version:** 0.4.0 · refreshed Folders, Tiles and Quick dashboards, plus Home Assistant entity picker, switch folders, heating and alarm controls.

**Aim:** View and control selected Home Assistant switches, heating and alarm functions from the glasses. Switches can be grouped into folders; the dashboard supports Folders, Tiles and Quick layouts.

### Dashboard

![Home Control dashboard preview](screenshots/apps/home-control-dashboard.png)

### Heating controls

![Home Control heating screen preview](screenshots/apps/home-control-heating.png)

- [App setup and usage](apps/home-control/README.md)
- [Download Home Control 0.4.0 RPK](Latest%20RPK%27s%20Developed%20%28Current%20Versions%29/Home%20Control/home-control-0.4.0.rpk)

## Flight Departures

**Version:** 0.5.0 · Airport departure board with an app-filled Lens quick picker, typed airport lookup, Crown switching, and Aviationstack or API Anything as the data source.

**Aim:** Look up an airport by name, city or IATA code, then browse its departures on the glasses.

![Flight Departures synthetic board preview](screenshots/apps/flight-departures-board.png)

- [App setup and usage](apps/flight-departures/README.md)
- [Download Flight Departures 0.5.0 RPK](Latest%20RPK%27s%20Developed%20%28Current%20Versions%29/Flight%20Departures/flight-departures-0.5.0.rpk)

The emulator shows sample data where appropriate. Live service access, Lens permissions and physical-glasses behavior need separate checks.

## Trains

**Version:** 1.1.0 - App-filled station choices, setup connection check, live boards and saved searches.

**Aim:** Search a UK station's live arrivals or direct departures to a destination, browse times, status and available platform information, and save favourite searches on the phone.

![Trains synthetic direct departures preview](screenshots/apps/trains-route-board.png)

- [App setup and usage](apps/trains/README.md)
- [Download Trains 1.1.0 RPK](Latest%20RPK%27s%20Developed%20%28Current%20Versions%29/Trains/trains-1.1.0.rpk)

Station name search includes common stations; a three-letter CRS code works for other National Rail stations. The route mode lists direct destination-filtered departures and does not plan multi-leg journeys. Voice text entry uses iPhone keyboard Dictation; the hosted RPK has no microphone API.
## Flappy IO

**Version:** 1.1.0 - Faster pipe movement, Crown pause/menu control and a saved best score.

**Aim:** Fly through the gaps on the 540 × 220 glasses display, score by passing pipes, and try to beat the best score saved on the phone.

![Flappy IO title screen emulator preview](screenshots/apps/flappy-io-title.png)

- [App setup and controls](apps/flappy-wings/README.md)
- [Download Flappy IO 1.1.0 RPK](Latest%20RPK%27s%20Developed%20%28Current%20Versions%29/Flappy%20IO/flappy-io-1.1.0.rpk)

This is an emulator preview using synthetic game state; Crown input, timing and rendering need testing on Lens and physical glasses.
