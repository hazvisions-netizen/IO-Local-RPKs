"use strict";

const AIRPORTS = [
  { code: "LHR", name: "Heathrow" }, { code: "LGW", name: "Gatwick" },
  { code: "MCO", name: "Orlando" }, { code: "MIA", name: "Miami" },
  { code: "FLL", name: "Fort Lauderdale" }, { code: "TPA", name: "Tampa" },
  { code: "JFK", name: "New York JFK" }, { code: "LGA", name: "New York LaGuardia" },
  { code: "EWR", name: "Newark" },
];
const S = { airport: "", airportName: "", overrideAirport: "", flights: [], matches: [], page: "board", selected: 0, menuIndex: 0, message: "Setting up departures", busy: false, updatedAt: "", previewOnly: false, resolvedQuery: "" };
let refreshTimer;

function config() {
  const missing = iolocal.settings.missing || [];
  if (missing.length) return { error: `Complete Lens setup: ${missing.join(", ")}` };
  const airport = String(iolocal.settings.get("airport") || "").trim();
  const apiKey = String(iolocal.settings.get("apiKey") || "").trim();
  const seconds = Number(iolocal.settings.get("refreshSeconds") || 300);
  if (airport.length < 2 || airport.length > 64) return { error: "Enter an airport name, city, or three-letter IATA code in Lens setup" };
  if (!apiKey) return { error: "Add an Aviationstack API key in Lens setup" };
  if (!Number.isFinite(seconds) || seconds < 60 || seconds > 600) return { error: "Set refresh between 60 and 600 seconds" };
  if (!iolocal.fetch) return { error: "Allow api.aviationstack.com for this app in Lens" };
  return { airport, apiKey, seconds };
}

function formatTime(value) {
  const raw = String(value || "");
  const match = raw.match(/(?:T| )(\d{2}:\d{2})/);
  return match ? match[1] : /^\d{2}:\d{2}/.test(raw) ? raw.slice(0, 5) : "--:--";
}

function clean(value, fallback = "—") {
  const result = String(value || "").replace(/[\r\n\t]/g, " ").trim();
  return result ? result.slice(0, 30) : fallback;
}

function flightRows(data) {
  if (!Array.isArray(data)) return [];
  return data.filter((flight) => flight && flight.type !== "arrival").map((flight) => {
    const departure = flight.departure || {};
    const arrival = flight.arrival || {};
    const flightNo = flight.flight?.iataNumber || flight.flight?.icaoNumber || flight.flight?.number;
    const destination = arrival.iataCode || arrival.icaoCode || arrival.airport;
    const status = flight.status || flight.flight_status || "Status unavailable";
    const details = [departure.terminal ? `T${departure.terminal}` : "", departure.gate ? `G ${departure.gate}` : ""].filter(Boolean).join("  ");
    return { flight: clean(flightNo, "Flight —"), destination: clean(destination, "Destination —"), time: formatTime(departure.scheduledTime || departure.scheduled), status: clean(status), details };
  }).sort((a, b) => a.time.localeCompare(b.time));
}

function endpoint(settings) {
  const query = new URLSearchParams({ access_key: settings.apiKey, iataCode: settings.airport, type: "departure" });
  return `https://api.aviationstack.com/v1/timetable?${query}`;
}

function airportSearchEndpoint(settings) {
  const query = new URLSearchParams({ access_key: settings.apiKey, search: settings.airport, limit: "10" });
  return `https://api.aviationstack.com/v1/airports?${query}`;
}

function airportCodeOf(airport) {
  return String(airport?.iata_code || airport?.iataCode || "").trim().toUpperCase();
}

function airportLabel(airport) {
  const name = airport?.airport_name || airport?.airportName || "Airport";
  const city = airport?.city_name || airport?.cityName;
  const country = airport?.country_name || airport?.countryName;
  return [name, city, country].filter(Boolean).join(" · ").slice(0, 56);
}

