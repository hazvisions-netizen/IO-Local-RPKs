"use strict";

// Common National Rail stations for name search. Any other Darwin station can
// be selected by entering its three-letter CRS code in the iPhone search field.
const STATIONS = [
  ["ABZ", "Aberdeen"], ["CBG", "Cambridge"], ["CDF", "Cardiff Central"], ["CLJ", "Clapham Junction"],
  ["EUS", "London Euston"], ["KGX", "London Kings Cross"], ["LST", "London Liverpool Street"],
  ["LBG", "London Bridge"], ["MYB", "London Marylebone"], ["PAD", "London Paddington"],
  ["STP", "London St Pancras International"], ["VIC", "London Victoria"], ["WAT", "London Waterloo"],
  ["MAN", "Manchester Piccadilly"], ["NCL", "Newcastle"], ["NOT", "Nottingham"], ["OXF", "Oxford"],
  ["RDG", "Reading"], ["SHF", "Sheffield"], ["SKG", "Shanklin"], ["SRA", "Stratford (London)"],
  ["SFA", "Stratford International"], ["SAV", "Stratford-upon-Avon"], ["STY", "Stratford-upon-Avon Parkway"], ["WAT", "Waterloo"], ["YRK", "York"], ["LIV", "Liverpool Lime Street"],
  ["BHM", "Birmingham New Street"], ["EDB", "Edinburgh"], ["GLC", "Glasgow Central"], ["BRI", "Bristol Temple Meads"],
  ["SOT", "Stoke-on-Trent"], ["SOU", "Southampton Central"], ["EXD", "Exeter St Davids"], ["IPS", "Ipswich"],
  ["CHM", "Chelmsford"], ["SNF", "Shenfield"], ["HWN", "Harlow Town"], ["HFD", "Hereford"], ["LEI", "Leicester"],
  ["DON", "Doncaster"], ["DUR", "Durham"], ["CAR", "Carlisle"], ["PER", "Perth"], ["INV", "Inverness"],
  ["SWI", "Swindon"], ["WOR", "Worcester Foregate Street"], ["BTH", "Bath Spa"], ["FAL", "Falmouth Docks"],
  ["HGS", "Hastings"], ["MKT", "Market Harborough"], ["NRW", "Norwich"], ["PBO", "Peterborough"],
  ["SWA", "Swansea"], ["TRU", "Truro"], ["WOK", "Woking"], ["YEO", "Yeovil Junction"],
];
const S = { rows: [], mode: "board", station: null, destination: null, cursor: 0, message: "Starting trains", loading: false, updated: "", matches: [], matchRole: "origin", overrides: {}, menu: [], previewOnly: false, activeQuery: "", provider: "darwin", lastBackTurn: 0 };
const BACK_TURN_WINDOW_MS = 650;
const MENU_ITEMS = ["Refresh", "Voice search", "Change origin", "Save current search", "Favourites", "Back"];
let refreshTimer;

let listening = false, listenUnavailable = false;
function stopListening() {
  try {
    const result = iolocal.listen?.stop?.();
    if (result && typeof result.catch === "function") result.catch(() => {});
  } catch {}
}
function voiceSearch() {
  if (listenUnavailable || typeof iolocal.listen?.start !== "function" || typeof iolocal.on !== "function") {
    S.message = "Speech search unavailable in this Lens session"; S.mode = "board"; draw(); return;
  }
  if (listening) return;
  listening = true;
  S.message = "Listening: say a station or route"; S.mode = "board"; draw();
  try {
    const result = iolocal.listen.start();
    if (result && typeof result.catch === "function") result.catch(() => {
      listening = false; S.message = "Speech unavailable or permission denied"; draw();
    });
  } catch {
    listening = false; S.message = "Speech unavailable or permission denied"; draw();
  }
}

try { iolocal.on("listen", (event) => {
  if (!listening) return;
  if (event?.problem) {
    listening = false; S.message = "Speech unavailable or permission denied";
    stopListening();
    draw(); return;
  }
  const query = String(event?.text || "").trim();
  if (!query) return;
  S.message = event?.final ? "Search recognised" : "Hearing search…";
  draw();
  if (!event?.final) return;
  listening = false;
  stopListening();
  S.activeQuery = query.slice(0, 100); S.overrides = {}; S.cursor = 0;
  void getBoard();
}); } catch { listenUnavailable = true; }

