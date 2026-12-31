"use strict";

const AIRPORTS = [
  { code: "LHR", name: "Heathrow", lat: 51.4700, lon: -0.4543 }, { code: "LGW", name: "Gatwick", lat: 51.1537, lon: -0.1821 },
  { code: "MCO", name: "Orlando", lat: 28.4312, lon: -81.3081 }, { code: "MIA", name: "Miami", lat: 25.7959, lon: -80.2870 },
  { code: "FLL", name: "Fort Lauderdale", lat: 26.0742, lon: -80.1506 }, { code: "TPA", name: "Tampa", lat: 27.9755, lon: -82.5332 },
  { code: "JFK", name: "New York JFK", lat: 40.6413, lon: -73.7781 }, { code: "LGA", name: "New York LaGuardia", lat: 40.7769, lon: -73.8740 },
  { code: "EWR", name: "Newark", lat: 40.6895, lon: -74.1745 },
];
const AIRPORT_PICK_ITEMS = AIRPORTS.map(({ code, name }) => ({ value: code, label: name, detail: code }));
const S = { airport: "", airportName: "", overrideAirport: "", flights: [], matches: [], page: "board", selected: 0, menuIndex: 0, message: "Setting up departures", notice: "", busy: false, refreshQueued: false, updatedAt: "", previewOnly: false, resolvedQuery: "", source: "aviationstack", speedKmh: null };
const MENU_ITEMS = ["Choose airport", "Voice search", "Find nearest airport", "Back"];
let refreshTimer;
let finishListening;
let airportiaSession = "";
let airportiaInitialized = false;
let airportiaRequestId = 1;

iolocal.on("listen", (event) => {
  if (!finishListening) return;
  if (event?.problem) finishListening(new Error(String(event.problem)));
  else if (typeof event?.text === "string") finishListening(null, event.text.trim());
});

function distanceKm(a, b) {
  const rad = (degrees) => degrees * Math.PI / 180;
  const dLat = rad(b.lat - a.latitude), dLon = rad(b.lon - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

async function voiceSearch() {
  if (typeof iolocal.listen?.start !== "function" || typeof iolocal.listen?.stop !== "function") { S.message = "Speech search unavailable"; draw(); return; }
  S.page = "board"; S.notice = "Listening - say an airport, then wait"; draw();
  let timeout;
  try {
    const transcript = new Promise((resolve, reject) => {
      finishListening = (error, text) => { finishListening = null; clearTimeout(timeout); error ? reject(error) : resolve(text); };
      timeout = setTimeout(() => finishListening?.(new Error("Speech timed out")), 20000);
    });
    await iolocal.listen.start();
    const query = await transcript;
    if (!query) { S.notice = "No airport recognised - try again"; return; }
    S.overrideAirport = query; S.resolvedQuery = ""; S.flights = []; S.page = "board";
    await refresh();
  } catch (error) {
    const detail = String(error?.message || "").toLowerCase();
    S.notice = detail.includes("timed out") ? "No speech heard - try again" : detail.includes("denied") ? "Speech permission denied" : "Speech unavailable";
  }
  finally { finishListening = null; clearTimeout(timeout); try { await iolocal.listen.stop(); } catch {} draw(); }
}

async function findNearestAirport() {
  if (typeof iolocal.location?.get !== "function") { S.notice = "Location unavailable"; draw(); return; }
  S.notice = "Getting one location fix"; draw();
  try {
    const fix = await iolocal.location.get();
    if (!Number.isFinite(fix?.latitude) || !Number.isFinite(fix?.longitude)) throw new Error("Location unavailable");
    const nearest = AIRPORTS.map((airport) => ({ airport, km: distanceKm(fix, airport) })).sort((a, b) => a.km - b.km)[0];
    S.overrideAirport = nearest.airport.code; S.airport = nearest.airport.code; S.airportName = nearest.airport.name;
    S.resolvedQuery = nearest.airport.code; S.speedKmh = Number.isFinite(fix.speed) && fix.speed >= 0 ? Math.round(fix.speed * 3.6) : null;
    S.message = `${nearest.airport.name} is nearest (${Math.round(nearest.km)} km)`;
    await refresh();
  } catch { S.notice = "Location unavailable or permission denied"; }
  finally { draw(); }
}

function selectedAirport() {
  const picked = iolocal.settings.get("airportPicker");
  return Array.isArray(picked) ? String(picked[0] || "").trim() : String(picked || "").trim();
}

function config() {
  const missing = iolocal.settings.missing || [];
  const airport = String(iolocal.settings.get("airport") || "").trim() || selectedAirport();
  const source = String(iolocal.settings.get("source") || "aviationstack").trim();
  const apiKey = String(iolocal.settings.get("apiKey") || "").trim();
  const seconds = Number(iolocal.settings.get("refreshSeconds") || 300);
  if (missing.length) return { error: `Complete Lens setup: ${missing.join(", ")}` };
  if (!new Set(["aviationstack", "airportia", "api-anything"]).has(source)) return { error: "Choose a supported departure data source in Lens setup" };
  if (airport.length < 2 || airport.length > 64) return { error: "Enter an airport name, city, or three-letter IATA code in Lens setup" };
  if (!Number.isFinite(seconds) || seconds < 60 || seconds > 600) return { error: "Set refresh between 60 and 600 seconds" };
  if (!iolocal.fetch) return { error: "Network requests are unavailable in this Lens session" };
  if (source === "aviationstack") {
    if (!apiKey) return { error: "Add an Aviationstack API key in Lens setup" };
    return { source, airport, apiKey, seconds };
  }
  if (source === "airportia") return { source, airport, seconds };
  const address = String(iolocal.settings.get("apiAnythingAddress") || "").trim();
  const token = String(iolocal.settings.get("apiAnythingToken") || "").trim();
  const site = String(iolocal.settings.get("apiAnythingSite") || "").trim();
  const operation = String(iolocal.settings.get("apiAnythingOperation") || "").trim();
  const airportArg = String(iolocal.settings.get("apiAnythingAirportArg") || "airport").trim();
  let base;
  try { base = new URL(address); } catch { return { error: "Enter the API Anything HTTPS address in Lens setup" }; }
  if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash) {
    return { error: "API Anything address must be an HTTPS URL without credentials or query parameters" };
  }
  if (!token) return { error: "Add the API Anything bearer token in Lens setup" };
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(site) || !/^[a-zA-Z0-9_-]{1,64}$/.test(operation)) {
    return { error: "Set a valid API Anything site ID and read operation" };
  }
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(airportArg)) return { error: "Set a valid API Anything airport argument name" };
  return { source, airport, seconds, address, token, site, operation, airportArg, base };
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

