# Trains 1.5.0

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
- Crown turns scroll the result list. Turn up from the first row to focus the top-right **Back** button, then press to choose another origin; route searches keep the current destination. Crown press on a train row opens **Refresh**, **Voice search**, **Change origin**, **Save current search**, **Favourites**, and **Back**. Two quick backwards Crown turns return to the previous menu or board. Saved searches live in `iolocal.storage` on the phone.
- Select **Voice search** in the glasses menu and press the Crown to start one speech-text search. Say a station or a route such as “trains from Stratford to London Liverpool Street”. The transcript is treated as a search query; it never selects a train or triggers a device action. Press the Crown again to cancel listening. The listener stops after the final transcript, on cancellation, on permission failure, or when the app stops. If speech permission is denied or unavailable, the board shows an error and the typed search and iPhone keyboard Dictation remain available.

The board refreshes every 120 seconds while active by default; Lens setup allows 60-600 seconds. Scheduled time, live status and platform are shown when the provider supplies them. The app shows loading, empty and error messages and does not retry failed requests automatically.

The phone setup station list contains common stations from the app's built-in directory. Other National Rail stations remain available by entering their three-letter CRS codes. Dynamic setup lists, phone actions and setup cards require Lens build `202612301754` or newer.

## Provider choice and limitations

Darwin is National Rail's GB-wide live train information source and provides arrival/departure predictions, cancellations, delays and platform where available. The Public LDB JSON API supports arrivals boards and destination-filtered departures. It is available through Rail Data Marketplace under the National Rail Enquiries licence/Open Government Licence terms and requires registration. National Rail's separate Real Time Journey Planner supports point-to-point/multi-leg planning, but is a licensed, cost-recovery SOAP feed; its self-service transition is still described as in progress in current National Rail documentation. This app does not claim to provide that planner.

Trains `1.5.0` declares only `iolocal.listen` and starts it only after the user presses the explicit **Voice search** menu item. Lens may transcribe nearby speech while listening; use it in a suitable setting. Speech is not automatically saved; a user can intentionally save the active search as a favourite. The user-reported installed Lens build is `392923`; the supplied changelog identifies the Lens release as `1.0 (202612302023)` and says it brings io-local firmware `261231.0412`. These are separate identifiers. The upstream hosted-app guide and `where-am-i` example document the speech event flow and permission behavior, while its build table still says **Next build**. This mismatch is unresolved, and voice permission behavior has not been verified on Lens or physical glasses. iPhone keyboard Dictation remains an alternative.

Location, compass heading, and head movement do not improve a station/route board, so Trains does not request those permissions. Continuous location or motion would add privacy and battery costs without helping the search. Head movement is not used to select or confirm anything.

Emulator responses are synthetic. Live access, route semantics, Lens authorization, iPhone Dictation, Crown input and display timing still need checking in Lens and on physical glasses.

## Checks

```powershell
node --check apps/trains/main.js
node --test apps/trains/trains.test.mjs
node tools/pack-rpk.mjs apps/trains "Latest RPK's Developed (Current Versions)/Trains/trains-1.5.0.rpk"
```
