# Currency

Currency is a Lens-hosted io-local RPK for RayNeo IO glasses. It is a quick travel converter, not a trading tool. The display uses Frankfurter's daily blended reference rates, not continuously updated market quotes. The rate charged by a bank, card issuer or exchange bureau can differ; the fee and bill results are estimates.

## First setup

The project icon artwork is [currency-icon.svg](../../screenshots/apps/currency-icon.svg). The [upstream hosted-app guide](https://github.com/nelssec/io-local/blob/main/examples/hosted/README.md) lists built-in icon names but no custom icon-file field, so the RPK uses the supported `reader` icon in Lens's app list.

1. In Lens app settings, choose a **Preferred home currency**. This stays your home currency while travelling.
2. Set the starting foreign currency and optional starting amount, or choose another pair on the glasses.
3. Optionally set your quick amounts, card fee estimate, tip and split defaults, and history preference.
4. Allow `api.frankfurter.dev` in Lens to download rates and the searchable currency list. No account or API key is needed.

Currency fetches one `/v2/rates?base=EUR` reference table and computes pairs on the phone. It caches the compact table in Lens per-app storage. It checks for a refresh on launch after the configured interval (24 hours by default), and refreshes on request. It keeps using valid saved rates offline and marks dates over three days old as stale. It never makes up a rate; an uncached pair shows as unavailable.

## Glasses controls and voice

- Press the Crown on the conversion screen to start one speech-to-text turn. Say, for example, “How much is 49 euros?”, “Convert 2500 Japanese yen to British pounds”, “Add a three percent transaction fee”, “Split 120 euros between four people”, “Add a 15 percent tip”, “Swap currencies”, “Refresh exchange rates”, “Repeat last conversion”, or “menu”.
- Turn the Crown on the conversion screen to adjust the amount by whole units. Choose **Quick amounts** from the voice-opened menu for presets, or **Manual amount** to adjust by a smaller step.
- Say “menu” to open the Crown-scrolling options. Inside a list, select **Back** with the Crown. A press on fixed result pages returns to the converter. A press during listening cancels that listening turn.
- Lens recognition starts only after the Crown press. It returns speech as text; this app parses it locally and sends no transcript to a separate AI service. Lens's hosted-app guide does not specify whether speech recognition itself uses a network connection or where that processing occurs. Listening may transcribe nearby speech. Lens ends listening after a pause (up to eight seconds without speech) or its 30-second limit; Currency accepts interim text and waits for Lens's final event.
- If speech is unavailable or denied, Crown turns still adjust the shown amount. Lens setup also accepts an amount and currency code. The app displays an error when listening cannot start.

Some names are ambiguous. “Dollars”, “pesos” and “pounds” open a code list; choose a specific currency and Currency retries the recognised phrase. Names such as “Mexican pesos” and “Japanese yen” are explicit. ISO codes are supported for the common voice currency set; the Lens setup list covers every current currency returned by Frankfurter.

## Travel Mode and location

Travel Mode pairs the selected foreign/local currency with your fixed home currency and keeps the pair between runs. Location is used only after **Find local currency from coarse location** is selected. The app requests `iolocal.location.coarse` for an approximately 1 km fix, then sends that coarse coordinate to OpenStreetMap Nominatim for a country code. Coordinates are never sent to Frankfurter. The returned currency is a suggestion only; the user confirms or changes it. Denied or unavailable location, failed lookup, or an unmapped country leaves the current pair intact.

The Nominatim lookup is user-triggered and cached as the selected pair. It identifies this app with a User-Agent and shows OpenStreetMap attribution. Nominatim is a shared best-effort service, limited to at most one request per second across app users; the feature makes no background or repeated lookup. Review the [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/) before relying on it. The `iolocal.location.coarse` switch is off unless the user enables it in Lens.

## Other features

- The reference table uses the configured quick amounts.
- Favourites save up to 12 currency pairs on this phone.
- The fee screen estimates a percentage plus fixed charge against the converted amount.
- The tip screen calculates a tip and per-person share, then shows the home-currency equivalent.
- Conversion history is local to this app on the iPhone, stores up to 20 records with the rate and timestamp, and can be disabled or cleared. A separate last-conversion record powers “Repeat last conversion”.
- The currency offer in Lens setup loads Frankfurter's currently supported entries. The app uses only `type: currency` entries; metals and crypto are not treated as currencies.

## Data and limitations

Frankfurter v2 returns one `date`, `base`, `quote`, and numeric `rate` per rate row. Currency metadata has `iso_code`, `name`, `symbol`, `subunit_to_unit`, `type`, and coverage dates. The converter uses the EUR-base rows and calculates `targetRate / sourceRate` locally. Its code, documentation and Docker images use the MIT License. Public rate data comes from listed institutions and their own terms can apply; Frankfurter's blended rates are its own calculation. [Frankfurter API](https://frankfurter.dev/), [methodology](https://frankfurter.dev/methodology/), [licence and data terms](https://frankfurter.dev/license/).

Lens's current upstream hosted-app guide documents `iolocal.listen.start()` from an explicit `press` handler and the `listen` event. Its current build table and the reported Lens release notes disagree about the rollout status of newer sensor permissions. This app does not infer that the location switch is available on every Lens build. Test speech and location with the exact Lens and firmware release. Synthetic tests do not prove recognition quality, permission behavior, network connectivity, or physical-glasses rendering.

The reference release identifiers recorded for this project are Lens build `392923`, Lens release `1.0 (202612302023)`, and io-local firmware `261231.0412`. These are distinct identifiers. The upstream hosted-app guide's sensor API build table still labels these capabilities as “Next build”; the release notes report them as available. No physical device was available for this release check, so actual speech capture, permission behavior, latency and any transcription network dependency remain unverified.

## Local validation

From the repository root:

```powershell
node --check apps/currency/main.js
node --test apps/currency/currency.test.mjs
node tools/pack-rpk.mjs apps/currency build/currency-check.rpk
```

For an emulator screenshot, load the Currency release RPK in the local RPK emulator. The emulator uses synthetic reference rates and does not run Lens speech or location. Its screenshots are previews only.
