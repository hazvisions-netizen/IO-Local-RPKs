# Flight Departures

Hosted RPK for Lens and io-local glasses. It reads departures for one selected airport and displays a scrollable list with flight number, destination, scheduled time and status. Gate and terminal appear when the provider includes them. Turn the Crown to scroll flights; press it to open the airport menu, then turn and press to switch airport.

## Aviation data source

This app uses Aviationstack's `GET /v1/timetable` endpoint on `api.aviationstack.com`. APILayer describes this endpoint as a live airport board and its published response includes scheduled/estimated/actual times, status, destination, and optional terminal/gate values. Coverage is advertised as global, with 10,000+ airports; actual per-airport data completeness is provider-dependent. See [Aviationstack pricing](https://aviationstack.com/pricing/), [APILayer endpoint access](https://docs.apilayer.com/aviationstack/docs/api-documentation), and [rate limits](https://aviationstack.com/api-glossary).

An API key is required. Aviationstack's Free plan is personal/non-commercial and allows 100 requests/month, but the current endpoint table lists `/v1/timetable` as Basic and above. Basic is listed at $49.99/month or $44.99/month billed yearly, with 10,000 requests/month. The timetable endpoint has a 60-second request interval on Free and 10 seconds on paid plans, but the departure-board endpoint itself is not included in Free. For a name search, `/airports?search=...` resolves an airport to its IATA code; the search/autocomplete feature is on paid plans. A name lookup costs an extra request when the app starts. A five-minute live refresh interval uses about 288 timetable requests in a day of continuous use, so the Basic monthly quota is best suited to intermittent use.

There is no suitable no-key free source for this full departure-board feature. Open ADS-B services such as adsb.lol provide live aircraft position and transponder fields, but not dependable scheduled airport departures, passenger statuses, gates or terminals. OpenSky also says it does not provide commercial schedules, delays or cancellations. Those sources cannot replace the requested board fields. See [adsb.lol's API scope and limits](https://www.adsb.lol/docs/open-data/free-adsb-api) and [OpenSky's API limitations](https://openskynetwork.github.io/opensky-api/).

### Airport-specific source review

The in-glasses airport menu includes Heathrow (LHR), Gatwick (LGW), Orlando (MCO), Miami (MIA), Fort Lauderdale (FLL), Tampa (TPA), JFK, LaGuardia (LGA), and Newark (EWR). In version 0.3.0, these airport choices still use Aviationstack; the menu is not a claim that each airport has a supported no-key feed.

- Heathrow has a public live board. Heathrow also advertises its own flight API, but API access requires an enrollment process and account; access terms and price need direct confirmation. Its API says it supplies schedules, live status, gates, and terminals.
- Gatwick, MIA, FLL, TPA, JFK, LGA, and EWR publish public flight-information pages. Public webpages are not documented APIs; this app does not scrape their pages or rely on their internal browser endpoints.
- MCO is a promising source to investigate: public research describes a GOAA flights endpoint at `api.goaa.aero/flights` used for rolling schedule data. I could not verify its current schema, terms, authentication, rate limits, or Lens reachability, so it is not wired into the released RPK.

The built-in menu makes switching easy while an airport-specific source is evaluated. The Aviationstack key remains required for live data in this release. The current hosted Lens API has no microphone or speech-recognition callback for in-glasses voice search; iPhone keyboard dictation can be used in the setup airport field when Lens presents the standard keyboard.

AeroDataBox was also evaluated. Although its board endpoint and low-cost marketplace tiers are attractive, its current provider notice says using its API to build competing products requires written permission. A departures-board app is too close to that stated restriction to recommend it.

## Configure in Lens

1. Choose an Aviationstack plan that includes the timetable endpoint, then copy the API key from its dashboard.
2. Open **Glasses → Apps → Flight Departures → Set up**.
3. Enter an IATA code, airport name, or city. For example, use `LHR`, `Heathrow`, or `London`. If Lens shows the standard iPhone keyboard, use its Dictation button to speak the airport name into this text field. For ambiguous names, choose the matching airport on the glasses.
4. Paste the API key in **Aviationstack API key**. Lens stores it as an app secret; it is never placed in the source or RPK.
5. Choose a refresh interval from 60 to 600 seconds. Each refresh uses one API request. Turn the Crown to scroll departures; press it to open the airport switcher. Switching airports loads that airport immediately.
6. Allow the single declared host, `api.aviationstack.com`, when Lens asks.

The API key is sent to Aviationstack as its documented `access_key` query parameter over HTTPS. The RPK cannot access a microphone or determine your current location in the present Lens hosted-app API. Phone keyboard Dictation can fill the text setup field when the standard iPhone keyboard is available; this is not an in-app microphone permission or automatic location detection. Airport results are fetched by the app; Lens setup itself has no dynamic airport picker.

The installed app contains no sample or hardcoded live flights. If the provider returns no rows or omits gate/terminal values, the board says so or leaves those fields out. The local emulator has a separate, clearly labelled synthetic fixture so the screen layout can be inspected without a real API key or network request.

## Build and inspect

From the repository root:

```powershell
node --check apps/flight-departures/main.js
node --test apps/flight-departures/flight-departures.test.mjs
node tools/pack-rpk.mjs apps/flight-departures "Latest RPK's Developed (Current Versions)/Flight Departures/flight-departures-0.3.0.rpk"
```

The emulator defaults to synthetic departures. Its separate, session-only opt-in can exercise real Aviationstack requests; see [the emulator guide](../../tools/rpk-emulator/README.md). Synthetic tests do not validate Aviationstack credentials, provider coverage, Lens network approval, or physical glasses behavior. The RPK has not been installed on glasses as part of this work.