function field(record, names) {
  const wanted = new Set(names.map((name) => name.toLowerCase().replace(/[^a-z0-9]/g, "")));
  for (const name of names) {
    const value = record?.[name];
    if (typeof value === "string" || typeof value === "number") {
      const result = String(value).trim();
      if (result) return result;
    }
  }
  for (const [name, value] of Object.entries(record || {})) {
    if (!wanted.has(name.toLowerCase().replace(/[^a-z0-9]/g, ""))) continue;
    if (typeof value === "string" || typeof value === "number") {
      const result = String(value).trim();
      if (result) return result;
    }
  }
  return "";
}

function flightRows(data) {
  if (!Array.isArray(data)) return [];
  return data.filter((flight) => flight && flight.type !== "arrival").map((flight) => {
    const departure = flight.departure || {};
    const arrival = flight.arrival || {};
    const flightNo = flight.flight?.iataNumber || flight.flight?.icaoNumber || flight.flight?.number || field(flight, ["flightNumber", "flight_number", "flightNo", "flight_no", "flight", "number"]);
    const destination = arrival.iataCode || arrival.icaoCode || arrival.airport || field(flight, ["destination", "destinationName", "destination_name", "departingTo", "departing_to", "city", "to"]);
    const status = flight.status || flight.flight_status || field(flight, ["flightStatus", "flight_status", "statusText", "status_text"]) || "Status unavailable";
    const terminal = departure.terminal || field(flight, ["terminal", "departureTerminal", "departure_terminal"]);
    const gate = departure.gate || field(flight, ["gate", "departureGate", "departure_gate"]);
    const scheduled = departure.scheduledTime || departure.scheduled || field(flight, ["scheduledTime", "scheduled_time", "scheduled", "departureTime", "departure_time", "time"]);
    const details = [terminal ? `T${terminal}` : "", gate ? `G ${gate}` : ""].filter(Boolean).join("  ");
    return { flight: clean(flightNo, "Flight -"), destination: clean(destination, "Destination -"), time: formatTime(scheduled), status: clean(status), details };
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

async function getJson(url, options = {}) {
  const response = await iolocal.fetch(url, {
    method: options.method || "GET",
    headers: { Accept: "application/json", ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}), ...(options.body ? { "Content-Type": "application/json" } : {}) },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  let body;
  const provider = options.provider || "Aviationstack";
  try { body = await response.json(); } catch { throw new Error(`${provider} returned unreadable data`); }
  if (!response.ok || body?.error) {
    const code = body?.error?.code;
    const providerMessage = body?.error?.message;
    if (code === "function_access_restricted") throw new Error("This Aviationstack plan does not include this endpoint");
    if (response.status === 401 || response.status === 403) throw new Error(`${provider} credentials or access were rejected`);
    throw new Error(clean(providerMessage || body?.reason, `${provider} HTTP ${response.status}`));
  }
  if (provider === "API Anything" && body?.ok === false) throw new Error(clean(body.reason || body.error, "API Anything read failed"));
  return body;
}

function mcpPayload(raw) {
  const text = String(raw || "");
  let payload;
  if (text.trimStart().startsWith("data:")) {
    const data = text.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).filter(Boolean).at(-1);
    payload = data ? JSON.parse(data) : {};
  } else payload = JSON.parse(text);
  if (payload.error) throw new Error(clean(payload.error.message, "Airportia request failed"));
  const result = payload.result || payload;
  if (result.isError) throw new Error("Airportia could not return this board");
  const structured = result.structuredContent || result.data;
  if (structured) return structured;
  const content = Array.isArray(result.content) ? result.content.find((item) => item.type === "text")?.text : "";
  if (!content) return result;
  try { return JSON.parse(content); } catch { return { text: content }; }
}

async function airportiaBoard(airport, allowSessionRestart = true) {
  const endpoint = "https://www.airportia.com/mcp";
  const headers = { Accept: "application/json, text/event-stream", "Content-Type": "application/json", "MCP-Protocol-Version": "2025-03-26" };
  if (!airportiaInitialized) {
    const init = await iolocal.fetch(endpoint, { method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "Flight Departures", version: "0.7.1" } } }) });
    if (!init.ok) throw new Error(`Airportia connection failed (${init.status})`);
    mcpPayload(await init.text());
    const session = init.headers?.get?.("mcp-session-id") || "";
    const initialized = await iolocal.fetch(endpoint, {
      method: "POST",
      headers: { ...headers, ...(session ? { "Mcp-Session-Id": session } : {}) },
      body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    });
    if (!initialized.ok) throw new Error(`Airportia setup failed (${initialized.status})`);
    airportiaSession = session;
    airportiaInitialized = true;
    airportiaRequestId = 1;
  }
  const callHeaders = { ...headers, ...(airportiaSession ? { "Mcp-Session-Id": airportiaSession } : {}) };
  const response = await iolocal.fetch(endpoint, { method: "POST", headers: callHeaders, body: JSON.stringify({ jsonrpc: "2.0", id: ++airportiaRequestId, method: "tools/call", params: { name: "airport_board", arguments: { airport, direction: "departures" } } }) });
  if (response.status === 404 && airportiaSession && allowSessionRestart) {
    airportiaSession = "";
    airportiaInitialized = false;
    return airportiaBoard(airport, false);
  }
  if (!response.ok) throw new Error(`Airportia board failed (${response.status})`);
  return mcpPayload(await response.text());
}

