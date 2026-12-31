# Trains 1.4.0

Trains is an io-local hosted RPK for Lens. It shows live National Rail arrivals, and direct departures filtered to a destination, on the 540 x 220 glasses display. It is not a native RayNeo RApp.

## Set up

1. Create an account in [Rail Data Marketplace](https://raildata.org.uk/) and subscribe to National Rail's **Live Departure Boards Public Version** (Darwin LDB). Accept the feed terms and copy the issued access token.
2. Install the RPK in Lens build `202612301754` or newer. In **Choose a journey**, load the station list and select the stations you want to use. Choose an origin for arrivals, and optionally a destination for direct departures. You can also type a station or route in the search field; typed searches take priority over the station choices.
3. Enter the token in **National Rail Darwin token**, enable the declared `realtime.nationalrail.co.uk` destination in Lens network access, then use **Test National Rail connection** to check the saved setup.

The token is a Lens `secret` and is sent over HTTPS as Basic authentication. No provider credential is included in source or the RPK. The National Rail public feed requires registration and an issued token even though the feed is free within its published usage allowance (currently up to 5 million requests per 4-week railway period; tokens have a default 5,000 requests/hour cap). Darwin access is subject to the accepted feed terms, and National Rail attribution is shown in the glasses footer. Check current terms and account quotas at signup.

## Search and controls

- Enter a station name or three-letter CRS code, such as `London Liverpool Street` or `LST`.
- Pick a common station in Lens setup for its arrivals board. Set both origin and destination for direct departures; the search field can still handle any CRS code or supported station name.
- Enter a direct route as `trains from Stratford to London Liverpool Street`. If a name matches multiple stations, choose the intended station with Crown turns and press.
- The built-in name list covers common stations. For a station not in that list, enter its CRS code. The route result is a Darwin destination-filtered departure board; it does not calculate connections or promise that every train calling at the destination appears.
- Crown turns scroll the result list. Turn up from the first row to focus the top-right **Back** button, then press to choose another origin; route searches keep the current destination. Crown press on a train row opens **Refresh**, **Change origin**, **Save current search**, **Favourites**, and **Back**. Two quick backwards Crown turns return to the previous menu or board. Saved searches live in `iolocal.storage` on the phone.
- To speak a search, open the Lens iPhone setup text field and use the iPhone keyboard's Dictation button. This is iOS keyboard dictation; the RPK has no microphone or transcription API and does not perform hands-free listening on the glasses.

The board refreshes every 120 seconds while active by default; Lens setup allows 60-600 seconds. Scheduled time, live status and platform are shown when the provider supplies them. The app shows loading, empty and error messages and does not retry failed requests automatically.

The phone setup station list contains common stations from the app's built-in directory. Other National Rail stations remain available by entering their three-letter CRS codes. Dynamic setup lists, phone actions and setup cards require Lens build `202612301754` or newer.

## Provider choice and limitations

Darwin is National Rail's GB-wide live train information source and provides arrival/departure predictions, cancellations, delays and platform where available. The Public LDB JSON API supports arrivals boards and destination-filtered departures. It is available through Rail Data Marketplace under the National Rail Enquiries licence/Open Government Licence terms and requires registration. National Rail's separate Real Time Journey Planner supports point-to-point/multi-leg planning, but is a licensed, cost-recovery SOAP feed; its self-service transition is still described as in progress in current National Rail documentation. This app does not claim to provide that planner.

Trains `1.4.0` does not declare `iolocal.listen`, so hands-free glasses search is not implemented in this release. A newer user-provided Lens changelog says apps can request speech text behind an off-by-default switch; the upstream build table still labels the API **Next build**. A future release can use it only after checking the installed Lens build, starting listening from an explicit press, explaining that nearby speech becomes text, handling denial, and stopping promptly. Use iPhone keyboard Dictation in the search field for this version.

Emulator responses are synthetic. Live access, route semantics, Lens authorization, iPhone Dictation, Crown input and display timing still need checking in Lens and on physical glasses.

## Checks

```powershell
node --check apps/trains/main.js
node --test apps/trains/trains.test.mjs
node tools/pack-rpk.mjs apps/trains "Latest RPK's Developed (Current Versions)/Trains/trains-1.4.0.rpk"
```