function settings() {
  const typedQuery = String(iolocal.settings.get("search") || "").trim();
  const origin = String(iolocal.settings.get("originStation") || "").trim().toUpperCase();
  const destination = String(iolocal.settings.get("destinationStation") || "").trim().toUpperCase();
  const query = typedQuery || (origin && destination ? `trains from ${origin} to ${destination}` : origin);
  const token = String(iolocal.settings.get("darwinToken") || "").trim();
  const provider = String(iolocal.settings.get("provider") || "darwin").trim().toLowerCase();
  const seconds = Number(iolocal.settings.get("refreshSeconds") || 120);
  if (!["darwin", "transitous"].includes(provider)) return { error: "Choose a supported train data source" };
  if (destination && !origin && !typedQuery) return { error: "Choose an origin station as well" };
  if (!query) return { error: "Choose a station or enter a search in Lens setup" };
  if (provider === "darwin" && !token) return { error: "Add your Darwin token in Lens setup or choose Transitous" };
  if (!Number.isFinite(seconds) || seconds < 60 || seconds > 600) return { error: "Set refresh between 60 and 600 seconds" };
  if (!iolocal.fetch) return { error: "Network requests are unavailable in this Lens session" };
  return { query, token, seconds, provider };
}

function normalized(value) { return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
function stationMatches(input) {
  const q = normalized(input);
  if (/^[a-z]{3}$/i.test(String(input).trim())) return [{ code: String(input).trim().toUpperCase(), name: String(input).trim().toUpperCase() }];
  return STATIONS.filter(([, name]) => normalized(name).includes(q) || q.includes(normalized(name)))
    .map(([code, name]) => ({ code, name })).filter((item, index, all) => all.findIndex((x) => x.code === item.code) === index);
}

function parseQuery(query) {
  const route = String(query).match(/^(?:trains?\s+)?from\s+(.+?)\s+to\s+(.+?)$/i);
  if (!route) return { kind: "station", from: query };
  return { kind: "route", from: route[1].trim(), to: route[2].trim() };
}

function offeredStations() {
  const seen = new Set();
  return STATIONS.filter(([code]) => {
    if (seen.has(code)) return false;
    seen.add(code);
    return true;
  }).map(([code, name]) => ({ value: code, label: name, detail: code, group: "Stations", icon: "navigation" }));
}

function offerStations() {
  if (typeof iolocal.settings.offer !== "function") throw new Error("Update Lens to use station choices");
  const items = offeredStations();
  iolocal.settings.offer("stations", items);
  if (typeof iolocal.settings.status === "function") iolocal.settings.status("search", { text: `${items.length} stations ready`, tone: "ok" });
  return `${items.length} stations ready`;
}

const TRANSITOUS_BASE = "https://api.transitous.org/api";
const TRANSITOUS_USER_AGENT = "Trains/1.6.1 (+https://github.com/hazvisions-netizen/IO-Local-RPKs)";
function transitousHeaders() { return { Accept: "application/json", "User-Agent": TRANSITOUS_USER_AGENT }; }
function transitousGeocodeUrl(query) {
  const q = new URLSearchParams({ text: query, type: "STOP", mode: "HIGH_SPEED_RAIL,LONG_DISTANCE,REGIONAL_FAST_RAIL,REGIONAL_RAIL,SUBURBAN", numResults: "8", language: "en" });
  return `${TRANSITOUS_BASE}/v1/geocode?${q}`;
}
function transitousStops(body) {
  const values = Array.isArray(body) ? body : body?.stops || body?.places || body?.locations || body?.features || [];
  return values.map((value) => {
    const item = value?.properties || value?.place || value;
    const id = item?.id || item?.stopId || item?.stop_id || value?.id;
    const name = item?.name || item?.label || item?.stopName || value?.name || value?.label;
    return id && name ? { id: String(id), code: String(item?.stopCode || item?.stop_code || ""), name: clean(name, 48) } : null;
  }).filter(Boolean);
}
async function resolveTransitous(input, role) {
  if (S.overrides[role]?.id) return S.overrides[role];
  const response = await iolocal.fetch(transitousGeocodeUrl(input), { method: "GET", headers: transitousHeaders() });
  if (!response.ok) throw new Error(`Transitous station search failed (${response.status})`);
  const stops = transitousStops(await response.json());
  if (!stops.length) throw new Error(`No Transitous stop found for ${clean(input, 24)}`);
  if (stops.length > 1) {
    S.matches = stops; S.matchRole = role; S.cursor = 0; S.mode = "choose";
    S.message = `Choose ${role}: ${clean(input, 24)}`; draw(); return null;
  }
  return stops[0];
}
function transitousBoardUrl(station, arrivals) {
  const q = new URLSearchParams({ stopId: station.id, n: "20", arriveBy: String(arrivals), realtimeMode: "REALTIME_ANNOTATION_ONLY", fetchStop: "true", withAlerts: "false" });
  return `${TRANSITOUS_BASE}/v6/stoptimes?${q}`;
}
function transitousRows(body, arrivals, destination) {
  const raw = Array.isArray(body?.stopTimes) ? body.stopTimes : [];
  return raw.filter((item) => {
    if (!destination) return true;
    const requested = normalized(destination.name);
    return (Array.isArray(item?.nextStops) ? item.nextStops : []).some((stop) => String(stop?.id || stop?.stopId || "") === destination.id || (normalized(stop?.name) && (normalized(stop?.name).includes(requested) || requested.includes(normalized(stop?.name)))));
  }).slice(0, 20).map((item) => {
    const place = item?.place || {};
    const scheduled = arrivals ? place.scheduledArrival : place.scheduledDeparture;
    const predicted = arrivals ? place.arrival : place.departure;
    const actual = item?.realTime === true;
    const cancelled = item?.cancelled === true || item?.tripCancelled === true;
    let status = cancelled ? "CANCELLED" : actual ? "LIVE" : "TIMETABLE";
    if (!cancelled && actual && scheduled && predicted && transitousTime(scheduled) !== transitousTime(predicted)) status = `LIVE ${transitousTime(predicted)}`;
    const endpoint = arrivals ? item?.tripFrom?.name : item?.headsign || item?.tripTo?.name;
    return { time: transitousTime(actual && predicted ? predicted : scheduled || predicted), place: clean(endpoint || "Service details unavailable"), status, platform: clean(place.platformCode || place.platform || "-", 8) };
  }).filter((item) => item.time !== "--:--");
}

async function testConnection() {
  const cfg = settings();
  if (cfg.error) throw new Error(cfg.error);
  if (cfg.provider === "transitous") {
    if (typeof iolocal.settings.status === "function") iolocal.settings.status("access", { text: "Checking Transitous", tone: "off" });
    try {
      const parsed = parseQuery(cfg.query);
      const response = await iolocal.fetch(transitousGeocodeUrl(parsed.from), { method: "GET", headers: transitousHeaders() });
      if (!response.ok) throw new Error(`Transitous returned HTTP ${response.status}`);
      if (!transitousStops(await response.json()).length) throw new Error(`No Transitous stop found for ${parsed.from}`);
      if (typeof iolocal.settings.status === "function") iolocal.settings.status("access", { text: "Transitous connected", tone: "ok" });
      return "Transitous connection successful";
    } catch (error) {
      const message = clean(error?.message || "Could not reach Transitous", 40);
      if (typeof iolocal.settings.status === "function") iolocal.settings.status("access", { text: message, tone: "warn" });
      throw new Error(message);
    }
  }
  if (typeof iolocal.settings.status === "function") iolocal.settings.status("access", { text: "Checking National Rail", tone: "off" });
  try {
    const parsed = parseQuery(cfg.query);
    const fromMatches = stationMatches(parsed.from);
    if (!fromMatches.length) throw new Error(`No local match for ${parsed.from}. Enter its 3-letter CRS code`);
    if (fromMatches.length > 1) throw new Error(`Choose a station for ${parsed.from} in Lens setup`);
    const from = fromMatches[0];
    let destination = null;
    if (parsed.kind === "route") {
      const toMatches = stationMatches(parsed.to);
      if (!toMatches.length) throw new Error(`No local match for ${parsed.to}. Enter its 3-letter CRS code`);
      if (toMatches.length > 1) throw new Error(`Choose a destination for ${parsed.to} in Lens setup`);
      destination = toMatches[0];
    }
    const url = destination ? boardUrl(from, destination) : arrivalsUrl(from);
    const response = await iolocal.fetch(url, { method: "GET", headers: { Accept: "application/json", Authorization: `Basic ${btoa(`${cfg.token}:`)}` } });
    if (response.status === 401 || response.status === 403) throw new Error("Darwin rejected the token");
    if (!response.ok) throw new Error(`National Rail returned HTTP ${response.status}`);
    await response.json();
    if (typeof iolocal.settings.status === "function") iolocal.settings.status("access", { text: "National Rail connected", tone: "ok" });
    return "National Rail connection successful";
  } catch (error) {
    const message = clean(error?.message || "Could not reach National Rail", 40);
    if (typeof iolocal.settings.status === "function") iolocal.settings.status("access", { text: message, tone: "warn" });
    throw new Error(message);
  }
}

function resolve(input, role) {
  if (S.overrides[role]) return S.overrides[role];
  const matches = stationMatches(input);
  if (!matches.length) throw new Error(`No local match for ${input}. Enter its 3-letter CRS code on iPhone`);
  if (matches.length > 1) {
    S.matches = matches.slice(0, 8); S.matchRole = role; S.cursor = 0; S.mode = "choose";
    S.message = `Choose ${role}: ${input}`; draw(); return null;
  }
  return matches[0];
}

function openOriginPicker() {
  S.matches = offeredStations().map(({ value: code, label: name }) => ({ code, name }));
  S.cursor = 0; S.mode = "origin"; S.lastBackTurn = 0; draw();
}

function boardUrl(station, destination) {
  const q = new URLSearchParams({ numRows: "30", timeOffset: "0", timeWindow: "120" });
  if (destination) { q.set("filterCrs", destination.code); q.set("filterType", "to"); }
  return `https://realtime.nationalrail.co.uk/LDBWS/api/20220120/GetDepBoardWithDetails/${encodeURIComponent(station.code)}?${q}`;
}
function arrivalsUrl(station) {
  return `https://realtime.nationalrail.co.uk/LDBWS/api/20220120/GetArrBoardWithDetails/${encodeURIComponent(station.code)}?numRows=30&timeOffset=0&timeWindow=120`;
}
function clean(value, limit = 30) { return String(value || "").replace(/[\r\n\t]/g, " ").trim().slice(0, limit); }
function time(value) { const m = String(value || "").match(/(?:T| )(\d{2}:\d{2})/); return m ? m[1] : /^\d{2}:\d{2}/.test(String(value || "")) ? String(value).slice(0, 5) : "--:--"; }
let transitousTimeFormatter, transitousTimeFormatterUnavailable = false;
function transitousTime(value) {
  if (/^\d{2}:\d{2}/.test(String(value || ""))) return time(value);
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "--:--";
  if (!transitousTimeFormatter && !transitousTimeFormatterUnavailable) {
    try { transitousTimeFormatter = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }); }
    catch { transitousTimeFormatterUnavailable = true; }
  }
  try { return transitousTimeFormatter ? transitousTimeFormatter.format(date) : time(value); }
  catch { return time(value); }
}
function serviceRows(board, arrivals = false) {
  const raw = board?.trainServices || board?.services || [];
  return raw.map((item) => {
    const origins = arrivals ? (item.currentOrigins || item.origin) : (item.destination || item.currentDestinations);
    const endpoint = Array.isArray(origins) ? origins.map((x) => x.locationName).filter(Boolean).join("/") : "";
    const scheduled = arrivals ? item.sta : item.std;
    const expected = arrivals ? (item.eta || item.ata) : (item.etd || item.atd);
    const actual = arrivals ? item.ata : item.atd;
    let status = item.isCancelled ? "CANCELLED" : actual ? (arrivals ? "Arrived" : "Departed") : "On time";
    if (!item.isCancelled && !actual && expected && expected !== "On time") {
      const expectedTime = time(expected);
      status = expectedTime === "--:--" ? clean(expected, 20) : expectedTime === time(scheduled) ? "On time" : `Due ${expectedTime}`;
    }
    return { time: time(scheduled), place: clean(endpoint || "Service details unavailable"), status, platform: clean(item.platform || "-", 8) };
  });
}