function airportiaRows(body) {
  const rows = body?.flights || body?.departures || body?.data || body?.results || [];
  if (Array.isArray(rows)) return rows.map((item) => ({
    type: "departure", flight: { iataNumber: item.flight_number || item.flightNumber || item.flight || item.number },
    departure: { scheduledTime: item.scheduled_time || item.scheduledTime || item.scheduled || item.time, terminal: item.terminal, gate: item.gate },
    arrival: { airport: item.destination || item.destination_name || item.to }, status: item.status || item.flight_status,
  }));
  return [];
}

function airportCode(query) {
  const value = String(query || "").trim();
  if (/^[A-Za-z]{3}$/.test(value)) return value.toUpperCase();
  const normalized = value.toLowerCase();
  const aliases = {
    LHR: ["london heathrow", "london heathrow airport"],
    LGW: ["london gatwick", "london gatwick airport"],
    MCO: ["orlando international", "orlando international airport"],
    MIA: ["miami international", "miami international airport"],
    FLL: ["fort lauderdale hollywood international", "fort lauderdale hollywood international airport"],
    TPA: ["tampa international", "tampa international airport"],
    JFK: ["jfk airport"], LGA: ["laguardia airport"], EWR: ["newark airport"],
  };
  return AIRPORTS.find((airport) => airport.name.toLowerCase() === normalized || `${airport.name} airport`.toLowerCase() === normalized || (aliases[airport.code] || []).includes(normalized))?.code || "";
}