async function getJson(url) {
  const response = await iolocal.fetch(url, { method: "GET", headers: { Accept: "application/json" } });
  let body;
  try { body = await response.json(); } catch { throw new Error("Aviationstack returned unreadable data"); }
  if (!response.ok || body?.error) {
    const code = body?.error?.code;
    const providerMessage = body?.error?.message;
    if (code === "function_access_restricted") throw new Error("This Aviationstack plan does not include this endpoint");
    if (response.status === 401 || response.status === 403) throw new Error("API key rejected or plan access denied; check Aviationstack plan");
    throw new Error(clean(providerMessage, `Aviationstack HTTP ${response.status}`));
  }
  return body;
}

async function resolveAirport(settings) {
  const query = settings.airport.trim();
  if (/^[A-Za-z]{3}$/.test(query)) return { code: query.toUpperCase(), name: "" };
  if (S.resolvedQuery.toLowerCase() === query.toLowerCase() && S.airport) return { code: S.airport, name: S.airportName };
  const body = await getJson(airportSearchEndpoint(settings));
  const matches = (Array.isArray(body?.data) ? body.data : [])
    .filter((airport) => /^[A-Z]{3}$/.test(airportCodeOf(airport)))
    .map((airport) => ({ code: airportCodeOf(airport), label: airportLabel(airport), name: String(airport?.airport_name || airport?.airportName || "") }))
    .filter((airport, index, items) => items.findIndex((other) => other.code === airport.code) === index)
    .slice(0, 10);
  if (!matches.length) throw new Error("No airport match. Try its full name, city, or IATA code");
  if (matches.length > 1) {
    S.matches = matches;
    S.selected = 0;
    S.page = "choose-airport";
    S.message = "Choose the matching airport";
    draw();
    return null;
  }
  S.resolvedQuery = query;
  S.airportName = matches[0].name;
  return { code: matches[0].code, name: matches[0].name };
}

async function refresh() {
  if (S.busy || S.page === "airport-menu") return;
  const settings = config();
  if (settings.error) { S.message = settings.error; draw(); return; }
  S.busy = true;
  S.message = `Loading ${settings.airport} departures`;
  draw();
  try {
    const airport = await resolveAirport({ ...settings, airport: S.overrideAirport || settings.airport });
    if (!airport) return;
    S.airport = airport.code;
    S.airportName = airport.name || S.airportName;
    S.page = "board";
    const body = await getJson(endpoint({ ...settings, airport: S.airport }));
    S.flights = flightRows(body?.data);
    S.previewOnly = body?.previewOnly === true;
    S.selected = Math.min(S.selected, Math.max(0, S.flights.length - 1));
    S.updatedAt = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    S.message = S.flights.length ? `${S.flights.length} departures - Updated ${S.updatedAt}` : `No departures returned - Updated ${S.updatedAt}`;
  } catch (error) {
    S.message = String(error?.message || "Could not load departures").slice(0, 58);
  } finally {
    S.busy = false;
    draw();
  }
}