async function getBoard() {
  if (S.loading) return;
  const cfg = settings(); if (cfg.error) { S.message = cfg.error; draw(); return; }
  S.loading = true; S.provider = cfg.provider; S.message = cfg.provider === "transitous" ? "Loading Transitous timetable" : "Loading live National Rail board"; draw();
  try {
    const parsed = parseQuery(S.activeQuery || cfg.query);
    const from = cfg.provider === "transitous" ? await resolveTransitous(parsed.from, "origin") : resolve(parsed.from, "origin"); if (!from) return;
    const to = parsed.kind === "route" ? (cfg.provider === "transitous" ? await resolveTransitous(parsed.to, "destination") : resolve(parsed.to, "destination")) : null; if (parsed.kind === "route" && !to) return;
    S.station = from; S.destination = to; S.mode = parsed.kind;
    const arrivals = parsed.kind === "station";
    const url = cfg.provider === "transitous" ? transitousBoardUrl(from, arrivals) : (parsed.kind === "route" ? boardUrl(from, to) : arrivalsUrl(from));
    const options = cfg.provider === "transitous" ? { method: "GET", headers: transitousHeaders() } : { method: "GET", headers: { Accept: "application/json", Authorization: `Basic ${btoa(`${cfg.token}:`)}` } };
    const response = await iolocal.fetch(url, options);
    if (cfg.provider === "darwin" && (response.status === 401 || response.status === 403)) throw new Error("Darwin rejected the token. Check Lens setup and RDM subscription");
    if (cfg.provider === "transitous" && (response.status === 401 || response.status === 403)) throw new Error("Transitous access denied");
    if (!response.ok) throw new Error(`${cfg.provider === "transitous" ? "Transitous" : "National Rail"} request failed (${response.status})`);
    const body = await response.json();
    S.rows = cfg.provider === "transitous" ? transitousRows(body, arrivals, to) : serviceRows(body, arrivals);
    S.previewOnly = body?.previewOnly === true; S.cursor = Math.min(S.cursor, Math.max(0, S.rows.length - 1));
    S.updated = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    S.message = S.rows.length ? `${S.rows.length} trains - updated ${S.updated}` : (cfg.provider === "transitous" && to ? "No matching direct services" : "No services in the next 2 hours");
  } catch (error) { S.message = clean(error?.message || "Could not load the board", 58); }
  finally { S.loading = false; draw(); }
}