function apiAnythingEndpoint(settings) {
  const base = new URL(settings.address);
  const prefix = base.pathname.replace(/\/+$/, "");
  base.pathname = `${prefix}/v1/call/${encodeURIComponent(settings.site)}/${encodeURIComponent(settings.operation)}`;
  return base.href;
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
  if (S.page === "airport-menu") return;
  if (S.busy) { S.refreshQueued = true; return; }
  const settings = config();
  if (settings.error) { S.message = settings.error; draw(); return; }
  S.busy = true;
  S.message = `Loading ${settings.airport} departures`;
  S.source = settings.source;
  draw();
  try {
    if (settings.source === "api-anything") {
      const selected = S.overrideAirport || settings.airport;
      const code = airportCode(selected);
      if (!code) throw new Error("API Anything needs an IATA code or one of the listed airport names");
      S.airport = code;
      S.airportName = AIRPORTS.find((item) => item.code === code)?.name || S.airportName;
    } else if (settings.source === "airportia") {
      const selected = S.overrideAirport || settings.airport;
      const code = airportCode(selected);
      S.airport = code || selected;
      S.airportName = AIRPORTS.find((item) => item.code === code)?.name || selected;
    } else {
      const airport = await resolveAirport({ ...settings, airport: S.overrideAirport || settings.airport });
      if (!airport) return;
      S.airport = airport.code;
      S.airportName = airport.name || S.airportName;
    }
    S.page = "board";
    const body = settings.source === "api-anything"
      ? await getJson(apiAnythingEndpoint(settings), { method: "POST", token: settings.token, body: { args: { [settings.airportArg]: S.airport } }, provider: "API Anything" })
      : settings.source === "airportia" ? await airportiaBoard(S.airportName || S.airport)
      : await getJson(endpoint({ ...settings, airport: S.airport }));
    S.flights = settings.source === "airportia" ? flightRows(airportiaRows(body)) : flightRows(Array.isArray(body?.data) ? body.data : body?.data?.rows || body?.data?.results || []);
    S.previewOnly = body?.previewOnly === true;
    S.selected = Math.min(S.selected, Math.max(0, S.flights.length - 1));
    S.updatedAt = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    S.message = S.flights.length ? `${S.flights.length} departures - Updated ${S.updatedAt}` : `No departures returned - Updated ${S.updatedAt}`;
    S.notice = "";
  } catch (error) {
    S.message = String(error?.message || "Could not load departures").slice(0, 58);
    S.notice = S.message;
  } finally {
    S.busy = false;
    draw();
    if (S.refreshQueued) {
      S.refreshQueued = false;
      await refresh();
    }
  }
}

function draw() {
  iolocal.draw((c) => {
    if (S.page === "airport-menu") {
      c.text("AIRPORT OPTIONS", 18, 20, { size: 22, tone: "peak" });
      if (S.menuIndex < MENU_ITEMS.length) {
        MENU_ITEMS.forEach((item, index) => {
          const y = 58 + index * 34, selected = index === S.menuIndex;
          if (selected) c.brackets(14, y - 13, 512, 29, { tone: "trace" });
          c.text(item, 26, y, { size: 18, tone: selected ? "text" : "quiet" });
        });
        c.text("Press to choose - location is one-time", 270, 207, { size: 14, align: "center", tone: "quiet" });
        return;
      }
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
    else c.text(S.source === "api-anything" ? "API ANYTHING" : S.source === "airportia" ? "AIRPORTIA / NEAR-NOW" : "AVIATIONSTACK", 522, 19, { size: 12, align: "right", tone: "quiet" });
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
    if (S.speedKmh !== null) c.text(`${S.speedKmh} km/h`, 522, 35, { size: 13, align: "right", tone: "quiet" });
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
      c.text(S.notice || `${S.selected + 1}/${S.flights.length} - turn to scroll - press for airports`, 270, 207, { size: 14, align: "center", tone: S.notice ? "peak" : "quiet" });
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
    S.menuIndex = (S.menuIndex + Number(steps || 0) + MENU_ITEMS.length + AIRPORTS.length) % (MENU_ITEMS.length + AIRPORTS.length);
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
iolocal.on("offer", (key) => {
  if (key !== "airportPicker") return "No airport list for this setting";
  iolocal.settings.offer("airportPicker", AIRPORT_PICK_ITEMS);
  if (typeof iolocal.settings.status === "function") {
    iolocal.settings.status("airports", { text: `${AIRPORT_PICK_ITEMS.length} airports ready`, tone: "ok" });
  }
  return `${AIRPORT_PICK_ITEMS.length} common airports`;
});
iolocal.on("press", () => {
  if (S.page === "airport-menu") {
    if (S.menuIndex === 0) { S.page = "airport-menu"; S.menuIndex = MENU_ITEMS.length; draw(); return; }
    if (S.menuIndex === 1) { S.page = "board"; return voiceSearch(); }
    if (S.menuIndex === 2) { S.page = "board"; return findNearestAirport(); }
    if (S.menuIndex === 3) { S.page = "board"; draw(); return; }
    const airport = AIRPORTS[S.menuIndex - MENU_ITEMS.length];
    if (!airport) { S.page = "board"; draw(); return; }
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
  S.menuIndex = 0;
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
