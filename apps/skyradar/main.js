"use strict";

const CARDS = ["RADAR VIEW", "SKY VIEW", "NEARBY AIRCRAFT"];
const REFRESH_MS = 180000;
const RAD = Math.PI / 180, DEG = 180 / Math.PI;
const S = { card: 0, details: false, detailPage: 0, aircraft: [], selected: 0, latitude: null, longitude: null, userAltFt: null, heading: null, yaw: 0, pitch: 0, status: "Starting", updated: 0, busy: false, routeBusy: false, source: "", error: "", motion: false, preview: false, paused: false };
let refreshTimer = null, generation = 0;
const routeCache = new Map();
const SYNTHETIC = [
  { hex: "a00001", flight: "TEST01", lat: 0.03, lon: -0.07, alt_baro: 12500, gs: 320, track: 245, type: "B738" },
  { hex: "a00002", flight: "TEST02", lat: 0.06, lon: -0.01, alt_baro: 8200, gs: 280, track: 88, type: "A320" },
  { hex: "a00003", flight: "TEST03", lat: -0.02, lon: 0.05, alt_baro: 28000, gs: 430, track: 310, type: "B77W" },
  { hex: "a00004", flight: "TEST04", lat: 0.11, lon: -0.04, alt_baro: 16400, gs: 355, track: 170, type: "B738" },
];