async function getFavourites() {
  try { const value = await iolocal.storage.get("favourites"); return Array.isArray(value) ? value : []; } catch { return []; }
}
async function saveFavourite() {
  const cfg = settings(); if (cfg.error) { S.message = cfg.error; draw(); return; }
  const query = S.activeQuery || cfg.query;
  const list = await getFavourites();
  if (!list.includes(query)) list.push(query);
  await iolocal.storage.set("favourites", list.slice(-12)); S.message = "Saved favourite on iPhone"; draw();
}
function draw() {
  iolocal.draw((c) => {
    c.text("TRAINS  /  GREAT BRITAIN", 16, 18, { size: 20, tone: "peak" });
    if (S.station && (S.mode === "station" || S.mode === "route")) {
      c.text(S.previewOnly ? "SYNTHETIC" : (S.provider === "transitous" ? "OPEN DATA" : "LIVE"), 435, 18, { size: 10, align: "right", tone: "quiet" });
      c.brackets(444, 6, 80, 23, { tone: S.cursor === -1 ? "peak" : "trace" });
      c.text("BACK", 484, 18, { size: 12, align: "center", tone: S.cursor === -1 ? "peak" : "quiet" });
    } else {
      c.text(S.previewOnly ? "SYNTHETIC PREVIEW" : (S.provider === "transitous" ? "TRANSITOUS" : "LIVE BOARD"), 524, 18, { size: 12, align: "right", tone: "quiet" });
    }
    if (S.mode === "choose" || S.mode === "origin") {
      c.text(S.mode === "origin" ? "CHOOSE A NEW ORIGIN" : S.message, 18, 46, { size: 16, tone: "text" });
      const start = Math.max(0, Math.min(S.cursor - 2, S.matches.length - 4));
      S.matches.slice(start, start + 4).forEach((item, i) => { const n = start + i, y = 78 + i * 30; if (n === S.cursor) c.brackets(12, y - 12, 512, 26, { tone: "trace" }); c.text(`${item.name}  ${item.code}`, 24, y, { size: 16, tone: n === S.cursor ? "text" : "quiet" }); });
      c.text(S.mode === "origin" ? "Turn Crown to select - press to confirm, back twice to menu" : "Turn Crown to choose - press to confirm", 270, 207, { size: 13, align: "center", tone: "quiet" }); return;
    }
    if (S.mode === "menu" || S.mode === "favourites") {
      const isFavourites = S.mode === "favourites";
      const items = S.menu || [];
      c.text(isFavourites ? "FAVOURITES" : "MENU", 18, 48, { size: 17, tone: "text" });
      if (isFavourites && !items.length) c.text("No saved searches yet", 270, 118, { size: 16, align: "center", tone: "quiet" });
      const start = Math.max(0, Math.min(S.cursor - 2, items.length - 4));
      items.slice(start, start + 4).forEach((item, index) => {
        const n = start + index, y = 82 + index * 27;
        if (n === S.cursor) c.brackets(12, y - 12, 512, 24, { tone: "trace" });
        c.text(String(item).slice(0, 48), 24, y, { size: 15, tone: n === S.cursor ? "text" : "quiet" });
      });
      c.text("Turn Crown back twice to return", 270, 207, { size: 13, align: "center", tone: "quiet" }); return;
    }
    const heading = S.station ? (S.destination ? `${S.station.name} - ${S.destination.name}` : `${S.station.name} ARRIVALS`) : "STATION OR ROUTE";
    c.text(heading.slice(0, 43), 16, 45, { size: 17, tone: "text" });
    c.text(S.message, 18, 64, { size: 12, tone: "quiet" });
    if (!S.rows.length) { c.text(S.loading ? "Please wait-" : "Set a search on iPhone - press to refresh", 270, 130, { size: 16, align: "center", tone: "quiet" }); }
    else {
      c.text(S.destination ? "TIME  TO" : "TIME  ORIGIN", 22, 80, { size: 12, tone: "quiet" });
      c.text("STATUS", 360, 80, { size: 12, tone: "quiet" }); c.text("PLAT", 518, 80, { size: 12, align: "right", tone: "quiet" });
      const first = Math.max(0, Math.min(S.cursor - 2, S.rows.length - 4));
      S.rows.slice(first, first + 4).forEach((row, index) => { const n = first + index, y = 102 + index * 24; if (n === S.cursor) c.brackets(12, y - 11, 512, 22, { tone: "trace" }); c.text(row.time, 22, y, { size: 16, tone: "peak" }); c.text(row.place.slice(0, 29), 76, y, { size: 15 }); c.text(row.status.slice(0, 20), 360, y, { size: 13 }); c.text(row.platform, 518, y, { size: 14, align: "right" }); });
    }
    c.text(listening ? "Listening for search - press Crown to stop" : S.cursor === -1 ? "Back selected - press Crown to choose another origin" : S.provider === "transitous" ? "Transitous + OSM · best effort · Crown up to Back/menu" : "Powered by National Rail Enquiries  |  Crown up to Back / press for menu", 270, 207, { size: 12, align: "center", tone: "quiet" });
  });
}

