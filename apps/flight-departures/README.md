# Flight Departures

Hosted RPK for Lens and io-local glasses. Version `0.8.0` fixes Airportia destination objects and adds local voice filtering by destination. It also reuses Airportia's MCP session between refreshes, cutting steady-state board refreshes from two HTTP calls to one while retaining session-expiry recovery. The board shows a scrollable list with flight number, destination, scheduled time and status. Gate and terminal appear when the provider includes them. Turn the Crown to scroll flights; press it to open the airport menu.

## Data sources

Choose a source in Lens setup:

- **Aviationstack** uses `GET /v1/timetable` on `api.aviationstack.com`. APILayer describes this as a live airport board and its response includes scheduled/estimated/actual times, status, destination, and optional terminal/gate values. Coverage is advertised as global, with 10,000+ airports; actual completeness varies by airport. See [Aviationstack pricing](https://aviationstack.com/pricing/), [APILayer endpoint access](https://docs.apilayer.com/aviationstack/docs/api-documentation), and [rate limits](https://aviationstack.com/api-glossary).
- **Home server (API Anything)** calls a user-hosted API Anything `serve` endpoint over HTTPS. It can avoid the Aviationstack key, but it does not create an official Heathrow API or guarantee a free, stable feed. The user’s own API Anything bearer token is required to protect the home service.
- **Airportia** calls the free, read-only, unauthenticated Streamable HTTP MCP service at `https://www.airportia.com/mcp`. It returns up to 20 departures around now, not a full future timetable. Airportia says data refreshes about every 10 minutes; calls are rate limited and automated bulk use is not allowed. This app requests data only on startup, a normal refresh, or an explicit airport change. See [Airportia's AI connector and terms](https://www.airportia.com/about/ai/).

A key is required only for Aviationstack. Its Free plan is personal/non-commercial and allows 100 requests/month, but the current endpoint table lists `/v1/timetable` as Basic and above. Basic is listed at $49.99/month or $44.99/month billed yearly, with 10,000 requests/month. The timetable endpoint has a 60-second request interval on Free and 10 seconds on paid plans, but the departure-board endpoint itself is not included in Free. For a name search, `/airports?search=...` resolves an airport to its IATA code; the search/autocomplete feature is on paid plans. A name lookup costs an extra request when the app starts. A five-minute live refresh interval uses about 288 timetable requests in a day of continuous use, so the Basic monthly quota is best suited to intermittent use.

Open ADS-B services such as adsb.lol provide live aircraft position and transponder fields, but not dependable scheduled airport departures, passenger statuses, gates or terminals. OpenSky also says it does not provide commercial schedules, delays or cancellations. Those sources cannot replace the requested board fields. See [adsb.lol's API scope and limits](https://www.adsb.lol/docs/open-data/free-adsb-api) and [OpenSky's API limitations](https://openskynetwork.github.io/opensky-api/).

### Airport-specific source review

The in-glasses airport menu includes Heathrow (LHR), Gatwick (LGW), Orlando (MCO), Miami (MIA), Fort Lauderdale (FLL), Tampa (TPA), JFK, LaGuardia (LGA), and Newark (EWR). The selected provider is configured in Lens setup. An API Anything operation only works for airport codes that operation actually supports; the built-in menu does not guarantee feed coverage.

- Heathrow has a public live board. Heathrow also advertises its own flight API, but API access requires an enrollment process and account; access terms and price need direct confirmation. Its API says it supplies schedules, live status, gates, and terminals.
- Gatwick, MIA, FLL, TPA, JFK, LGA, and EWR publish public flight-information pages. Public webpages are not documented APIs; this app does not scrape their pages or rely on their internal browser endpoints.
- MCO is a promising source to investigate: public research describes a GOAA flights endpoint at `api.goaa.aero/flights` used for rolling schedule data. I could not verify its current schema, terms, authentication, rate limits, or Lens reachability, so it is not wired into the released RPK.

The Heathrow public board is a possible API Anything learning target. API Anything learns the request made by the page and can call it later, but this app does not bundle API Anything and has not verified a Heathrow operation or its terms. The API Anything operation configured in Lens must return a `data` array of departure records with recognizable flight, destination, scheduled-time and status fields. Terminal and gate are optional. The app sends the selected IATA code under the configured airport argument name (default `airport`). The operation must accept that argument. A Heathrow-only operation may support LHR only; the Crown menu can switch across airports only when the configured operation actually supports those codes.

### Set up the API Anything home service

1. Install API Anything on a home computer/server running Node.js 22.13 or newer. Use `--local-only` and a separate `API_ANYTHING_HOME` containing only the public read operation needed by this app; do not import personal website sessions or enable write operations.
2. Teach and verify a read operation for the airport board. Confirm it returns a `data` array with flight number, destination, scheduled time and status. If it is to support Crown airport switching, confirm the operation accepts an airport argument such as `airport=LHR`.
3. Start API Anything `serve` with writes off and learning disabled after setup. Keep it bound to loopback behind a TLS reverse proxy on the home server. Configure API Anything's `--public-url` with the HTTPS URL the iPhone will use. API Anything requires a bearer token for calls.
4. In Lens setup select **Home server (API Anything)**, enter the HTTPS URL, bearer token, site ID, operation name, and airport argument name. The bearer token is stored as a Lens secret and is sent only to the configured address.
5. On Lens build `202612301754`, the API Anything HTTPS address may be a user-entered Tailscale IPv4 from `100.64.0.0/10`, Tailscale IPv6 (`fd7a:115c:a1e0::/48`) or `.ts.net` name. The phone's Tailscale VPN must be active, and you must enable that exact address for the app. Older Lens builds may need a subnet route to a home-LAN address. The iPhone must trust the TLS certificate for the address.

API Anything is an adapter around the website's own request, not an official Heathrow API. It can break when Heathrow changes its page, may be blocked, and must be used under the website's terms. Its local bridge uses a bearer token, so keep the endpoint private and use HTTPS. See the [API Anything README](https://github.com/goodnight000/api-anything), [quickstart and learning guide](https://github.com/goodnight000/api-anything/blob/main/docs/QUICKSTART.md), [serve guide](https://github.com/goodnight000/api-anything/blob/main/docs/SERVE.md), and [Heathrow departures page](https://www.heathrow.com/departures).

### Airportia source limits

Airportia is an optional near-now board for users who do not want to configure a credentialed provider. The app initializes MCP once, sends `notifications/initialized`, then calls `airport_board` with the selected airport and `direction: "departures"`; it sends no credential. It reuses the returned session ID for later calls and performs one fresh handshake if the server returns HTTP 404 for an expired session. It maps returned flight number, destination, local scheduled time, status, terminal and gate when present. Airportia describes up to 20 flights around now and approximate 10-minute source refreshes, so this is not a full future timetable and rapid refreshes do not make the upstream data newer. Use normal personal refreshes only; do not automate bulk requests. Flight data may be incomplete or wrong, so confirm travel details with the airline or airport. [Airportia connector details and terms](https://www.airportia.com/about/ai/).

AeroDataBox was also evaluated. Although its board endpoint and low-cost marketplace tiers are attractive, its current provider notice says using its API to build competing products requires written permission. A departures-board app is too close to that stated restriction to recommend it.

## Configure in Lens

1. Choose **Aviationstack** and use a plan that includes the timetable endpoint, then copy the API key from its dashboard. Choose **Airportia** for its no-account near-now board, or follow the home-service instructions above for API Anything.
2. Open **Glasses → Apps → Flight Departures → Set up**. The app uses Lens setup cards, available from Lens build `202612301754`.
3. Choose one of the app-filled **Quick airport** entries or type an IATA code, airport name, or city. Clear the text field to use the picker; a typed value takes precedence. The picker includes Heathrow, Gatwick, Orlando, Miami, Fort Lauderdale, Tampa, JFK, LaGuardia and Newark. Typed names can still be resolved by Aviationstack; API Anything accepts these built-in names or IATA codes. Use the Crown airport menu to switch after the app starts.
4. For Aviationstack, paste the key in **Aviationstack API key**. For API Anything, enter the HTTPS service address and bearer token, plus its site and operation IDs. Lens stores both provider credentials as app secrets; they are never placed in source or the RPK. Airportia needs no credential.
5. Choose a refresh interval from 60 to 600 seconds. Each Aviationstack or API Anything refresh uses one request. Airportia's first refresh establishes its MCP session; later refreshes use one tool call until the session expires. Airportia's own data refreshes about every 10 minutes. Turn the Crown to scroll departures; press it to open the airport switcher. Switching airports loads that airport immediately. If an airport action overlaps a request already in flight, the app follows it with a refresh for the latest selection.
6. Approve only the provider address you configured in Lens network settings. `api.aviationstack.com` and `www.airportia.com` are the app's fixed internet hosts; the home service uses a user-entered `address` setting. On build `202612301754`, that address may be your own direct Tailscale IP or `.ts.net` name; Lens requires the phone's Tailscale VPN and explicit approval for that exact destination.

The Aviationstack key is sent as its documented `access_key` query parameter over HTTPS. API Anything's bearer token is sent in an `Authorization` header to the configured HTTPS home-service address. The quick-airport picker is app-populated during Lens setup; it is a curated list, not a live airport search.

## Voice, destination filter and location (0.8.0)

The glasses airport menu has **Voice search**, **Find nearest airport**, **Filter destination** and **Clear destination filter**. Each sensor action starts only after the wearer selects it and presses the Crown. Voice search sends the recognized text through the configured airport lookup. Destination filtering uses the recognized text against the destinations already loaded on the board; it makes no network request. The filter is held in memory until cleared or the app stops. Airport codes and city names both match when the provider supplies them. Location requests one fix to choose the nearest airport; it does not start a continuous location watcher. When Lens provides speed, the board displays it in km/h. Speech and location never confirm other actions.

This release declares `iolocal.listen` and `iolocal.location`. Enable their separate switches on the app page in Lens if you want these features; both are off by default. Airport and destination speech each start only after their menu item is explicitly selected and pressed, wait up to 20 seconds for one `listen` event, and stop in every completion or error path. The transcript is used only as the airport search or local destination filter query. Nearest-airport selection requests one location fix; it does not start a watcher. If speed is present in that fix, the board shows km/h. Denied, unavailable, empty and timed-out results are shown in the board footer. The app does not intentionally save the transcript or location. The user reports Lens build `392923`; the supplied changelog identifies Lens `1.0 (202612302023)` and io-local firmware `261231.0412`. The upstream API guide documents these calls but its build table still says **Next build**. Permission behavior has not been verified on Lens or physical glasses; the emulator does not simulate it.

The installed app contains no sample or hardcoded live flights. If the provider returns no rows or omits gate/terminal values, the board says so or leaves those fields out. The local emulator has a separate, clearly labelled synthetic fixture so the screen layout can be inspected without a real API key or network request. Its quick-airport list is a static preview fixture; Lens loads the options by calling the app's `offer` handler.

## Build and inspect

From the repository root:

```powershell
node --check apps/flight-departures/main.js
node --test apps/flight-departures/flight-departures.test.mjs
node tools/pack-rpk.mjs apps/flight-departures "Latest RPK's Developed (Current Versions)/Flight Departures/flight-departures-0.8.0.rpk"
```

The emulator uses synthetic departures for all three sources and does not contact Airportia, Aviationstack or a configured API Anything home service unless its separately documented Aviationstack live option is enabled. It shows a synthetic quick-airport list but does not run the real `offer` callback. See [the emulator guide](../../tools/rpk-emulator/README.md). Synthetic tests do not validate provider credentials, Airportia availability or rate limits, feed coverage, Lens network approval, sensor permissions, or physical glasses behavior. The RPK has not been installed on glasses as part of this work.