function wrap360(n) { return ((n % 360) + 360) % 360; }
function wrap180(n) { return ((n + 540) % 360) - 180; }
function radarRotation() {
  return iolocal.settings.get("orientation") === "heading" ? wrap360((S.heading ?? 0) + S.yaw) : 0;
}
function compassLabel(degrees) {
  return ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"][Math.round(wrap360(degrees) / 22.5) % 16];
}
function point(lat, lon) { return Number.isFinite(Number(lat)) && Number.isFinite(Number(lon)) && Math.abs(Number(lat)) <= 90 && Math.abs(Number(lon)) <= 180; }
function distanceBearing(a, b) {
  const p1 = a.lat * RAD, p2 = b.lat * RAD, dp = (b.lat - a.lat) * RAD, dl = (b.lon - a.lon) * RAD;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  const distanceNm = 3440.065 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  const bearing = wrap360(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) * DEG);
  return { distanceNm, bearing };
}
function altitudeFeet(ac) {
  const raw = ac?.alt_baro ?? ac?.alt_geom;
  if (raw === "ground" || raw == null || !Number.isFinite(Number(raw))) return null;
  return Number(raw);
}
function normalizeAircraft(rows) {
  if (!Array.isArray(rows)) return [];
  const unique = new Map();
  for (const row of rows) {
    const lat = Number(row?.lat), lon = Number(row?.lon);
    if (!point(lat, lon)) continue;
    const hex = String(row.hex ?? `${lat}:${lon}`), flight = String(row.flight ?? "").trim();
    const ageSeconds = Number.isFinite(Number(row.seen_pos)) ? Number(row.seen_pos) : Number.isFinite(Number(row.seen)) ? Number(row.seen) : 0;
    if (ageSeconds > 120) continue;
    unique.set(hex, { hex, flight: flight || "UNKNOWN", type: String(row.t ?? row.type ?? ""), lat, lon, altitudeFt: altitudeFeet(row), speedKts: Number.isFinite(Number(row.gs)) ? Number(row.gs) : null, track: Number.isFinite(Number(row.track)) ? wrap360(Number(row.track)) : Number.isFinite(Number(row.dir)) ? wrap360(Number(row.dir)) : null, ageSeconds: Math.max(0, ageSeconds), seenAt: Date.now() - Math.max(0, ageSeconds) * 1000 });
  }
  return [...unique.values()];
}
function deriveAircraft(rows) {
  const user = { lat: S.latitude, lon: S.longitude };
  const previous = new Map(S.aircraft.map(ac => [ac.hex, ac]));
  return rows.map(ac => {
    const geo = distanceBearing(user, { lat: ac.lat, lon: ac.lon });
    const relativeHeightFt = ac.altitudeFt == null ? null : ac.altitudeFt - (S.userAltFt ?? 0);
    const elevation = relativeHeightFt == null ? null : Math.atan2(relativeHeightFt, geo.distanceNm * 6076.12) * DEG;
    const old = previous.get(ac.hex), elapsed = old && old.seenAt != null ? (ac.seenAt - old.seenAt) / 1000 : 0;
    const verticalFpm = old && elapsed > 5 && ac.altitudeFt != null && old.altitudeFt != null ? (ac.altitudeFt - old.altitudeFt) * 60 / elapsed : null;
    return { ...ac, ...geo, elevation, verticalFpm, route: old?.route || "", slantNm: relativeHeightFt == null ? null : Math.hypot(geo.distanceNm, relativeHeightFt / 6076.12) };
  }).sort((a, b) => a.distanceNm - b.distanceNm).slice(0, 100);
}
function config() {
  const lat = Number(iolocal.settings.get("latitude")), lon = Number(iolocal.settings.get("longitude"));
  const radius = Number(iolocal.settings.get("radiusNm"));
  const refreshSeconds = Number(iolocal.settings.get("refreshSeconds"));
  return { preview: iolocal.settings.get("previewMode") === true, automatic: iolocal.settings.get("automaticLocation") !== false, manual: point(lat, lon) ? { lat, lon } : null, radius: [2, 5, 10, 25, 50].includes(radius) ? radius : 10, source: iolocal.settings.get("source") || "adsblol", address: String(iolocal.settings.get("receiverAddress") || "").trim(), refreshMs: [180, 300, 600].includes(refreshSeconds) ? refreshSeconds * 1000 : REFRESH_MS };
}
function distLabel(distanceNm) {
  const units = iolocal.settings.get("units") || "nm";
  if (units === "km") return `${(distanceNm * 1.852).toFixed(1)} KM`;
  if (units === "mi") return `${(distanceNm * 1.15078).toFixed(1)} MI`;
  return `${distanceNm.toFixed(1)} NM`;
}
function text(d, value, x, y, size = 12, align = "left", tone = "text") { d.text(String(value), x, y, { size, align, tone }); }
function base(d) {
  d.rect(0, 0, 540, 220, { tone: "trace", width: 2 });
  text(d, "SKYR A D A R".replaceAll(" ", ""), 12, 18, 12, "left", "peak");
  text(d, `${S.aircraft.length} AIRCRAFT · ${S.status}`, 528, 18, 10, "right");
  d.line(10, 27, 530, 27, { tone: "trace", width: 2 });
}
function aircraftOrder() {
  const sort = iolocal.settings.get("sort") || "distance";
  return [...S.aircraft].sort(sort === "altitude" ? (a, b) => (b.altitudeFt ?? -1) - (a.altitudeFt ?? -1) : sort === "flight" ? (a, b) => (a.flight || "").localeCompare(b.flight || "") : (a, b) => a.distanceNm - b.distanceNm);
}
function selected() { const rows = aircraftOrder(); return rows.length ? rows[Math.min(S.selected, rows.length - 1)] : null; }
function drawRadar(d) {
  const radius = config().radius, cx = 118, cy = 113, limit = radius * 6076.12, max = 91;
  for (const fraction of [1, 2 / 3, 1 / 3]) d.circle(cx, cy, max * fraction, { tone: "trace", width: 2 });
  d.line(cx - max, cy, cx + max, cy, { tone: "trace", width: 2 }); d.line(cx, cy - max, cx, cy + max, { tone: "trace", width: 2 });
  const headingUp = iolocal.settings.get("orientation") === "heading", rotate = radarRotation();
  const directions = headingUp ? (S.heading == null ? ["AHEAD", "R", "BACK", "L"] : [rotate, rotate + 90, rotate + 180, rotate + 270].map(compassLabel)) : ["N", "E", "S", "W"];
  text(d, directions[0], cx, 34, 9, "center"); text(d, directions[1], 218, cy + 3, 9); text(d, directions[3], 16, cy + 3, 9); text(d, directions[2], cx, 207, 9, "center");
  for (const ac of S.aircraft) {
    if (ac.distanceNm > radius) continue;
    const angle = (ac.bearing - rotate - 90) * RAD, r = Math.min(1, ac.distanceNm / radius) * max;
    const x = cx + Math.cos(angle) * r, y = cy + Math.sin(angle) * r;
    const isSelected = ac === selected(), heading = ac.track == null ? null : (ac.track - rotate - 90) * RAD, size = isSelected ? 7 : 5;
    d.circle(x, y, size, { tone: isSelected ? "peak" : "quiet", width: 2 });
    if (heading != null) d.line(x, y, x + Math.cos(heading) * 12, y + Math.sin(heading) * 12, { tone: "peak", width: 2 });
    if (isSelected) text(d, ac.flight.slice(0, 8), Math.min(206, x + 10), Math.max(39, y - 8), 9, "left", "peak");
  }
  d.circle(cx, cy, 7, { tone: "peak", width: 2 });
  text(d, "▲", cx, cy + 4, 11, "center", "peak");
  text(d, `${radius} NM RANGE · ${headingUp ? "HDG UP" : "NORTH UP"}`, cx, 211, 9, "center");
  d.line(238, 35, 238, 202, { tone: "trace", width: 2 });
  const ac = selected();
  if (!ac) { text(d, S.error || "WAITING FOR AIRCRAFT", 256, 77, 13, "left", "peak"); text(d, S.status, 256, 100, 10); return; }
  text(d, "SELECTED AIRCRAFT", 254, 43, 9, "left", "quiet"); text(d, ac.flight, 254, 72, 25, "left", "peak");
  text(d, ac.type || "TYPE UNKNOWN", 254, 91, 10); text(d, "ROUTE UNKNOWN", 254, 111, 11);
  d.line(254, 122, 528, 122, { tone: "trace", width: 2 });
  text(d, `ALT ${ac.altitudeFt == null ? "—" : `${Math.round(ac.altitudeFt).toLocaleString()} FT`}`, 254, 143, 10);
  text(d, `DIST ${distLabel(ac.distanceNm)}  ·  BRG ${String(Math.round(ac.bearing)).padStart(3, "0")}°`, 254, 162, 10);
  text(d, `SPD ${ac.speedKts == null ? "—" : `${Math.round(ac.speedKts)} KT`}  ·  TRK ${ac.track == null ? "—" : `${Math.round(ac.track)}°`}`, 254, 181, 10);
  text(d, "PRESS: NEXT AIRCRAFT", 254, 201, 9, "left", "quiet");
}
function drawSky(d) {
  const yaw = S.heading == null ? S.yaw : S.yaw + S.heading;
  const visible = S.aircraft.map(ac => ({ ac, az: wrap180(ac.bearing - yaw), alt: ac.elevation == null ? null : ac.elevation - S.pitch }))
    .filter(x => Math.abs(x.az) <= 55 && x.alt != null && Math.abs(x.alt) <= 38).sort((a, b) => Math.hypot(a.az, a.alt) - Math.hypot(b.az, b.alt));
  text(d, `HEAD ${S.heading == null ? "--" : `${Math.round(S.heading)}°`}  ·  PITCH ${Math.round(S.pitch)}°`, 528, 43, 9, "right");
  d.line(270, 43, 270, 174, { tone: "trace", width: 2 }); d.line(28, 111, 512, 111, { tone: "trace", width: 2 });
  d.circle(270, 111, 4, { tone: "peak", width: 2 });
  const placed = [];
  for (const [i, item] of visible.slice(0, 8).entries()) {
    const x = Math.max(45, Math.min(495, 270 + item.az * 4.0)), rawY = Math.max(58, Math.min(150, 111 - item.alt * 1.25));
    const y = [0, -18, 18, -36, 36].map(offset => rawY + offset).find(candidate => candidate >= 48 && candidate <= 154 && placed.every(p => Math.hypot(p.x - x, p.y - candidate) >= 44));
    if (y == null) continue;
    placed.push({ x, y });
    d.line(x, y + 8, x, y + 16, { tone: "quiet", width: 2 }); d.circle(x, y, i === 0 ? 7 : 5, { tone: i === 0 ? "peak" : "text", width: 2 });
    text(d, item.ac.flight.slice(0, 8), x, y + 29, 10, "center", i === 0 ? "peak" : "text");
    text(d, distLabel(item.ac.distanceNm), x, y + 42, 8, "center", "quiet");
  }
  const focus = visible[0];
  if (!focus) text(d, S.error || "NO AIRCRAFT IN APPROXIMATE VIEW", 270, 191, 11, "center", "quiet");
  else text(d, `${focus.ac.flight}  ·  ${Math.abs(Math.round(focus.az))}° ${focus.az < 0 ? "LEFT" : "RIGHT"}  ·  ${Math.round(focus.alt)}° UP`, 270, 191, 11, "center", "peak");
  text(d, "EXPERIMENTAL · APPROXIMATE AIM", 270, 207, 8, "center", "quiet");
}
function drawNearby(d) {
  const radius = config().radius, rows = aircraftOrder().slice(0, 5);
  text(d, `RADIUS ${radius} NM`, 528, 43, 9, "right");
  text(d, "FLIGHT", 24, 63, 9, "left", "quiet"); text(d, "TYPE", 164, 63, 9, "left", "quiet"); text(d, "ALTITUDE", 300, 63, 9, "left", "quiet"); text(d, "DISTANCE", 520, 63, 9, "right", "quiet");
  d.line(16, 69, 524, 69, { tone: "trace", width: 2 });
  rows.forEach((ac, i) => {
    const y = 91 + i * 25, isSelected = i === S.selected;
    if (isSelected) d.rect(16, y - 15, 508, 21, { tone: "trace", width: 2 });
    text(d, ac.flight.slice(0, 11), 26, y, 11, "left", isSelected ? "peak" : "text");
    text(d, ac.type || "—", 164, y, 10); text(d, ac.altitudeFt == null ? "—" : `${Math.round(ac.altitudeFt).toLocaleString()} FT`, 300, y, 10);
    text(d, distLabel(ac.distanceNm), 512, y, 10, "right");
  });
  if (!rows.length) text(d, S.error || "No aircraft in range", 270, 119, 12, "center");
  const backIndex = rows.length;
  if (S.selected === backIndex) d.rect(16, 91 + backIndex * 25 - 15, 508, 21, { tone: "trace", width: 2 });
  if (backIndex < 5) text(d, "← BACK TO RADAR", 26, 91 + backIndex * 25, 10, "left", S.selected === backIndex ? "peak" : "text");
  text(d, `${S.error || `SOURCE ${S.source || "—"}`} · CROWN: SCROLL · PRESS: OPEN`, 270, 207, 8, "center", "quiet");
}
function drawDetails(d) {
  const ac = selected();
  if (!ac) { text(d, "AIRCRAFT DETAILS", 270, 54, 14, "center"); text(d, "No aircraft selected", 270, 106, 12, "center"); return; }
  text(d, ac.flight, 14, 55, 21, "left", "peak"); text(d, `CALLSIGN ${ac.flight}`, 14, 77, 10);
  text(d, `MODEL ${ac.type || "UNKNOWN"}  ·  AIRLINE UNKNOWN`, 14, 98, 10);
  if (S.detailPage === 0) {
    const route = ac.route;
    text(d, route ? `ROUTE HINT  ${route}` : "ORIGIN / DESTINATION UNKNOWN", 14, 121, 10, "left", route ? "peak" : "text");
    text(d, `ALT ${ac.altitudeFt == null ? "—" : `${Math.round(ac.altitudeFt).toLocaleString()} FT`}  ·  VS ${ac.verticalFpm == null ? "—" : `${ac.verticalFpm > 0 ? "+" : ""}${Math.round(ac.verticalFpm)} FT/M (EST.)`}`, 14, 143, 10);
    text(d, `SPD ${ac.speedKts == null ? "—" : `${Math.round(ac.speedKts)} KT`}  ·  TRACK ${ac.track == null ? "—" : `${Math.round(ac.track)}°`}`, 14, 165, 10);
    text(d, `RANGE ${distLabel(ac.distanceNm)}  ·  BEARING ${Math.round(ac.bearing)}°`, 14, 187, 10);
    text(d, route ? "ROUTE IS A HISTORIC CALLSIGN HINT · UNVERIFIED" : "CROWN: FIND AIRCRAFT · PRESS: BACK", 526, 207, 8, "right", "quiet");
  } else {
    const yaw = S.heading == null ? S.yaw : S.yaw + S.heading, delta = wrap180(ac.bearing - yaw), up = ac.elevation == null ? null : ac.elevation - S.pitch;
    text(d, "FIND AIRCRAFT · APPROXIMATE GUIDANCE", 14, 121, 11, "left", "peak");
    text(d, `${Math.abs(Math.round(delta))}° ${delta < 0 ? "LEFT" : "RIGHT"}`, 14, 151, 20, "left", "peak");
    text(d, up == null ? "VERTICAL POSITION UNKNOWN" : `${Math.abs(Math.round(up))}° ${up < 0 ? "BELOW" : "ABOVE"}`, 14, 177, 13);
    text(d, `${distLabel(ac.distanceNm)}  ·  POSITION ${Math.round(ac.ageSeconds || 0)} S OLD`, 14, 197, 10);
    text(d, "GUIDANCE IS APPROXIMATE · CROWN: AIRCRAFT INFO · PRESS: BACK", 526, 207, 8, "right", "quiet");
  }
}
function draw() {
  if (!iolocal.draw) return;
  iolocal.draw(d => { base(d); if (S.details) drawDetails(d); else if (S.card === 0) drawRadar(d); else if (S.card === 1) drawSky(d); else drawNearby(d); });
}
function normaliseResponse(body) { return normalizeAircraft(Array.isArray(body?.ac) ? body.ac : Array.isArray(body?.aircraft) ? body.aircraft : []); }
async function loadAircraft(session) {
  if (S.preview) { S.aircraft = deriveAircraft(normalizeAircraft(SYNTHETIC)); S.status = "PREVIEW"; S.error = ""; draw(); return; }
  if (S.latitude == null || S.longitude == null) { S.status = "NO LOCATION"; S.error = "Set manual coordinates or enable location"; draw(); return; }
  if (S.busy) return;
  S.busy = true; S.status = "UPDATING"; draw();
  try {
    if (typeof iolocal.fetch !== "function") throw new Error("Network unavailable");
    let url;
    if (config().source === "receiver") {
      const address = config().address;
      if (!/^https:\/\//i.test(address)) throw new Error("Enter your HTTPS receiver address in Lens settings");
      url = `${address.replace(/\/$/, "")}/tar1090/data/aircraft.json`;
    } else if (config().source === "adsbfi") url = `https://opendata.adsb.fi/api/v3/lat/${S.latitude.toFixed(5)}/lon/${S.longitude.toFixed(5)}/dist/${config().radius}`;
    else url = `https://api.adsb.lol/v2/point/${S.latitude.toFixed(5)}/${S.longitude.toFixed(5)}/${config().radius}`;
    const headers = { Accept: "application/json" };
    const apiKey = String(iolocal.settings.get("apiKey") || "");
    if (apiKey && config().source === "adsblol") headers["x-api-key"] = apiKey;
    const response = await iolocal.fetch(url, { method: "GET", headers });
    if (session !== generation) return;
    if (!response?.ok) throw new Error(response?.status === 429 ? "Provider limit reached; wait before retrying" : `Aircraft request failed (${response?.status ?? "network"})`);
    const body = await response.json();
    if (session !== generation) return;
    const records = normaliseResponse(body);
    const prior = S.aircraft;
    S.aircraft = deriveAircraft(records); S.source = config().source === "receiver" ? "LOCAL RECEIVER" : config().source === "adsbfi" ? "ADS-B.FI" : "ADS-B.LOL";
    for (const ac of S.aircraft) {
      const old = prior.find(x => x.hex === ac.hex);
      if (old && ac.altitudeFt != null && old.altitudeFt != null) {
        const elapsed = Math.max(1, (Date.now() - S.updated) / 1000);
        ac.verticalFpm = (ac.altitudeFt - old.altitudeFt) * 60 / elapsed;
      }
    }
    S.status = "LIVE"; S.error = records.length ? "" : "No aircraft returned"; S.updated = Date.now();
  } catch (error) {
    if (session !== generation) return;
    S.status = "DATA ERROR"; S.error = String(error?.message || "Aircraft data unavailable").slice(0, 54);
  } finally { if (session === generation) { S.busy = false; draw(); } }
}
function parseRouteHint(body, callsign) {
  const records = Array.isArray(body) ? body : Array.isArray(body?.routes) ? body.routes : [];
  const match = records.find(row => String(row?.callsign || "").trim().toUpperCase() === callsign.trim().toUpperCase()) || records[0];
  if (!match) return "";
  const route = String(match._airport_codes_iata || match.airport_codes || "").trim();
  if (!route || route.length > 48) return "";
  return route;
}
async function resolveSelectedRoute() {
  const ac = selected();
  if (!ac || !ac.flight || ac.flight === "UNKNOWN" || S.preview || config().source !== "adsblol" || iolocal.settings.get("routeEnrichment") !== true) return;
  const key = ac.flight.trim().toUpperCase();
  if (routeCache.has(key)) { ac.route = routeCache.get(key); return; }
  if (S.routeBusy || typeof iolocal.fetch !== "function") return;
  S.routeBusy = true; const session = generation; draw();
  try {
    const apiKey = String(iolocal.settings.get("apiKey") || "");
    const headers = { Accept: "application/json", "Content-Type": "application/json" };
    if (apiKey) headers["x-api-key"] = apiKey;
    const response = await iolocal.fetch("https://api.adsb.lol/api/0/routeset", { method: "POST", headers, body: JSON.stringify({ planes: [{ callsign: ac.flight.trim(), lat: ac.lat, lng: ac.lon }] }) });
    if (session !== generation) return;
    if (!response?.ok) throw new Error(response?.status === 429 ? "Route hint rate limited" : "Route hint unavailable");
    const route = parseRouteHint(await response.json(), ac.flight);
    if (session !== generation) return;
    routeCache.set(key, route);
    const current = S.aircraft.find(x => x.hex === ac.hex);
    if (current) current.route = route;
  } catch { routeCache.set(key, ""); }
  finally { if (session === generation) { S.routeBusy = false; draw(); } }
}
function setupLocation() {
  const session = generation, cfg = config(); S.preview = cfg.preview;
  if (cfg.preview) { S.latitude = 0; S.longitude = 0; S.userAltFt = 0; S.heading = 315; S.yaw = 0; S.pitch = 0; S.status = "PREVIEW"; loadAircraft(session); return; }
  if (cfg.manual) { S.latitude = cfg.manual.lat; S.longitude = cfg.manual.lon; }
  else { S.latitude = null; S.longitude = null; S.userAltFt = null; }
  if (!cfg.automatic) { S.status = cfg.manual ? "MANUAL" : "NO LOCATION"; loadAircraft(session); return; }
  if (typeof iolocal.location?.get !== "function") { S.status = cfg.manual ? "MANUAL" : "NO LOCATION"; S.error = cfg.manual ? "Location unavailable · manual centre" : "Enable location or enter manual coordinates"; loadAircraft(session); return; }
  S.status = "LOCATION"; draw();
  iolocal.location.get().then(fix => {
    if (session !== generation) return;
    if (point(fix?.latitude, fix?.longitude)) { S.latitude = Number(fix.latitude); S.longitude = Number(fix.longitude); S.userAltFt = Number.isFinite(Number(fix.altitude)) ? Number(fix.altitude) * 3.28084 : null; S.status = "GPS"; }
    else { S.status = cfg.manual ? "MANUAL" : "NO LOCATION"; S.error = "Location result unavailable"; }
    loadAircraft(session);
  }).catch(error => { if (session !== generation) return; S.status = cfg.manual ? "MANUAL" : "NO LOCATION"; S.error = cfg.manual ? "Location denied · using manual centre" : String(error?.message || "Location denied · enter manual coordinates").slice(0, 54); loadAircraft(session); });
}
function stopMotion() { if (!S.motion) return; try { iolocal.motion.stop(); } catch {} S.motion = false; }
function syncMotion() {
  if (S.card === 1 || (S.card === 0 && iolocal.settings.get("orientation") === "heading")) startMotion();
  else stopMotion();
}
function onMotion(event) {
  if (event?.problem) { S.error = "Head tracking unavailable · compass only"; stopMotion(); draw(); return; }
  const samples = Array.isArray(event?.samples) ? event.samples : [];
  for (const sample of samples) {
    if (!Array.isArray(sample) || sample.length < 6) continue;
    const rate = Number(event.rate) || 25, dt = 1 / rate, gz = Number(sample[5]), gx = Number(sample[3]);
    if (Number.isFinite(gz)) S.yaw = wrap180(S.yaw - gz * dt * DEG);
    if (Number.isFinite(gx)) S.pitch = Math.max(-50, Math.min(50, S.pitch + gx * dt * DEG));
  }
  if (S.card === 1 || (S.card === 0 && iolocal.settings.get("orientation") === "heading")) draw();
}
function onTurn(steps) {
  if (S.details) S.detailPage = (S.detailPage + steps % 2 + 2) % 2;
  else if (S.card === 2 && S.aircraft.length) { const count = Math.min(S.aircraft.length, 5) + 1; S.selected = (S.selected + steps % count + count) % count; }
  else S.card = (S.card + steps % 3 + 3) % 3;
  syncMotion();
  draw();
}
function onPress() {
  if (S.details) { S.details = false; S.detailPage = 0; }
  else if (S.card === 1) { S.yaw = 0; S.pitch = 0; }
  else if (S.card === 2) {
    if (S.selected >= Math.min(S.aircraft.length, 5)) { S.card = 0; S.selected = 0; }
    else { S.details = true; S.detailPage = 0; resolveSelectedRoute(); }
  } else if (S.card === 0) {
    if (S.aircraft.length) S.selected = (S.selected + 1) % S.aircraft.length;
  } else {
    const visible = S.aircraft.map(ac => ({ ac, score: Math.hypot(wrap180(ac.bearing - (S.heading ?? 0) - S.yaw), (ac.elevation ?? 0) - S.pitch) })).sort((a, b) => a.score - b.score);
    if (visible.length) S.selected = aircraftOrder().indexOf(visible[0].ac);
  }
  syncMotion();
  draw();
}
function refresh() { const session = generation; loadAircraft(session); }
function startMotion() {
  if (S.preview || S.motion || typeof iolocal.motion?.start !== "function") return;
  try { iolocal.motion.start(25); S.motion = true; }
  catch { S.error = "Head movement permission unavailable"; }
}
function start() {
  const initialCard = Number(iolocal.settings.get("defaultCard"));
  if ([0, 1, 2].includes(initialCard)) S.card = initialCard;
  S.preview = config().preview;
  S.heading = null;
  setupLocation();
  syncMotion();
  if (typeof iolocal.heading?.start === "function") { try { iolocal.heading.start(); } catch {} }
  iolocal.on("heading", event => {
    if (event?.problem || event?.calibrated === false || !Number.isFinite(event?.degrees)) { S.heading = null; if (S.card === 1) { S.error = "Compass unavailable · manual recenter"; draw(); } return; }
    S.heading = wrap360(event.degrees + (Number(iolocal.settings.get("headingCorrection")) || 0)); if (S.card === 1) draw();
  });
  iolocal.on("motion", onMotion); iolocal.on("turn", onTurn); iolocal.on("press", onPress);
  iolocal.on("pause", () => { S.paused = true; S.busy = false; S.routeBusy = false; generation++; stopMotion(); clearInterval(refreshTimer); });
  iolocal.on("stop", () => { S.paused = true; S.busy = false; S.routeBusy = false; generation++; stopMotion(); clearInterval(refreshTimer); try { iolocal.heading?.stop?.(); } catch {} });
  iolocal.on("resume", () => { S.paused = false; generation++; setupLocation(); syncMotion(); scheduleRefresh(); });
  iolocal.on("settings", () => { generation++; setupLocation(); syncMotion(); scheduleRefresh(); });
  scheduleRefresh();
}

function scheduleRefresh() {
  clearInterval(refreshTimer);
  if (S.paused) return;
  refreshTimer = setInterval(() => { if (!S.preview && S.latitude != null) refresh(); }, config().refreshMs);
}

start();