function draw() {
  iolocal.draw((c) => {
    if (S.page === "airport-menu") {
      c.text("CHOOSE AIRPORT", 18, 20, { size: 22, tone: "peak" });
      const first = Math.max(0, Math.min(S.menuIndex - 2, AIRPORTS.length - 4));
      AIRPORTS.slice(first, first + 4).forEach((airport, index) => {
        const position = first + index, y = 65 + index * 34, selected = position === S.menuIndex;
        if (selected) c.brackets(14, y - 13, 512, 29, { tone: "trace" });
        c.text(`${airport.code}  ${airport.name}`, 26, y, { size: 18, tone: selected ? "text" : "quiet" });
      });
      c.text("Turn Crown to choose - press to switch", 270, 207, { size: 14, align: "center", tone: "quiet" });
      return;
    }
    c.text(`${S.airport || "AIRPORT"}  DEPARTURES`, 18, 18, { size: 22, tone: "peak" });
    if (S.previewOnly) c.text("SYNTHETIC DEMO / NOT LIVE", 522, 19, { size: 12, align: "right", tone: "quiet" });
    if (S.page === "choose-airport") {
      c.text("CHOOSE AIRPORT", 22, 49, { size: 15, tone: "quiet" });
      const first = Math.max(0, Math.min(S.selected - 2, S.matches.length - 4));
      S.matches.slice(first, first + 4).forEach((airport, index) => {
        const position = first + index, y = 78 + index * 30, selected = position === S.selected;
        if (selected) c.brackets(14, y - 12, 512, 27, { tone: "trace" });
        c.text(`${airport.code}  ${airport.label}`.slice(0, 54), 24, y, { size: 16, tone: selected ? "text" : "quiet" });
      });
      c.text("Turn to choose - press to open board", 270, 207, { size: 14, align: "center", tone: "quiet" });
      return;
    }
    c.text("FLIGHT", 22, 43, { size: 14, tone: "quiet" });
    c.text("DESTINATION", 146, 43, { size: 14, tone: "quiet" });
    c.text("TIME", 396, 43, { size: 14, tone: "quiet" });
    c.line(18, 55, 522, 55, { tone: "trace" });
    if (!S.flights.length) {
      c.text(S.message.slice(0, 48), 270, 104, { size: 18, align: "center", tone: "text" });
      c.text("Press Crown to change airport", 270, 139, { size: 15, align: "center", tone: "quiet" });
    } else {
      const first = Math.max(0, Math.min(S.selected - 2, S.flights.length - 4));
      const visible = S.flights.slice(first, first + 4);
      visible.forEach((flight, index) => {
        const y = 75 + index * 31;
        const selected = first + index === S.selected;
        if (selected) c.brackets(14, y - 11, 512, 29, { tone: "trace" });
        c.text(flight.flight.slice(0, 13), 24, y, { size: 17, tone: selected ? "text" : "quiet" });
        c.text(flight.destination.slice(0, 23), 146, y, { size: 17, tone: selected ? "text" : "quiet" });
        c.text(flight.time, 406, y, { size: 17, tone: "peak" });
        const status = `${flight.status}${flight.details ? ` | ${flight.details}` : ""}`;
        c.text(status.slice(0, 58), 146, y + 15, { size: 13, tone: selected ? "peak" : "quiet" });
      });
      c.text(`${S.selected + 1}/${S.flights.length} - turn to scroll - press for airports`, 270, 207, { size: 14, align: "center", tone: "quiet" });
    }
    if (!S.flights.length) c.text(S.message.slice(0, 56), 270, 190, { size: 13, align: "center", tone: "quiet" });
  });
}

function schedule() {
  clearInterval(refreshTimer);
  const settings = config();
  if (!settings.error) refreshTimer = setInterval(refresh, settings.seconds * 1000);
}

iolocal.on("turn", (steps) => {
  if (S.page === "airport-menu") {
    S.menuIndex = (S.menuIndex + Number(steps || 0) + AIRPORTS.length) % AIRPORTS.length;
    draw();
    return;
  }
  if (S.page === "choose-airport" && S.matches.length) {
    S.selected = (S.selected + Number(steps || 0) + S.matches.length) % S.matches.length;
    draw();
    return;
  }
  if (!S.flights.length) return;
  S.selected = (S.selected + Number(steps || 0) + S.flights.length) % S.flights.length;
  draw();
});
iolocal.on("press", () => {
  if (S.page === "airport-menu") {
    const airport = AIRPORTS[S.menuIndex];
    S.overrideAirport = airport.code;
    S.airport = airport.code;
    S.airportName = airport.name;
    S.resolvedQuery = airport.code;
    S.selected = 0;
    S.flights = [];
    S.page = "board";
    refresh();
    return;
  }
  if (S.page === "choose-airport" && S.matches[S.selected]) {
    const airport = S.matches[S.selected];
    S.airport = airport.code;
    S.airportName = airport.name;
    S.overrideAirport = airport.code;
    S.resolvedQuery = String(iolocal.settings.get("airport") || "").trim();
    S.page = "board";
    S.matches = [];
    refresh();
    return;
  }
  S.menuIndex = Math.max(0, AIRPORTS.findIndex((airport) => airport.code === S.airport));
  S.page = "airport-menu";
  draw();
});
iolocal.on("settings", () => { S.flights = []; S.matches = []; S.selected = 0; S.menuIndex = 0; S.airport = ""; S.airportName = ""; S.overrideAirport = ""; S.resolvedQuery = ""; S.page = "board"; schedule(); refresh(); });
iolocal.on("resume", () => { schedule(); refresh(); });
iolocal.on("stop", () => clearInterval(refreshTimer));

const initial = config();
if (!initial.error) S.airport = initial.airport;
schedule();
refresh();
