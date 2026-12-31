# Trains 1.6.0

Trains is an io-local hosted RPK for Lens. It shows UK train arrivals and destination-filtered departures on the 540 x 220 glasses display. Choose National Rail Darwin for its live board feed or Transitous for open timetable data without an API token. It is not a native RayNeo RApp.

## Set up

1. Install the RPK in Lens. In **Train data source**, choose **National Rail Darwin** or **Transitous**. Darwin requires an account and token from [Rail Data Marketplace](https://raildata.org.uk/) for National Rail's **Live Departure Boards Public Version**. Transitous does not require a separate token.
2. In **Choose a journey**, load the station list and select an origin, and optionally a destination. You can also type a station or route in the search field; typed searches take priority over station choices. Transitous searches stop names online and asks you to choose when results are ambiguous.
3. Enable the selected provider's network destination in Lens (`realtime.nationalrail.co.uk` for Darwin or `api.transitous.org` for Transitous). For Darwin, enter the token in **National Rail Darwin token**. Use **Test connection** to check the selected provider.

The Darwin token is a Lens `secret` and is sent over HTTPS as Basic authentication. No provider credential is included in source or the RPK. The National Rail public feed requires registration and an issued token even though the feed is free within its published usage allowance. Darwin access is subject to the accepted feed terms, and National Rail attribution is shown in the glasses footer. Check current terms and account quotas at signup.

## Search and controls

- Enter a station name or three-letter CRS code, such as `London Liverpool Street` or `LST`.
- Pick a common station in Lens setup for its arrivals board. Set both origin and destination for direct departures; the search field can still handle any CRS code or supported station name.
- Enter a direct route as `trains from Stratford to London Liverpool Street`. If a name matches multiple stations, choose the intended station with Crown turns and press.
- The built-in name list covers common stations. For Darwin, enter a three-letter CRS code for a station not in that list. Transitous searches station names against its stop data. Route searches filter direct departures; they do not calculate connections. Transitous direct filtering depends on stop-sequence data returned by its feed, so a route can have no matches even when a train serves it.
- Crown turns scroll the result list. Turn up from the first row to focus the top-right **Back** button, then press to choose another origin; route searches keep the current destination. Crown press on a train row opens **Refresh**, **Voice search**, **Change origin**, **Save current search**, **Favourites**, and **Back**. Two quick backwards Crown turns return to the previous menu or board. Saved searches live in `iolocal.storage` on the phone.
- Select **Voice search** in the glasses menu and press the Crown to start one speech-text search. Say a station or a route such as “trains from Stratford to London Liverpool Street”. The transcript is treated as a search query; it never selects a train or triggers a device action. Press the Crown again to cancel listening. The listener stops after the final transcript, on cancellation, on permission failure, or when the app stops. If speech permission is denied or unavailable, the board shows an error and the typed search and iPhone keyboard Dictation remain available.

The board refreshes every 120 seconds while active by default; Lens setup allows 60-600 seconds. Darwin shows its live status and platform when supplied. Transitous requests up to 20 stop times, displays times in UK local time, labels a row **LIVE** only when that row is marked real-time, and otherwise labels it **TIMETABLE**. Transitous is community-run and best effort; its real-time coverage depends on each underlying feed and should not be assumed. The app shows loading, empty and error messages and does not retry failed requests automatically.

The phone setup station list contains common stations from the app's built-in directory. Other National Rail stations remain available by entering their three-letter CRS codes. Dynamic setup lists, phone actions and setup cards require Lens build `202612301754` or newer.

## Provider choice, terms and limitations

Darwin is National Rail's GB-wide live train information source and provides arrival/departure predictions, cancellations, delays and platform where available. The Public LDB JSON API supports arrivals boards and destination-filtered departures. It is available through Rail Data Marketplace under the National Rail Enquiries licence/Open Government Licence terms and requires registration. National Rail's separate Real Time Journey Planner supports point-to-point/multi-leg planning, but is a licensed, cost-recovery SOAP feed; its self-service transition is still described as in progress in current National Rail documentation. This app does not claim to provide that planner.

Transitous uses the public MOTIS API at `https://api.transitous.org/api`, with `/v1/geocode` for stop-name search and `/v6/stoptimes` for the board. Its API is free, has no separate app token, and is explicitly best effort. Transitous' published policy permits use by open-source, non-commercial apps that publish the whole app under an OSI-approved licence, use a descriptive `User-Agent` with app name, version and contact URL, and visibly link to [Transitous sources](https://transitous.org/sources/). The app includes that attribution link here and uses the public project page in its request `User-Agent`. Transitous also uses OpenStreetMap data; see the [OpenStreetMap attribution guidance](https://www.openstreetmap.org/copyright). On the glasses, the footer identifies Transitous and open timetable data. Transitous logs request URLs, station queries, IP address and request time for up to two days under its [privacy policy](https://transitous.org/privacy/). Avoid entering sensitive text in searches.

Trains `1.6.0` declares only `iolocal.listen` and starts it only after the user presses the explicit **Voice search** menu item. Lens may transcribe nearby speech while listening; use it in a suitable setting. Speech is not automatically saved; a user can intentionally save the active search as a favourite. The user-reported installed Lens build is `392923`; the supplied changelog identifies the Lens release as `1.0 (202612302023)` and says it brings io-local firmware `261231.0412`. These are separate identifiers. The upstream hosted-app guide and `where-am-i` example document the speech event flow and permission behavior, while its build table still says **Next build**. This mismatch is unresolved, and voice permission behavior has not been verified on Lens or physical glasses. iPhone keyboard Dictation remains an alternative.

Location, compass heading, and head movement do not improve a station/route board, so Trains does not request those permissions. Continuous location or motion would add privacy and battery costs without helping the search. Head movement is not used to select or confirm anything.

Emulator responses are synthetic. Live access, provider terms and attribution, route semantics, Lens authorization, iPhone Dictation, Crown input and display timing still need checking in Lens and on physical glasses. Emulator output does not prove network permission behavior.

## Checks

```powershell
node --check apps/trains/main.js
node --test apps/trains/trains.test.mjs
node tools/pack-rpk.mjs apps/trains "Latest RPK's Developed (Current Versions)/Trains/trains-1.6.0.rpk"
```
