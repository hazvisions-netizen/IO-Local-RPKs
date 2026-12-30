# Flight Departures

Hosted RPK for Lens and io-local glasses. It reads the current departure board for one configured airport and displays a scrollable list with flight number, destination, scheduled time and status. Gate and terminal appear when the provider includes them.

## Aviation data source

This app uses Aviationstack's `GET /v1/timetable` endpoint on `api.aviationstack.com`. APILayer describes this endpoint as a live airport board and its published response includes scheduled/estimated/actual times, status, destination, and optional terminal/gate values. Coverage is advertised as global, with 10,000+ airports; actual per-airport data completeness is provider-dependent. Current status updates are described as delayed by as little as 30–60 seconds. See [Aviationstack pricing](https://aviationstack.com/pricing/), [APILayer's endpoint comparison](https://blog.apilayer.com/flights-timetable-or-flightsfuture-which-aviationstack-endpoint-do-you-actually-need/), and [Aviationstack coverage summary](https://aviationstack.com/devtools/).

Current published pricing: Free is personal/non-commercial and allows 100 requests per month. Basic is $49.99/month (or $44.99/month billed yearly), with 10,000 monthly requests and schedule/future-flight features. The public material reviewed does not state a clear per-second limit. This app calls only the live timetable endpoint; it does not use future schedules. A 5-minute interval consumes about 288 requests in 24 hours of continuous use, so the free quota is suitable only for occasional manual use or very limited sessions. Use a paid plan if your intended use needs more calls or a plan that explicitly includes the endpoint. Check your account's current endpoint entitlement before relying on it.

AeroDataBox was also evaluated. Although its board endpoint and low-cost marketplace tiers are attractive, its current provider notice says using its API to build competing products requires written permission. A departures-board app is too close to that stated restriction to recommend it.

## Configure in Lens

1. Create an Aviationstack account and copy the API key from its dashboard.
2. Open **Glasses → Apps → Flight Departures → Set up**.
3. Enter the airport's three-letter IATA code, such as `LHR` or `JFK`.
4. Paste the API key in **Aviationstack API key**. Lens stores it as an app secret; it is never placed in the source or RPK.
5. Choose a refresh interval from 60 to 600 seconds. Each refresh uses one API request. Press the Crown to refresh immediately or turn it to scroll.
6. Allow the single declared host, `api.aviationstack.com`, when Lens asks.

The API key is sent to Aviationstack as its documented `access_key` query parameter over HTTPS. No location, motion, or microphone capability is requested. Airport input is ordinary text because dynamic Lens entity/location pickers are not assumed to exist.

The board contains only data returned by the live API. The app does not include sample or hardcoded live flights. If the provider returns no rows or omits gate/terminal values, the board says so or leaves those fields out.

## Build and inspect

From the repository root:

```powershell
node --check apps/flight-departures/main.js
node --test apps/flight-departures/flight-departures.test.mjs
node tools/pack-rpk.mjs apps/flight-departures "Latest RPK's Developed (Current Versions)/Flight Departures/flight-departures-0.1.0.rpk"
```

Synthetic tests do not validate Aviationstack credentials, provider coverage, Lens network approval, or physical glasses behavior. The RPK has not been installed on glasses as part of this work.