iolocal.on("turn", (event) => {
  const delta = Math.sign(Number(event?.delta || event || 0));
  if (delta < 0 && (S.mode === "menu" || S.mode === "favourites" || S.mode === "origin")) {
    const now = Date.now();
    if (now - S.lastBackTurn <= BACK_TURN_WINDOW_MS) {
      S.lastBackTurn = 0;
      if (S.mode === "favourites") { S.mode = "menu"; S.menu = [...MENU_ITEMS]; S.cursor = 4; }
      else if (S.mode === "origin") { S.mode = "menu"; S.menu = [...MENU_ITEMS]; S.cursor = 2; }
      else { S.mode = "board"; S.cursor = 0; }
      draw(); return;
    }
    S.lastBackTurn = now;
  } else {
    S.lastBackTurn = 0;
  }
  if (S.mode === "choose" || S.mode === "origin") S.cursor = (S.cursor + delta + S.matches.length) % S.matches.length;
  else if (S.mode === "menu" || S.mode === "favourites") { const list = S.menu || []; if (list.length) S.cursor = (S.cursor + delta + list.length) % list.length; }
  else if (S.station) {
    if (S.cursor === -1) { if (delta > 0) S.cursor = 0; }
    else if (delta < 0 && S.cursor === 0) S.cursor = -1;
    else S.cursor = Math.max(0, Math.min(Math.max(0, S.rows.length - 1), S.cursor + delta));
  }
  draw();
});
iolocal.on("press", async () => {
  if (listening) {
    listening = false; stopListening(); S.message = "Voice search cancelled"; draw(); return;
  }
  if (S.station && S.cursor === -1 && (S.mode === "station" || S.mode === "route")) { openOriginPicker(); return; }
  if (S.mode === "origin") {
    const origin = S.matches[S.cursor];
    if (!origin) return;
    S.activeQuery = S.destination ? `trains from ${origin.code} to ${S.destination.code}` : origin.code;
    S.overrides = {}; S.cursor = 0; S.mode = "board"; await getBoard(); return;
  }
  if (S.mode === "choose") {
    S.overrides[S.matchRole] = S.matches[S.cursor];
    S.mode = "board"; getBoard(); return;
  }
  if (S.mode === "menu") {
    const action = S.menu[S.cursor];
    if (action === "Refresh") { S.mode = "board"; S.cursor = 0; getBoard(); return; }
    if (action === "Voice search") { await voiceSearch(); return; }
    if (action === "Save current search") { await saveFavourite(); S.mode = "board"; draw(); return; }
    if (action === "Change origin") { openOriginPicker(); return; }
    if (action === "Favourites") { S.menu = [...await getFavourites(), "Back"]; S.cursor = 0; S.mode = "favourites"; draw(); return; }
    S.mode = "board"; draw(); return;
  }
  if (S.mode === "favourites") {
    const selected = S.menu[S.cursor];
    if (selected === "Back") { S.mode = "menu"; S.menu = [...MENU_ITEMS]; S.cursor = 4; draw(); return; }
    if (selected) { S.activeQuery = selected; S.overrides = {}; S.cursor = 0; S.mode = "board"; getBoard(); return; }
    S.menu = ["Back"]; S.cursor = 0; draw(); return;
  }
  S.menu = [...MENU_ITEMS]; S.cursor = 0; S.mode = "menu"; draw();
});
iolocal.on("settings", () => { S.activeQuery = ""; S.overrides = {}; getBoard(); });
iolocal.on("offer", (key) => key === "stations" ? offerStations() : Promise.reject(new Error("Unknown Trains setup list")));
iolocal.on("action", (key) => key === "testConnection" ? testConnection() : Promise.reject(new Error("Unknown Trains setup action")));
iolocal.on("resume", getBoard);
iolocal.on("stop", () => { if (refreshTimer) clearInterval(refreshTimer); if (listening) { listening = false; stopListening(); } });
if (typeof iolocal !== "undefined") { getBoard(); const cfg = settings(); if (!cfg.error) refreshTimer = setInterval(getBoard, cfg.seconds * 1000); }
