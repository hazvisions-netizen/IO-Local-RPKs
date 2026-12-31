"use strict";

const MODES = ["SPEED FIRST", "ROAD PREVIEW", "QUIET GLANCE"];
const S = {
  mode: 0, speedMph: null, limitMph: null, roadName: "", road: [], bend: null,
  fix: null, updatedAt: 0, lastLookupAt: 0, busy: false, message: "Waiting for location",
  preview: false, paused: false,
};
let lookupTimer = null, compass = null, generation = 0;
function clearRoad() {
  S.road = [];
  S.limitMph = S.bend = null;
  S.roadName = "";
}
function stop() {
  generation++;
  S.paused = true;
  clearTimeout(lookupTimer);
  S.fix = S.speedMph = compass = null;
  S.busy = false;
  S.lastLookupAt = 0;
  clearRoad();
}

function config() {
  const preview = iolocal.settings.get("previewMode") === true;
  if (preview) return { preview: true };
  const address = String(iolocal.settings.get("serviceAddress") || "").trim();
  const token = String(iolocal.settings.get("serviceToken") || "").trim();
  const site = String(iolocal.settings.get("serviceSite") || "").trim();
  const operation = String(iolocal.settings.get("serviceOperation") || "").trim();
  let base;
  try { base = new URL(address); } catch { return { error: "Add road service in Lens setup" }; }
  if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash) {
    return { error: "Road-data address must be HTTPS, without credentials or query text" };
  }
  if (!site && !operation && token) return { base, token, bridge: true };
  if (!token || !/^[a-zA-Z0-9_-]{1,64}$/.test(site) || !/^[a-zA-Z0-9_-]{1,64}$/.test(operation)) {
    return { error: "Complete the API Anything token, site and read operation" };
  }
  if (typeof iolocal.fetch !== "function") return { error: "Lens network access is unavailable" };
  return { preview: false, base, token, site, operation };
}

function apiEndpoint(settings) {
  const base = new URL(settings.base.href);
  base.pathname = `${base.pathname.replace(/\/+$/, "")}/v1/call/${encodeURIComponent(settings.site)}/${encodeURIComponent(settings.operation)}`;
  return settings.bridge ? new URL("/road", settings.base.href).href : base.href;
}

function radians(degrees) { return degrees * Math.PI / 180; }
function bearing(a, b) {
  const p1 = radians(a.latitude), p2 = radians(b.latitude), dl = radians(b.longitude - a.longitude);
  return (Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) * 180 / Math.PI + 360) % 360;
}
function angleDelta(a, b) { return ((b - a + 540) % 360) - 180; }
function geoPoint(point) {
  const latitude = Number(point?.latitude ?? point?.lat), longitude = Number(point?.longitude ?? point?.lon);
  return Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}
function analyseBends(points, course) {
  if (!Array.isArray(points) || points.length < 3) return null;
  const line = points.map(geoPoint).filter(Boolean);
  if (line.length < 3) return null;
  const headings = [];
  for (let index = 0; index < line.length - 1; index++) headings.push(bearing(line[index], line[index + 1]));
  let start = 0;
  if (Number.isFinite(course) && !S.preview && points[0] !== S.fix) {
    let best = 181;
    headings.forEach((value, index) => {
      const difference = Math.abs(angleDelta(course, value));
      if (difference < best) { best = difference; start = index; }
    });
  }
  let travelled = 0;
  for (let index = start + 1; index < headings.length; index++) {
    const turn = angleDelta(headings[index - 1], headings[index]);
    const a = line[index - 1], b = line[index];
    const segmentLength = Math.hypot((b.latitude - a.latitude) * 111320, (b.longitude - a.longitude) * 111320 * Math.cos(radians(a.latitude)));
    travelled += segmentLength;
    if (travelled > 1000) break;
    if (Math.abs(turn) >= 35) return { direction: turn < 0 ? "LEFT" : "RIGHT", distanceM: Math.max(0, Math.round(travelled)), severity: Math.abs(turn) >= 60 ? "SHARP" : "BEND" };
  }
  return null;
}

function demoSnapshot() {
  return {
    speedLimitMph: 55, roadName: "Synthetic A-road", previewOnly: true,
    road: [
      { latitude: 51.50000, longitude: -0.12000 }, { latitude: 51.50055, longitude: -0.12003 },
      { latitude: 51.50110, longitude: -0.12010 }, { latitude: 51.50180, longitude: -0.12040 },
      { latitude: 51.50218, longitude: -0.12210 }, { latitude: 51.50240, longitude: -0.12305 },
    ],
  };
}

function metresAhead(point, fix) {
  const north = (point.latitude - fix.latitude) * 111320;
  const east = (point.longitude - fix.longitude) * 111320 * Math.cos(radians(fix.latitude));
  const course = Number.isFinite(fix.course) ? radians(fix.course) : 0;
  return { forward: north * Math.cos(course) + east * Math.sin(course), lateral: east * Math.cos(course) - north * Math.sin(course) };
}
function projectRoad(fix) {
  const projected = S.road.map((point) => ({ ...metresAhead(point, fix), point }))
    .filter((point) => point.forward >= 0 && point.forward <= 1200)
    .sort((a, b) => a.forward - b.forward);
  if (projected.length && projected[0].forward > 1) projected.unshift({ forward: 0, lateral: 0 });
  projected.length = Math.min(26, projected.length);
  return projected.map((point) => {
    const scale = 920 / (point.forward + 145);
    return { x: Math.max(45, Math.min(495, 270 + point.lateral * scale)), y: Math.max(92, Math.min(206, 204 - Math.sqrt(Math.max(0, point.forward)) * 6)), forward: point.forward };
  });
}
function drawTriangle(c, x, y, size = 12) {
  c.line(x, y - size, x - size * 0.72, y + size, { width: 3, tone: "text" });
  c.line(x - size * 0.72, y + size, x + size * 0.72, y + size, { width: 3, tone: "text" });
  c.line(x + size * 0.72, y + size, x, y - size, { width: 3, tone: "text" });
}
function drawHeader(c) {
  c.text(MODES[S.mode], 18, 18, { size: 16, tone: "quiet" });
  if (!S.preview && S.fix?.course != null) c.text((S.fix.gps ? "GPS " : "COMPASS ") + Math.round(S.fix.course) % 360 + "°", 270, 18, { size: 16, align: "center", tone: "text" });
  if (!S.preview && S.fix?.course != null) c.text((S.fix.gps ? "GPS " : "COMPASS ") + Math.round(S.fix.course) % 360 + "°", 270, 18, { size: 16, align: "center", tone: "text" });
  c.text(`${S.mode + 1}/3`, 522, 18, { size: 16, align: "right", tone: "quiet" });
  c.line(18, 34, 522, 34, { width: 2, tone: "quiet" });
}
function speedText() { return Number.isFinite(S.speedMph) ? String(Math.max(0, Math.round(S.speedMph))) : "--"; }
function limitText() { return Number.isFinite(S.limitMph) ? String(Math.round(S.limitMph)) : "--"; }
function bendLabel() { return S.bend ? `${S.bend.severity} ${S.bend.direction}  ${S.bend.distanceM} M` : "NO SHARP BEND AHEAD"; }
function bendDistance() { return S.bend ? `${Math.max(0.1, S.bend.distanceM / 1609.344).toFixed(1)} MI` : ""; }

function drawSpeedCard(c) {
  c.number(speedText(), 34, 55, { height: 108, tone: "text" });
  c.text("MPH", 43, 178, { size: 19, tone: "quiet" });
  c.circle(445, 116, 47, { width: 3, tone: "text" });
  c.number(limitText(), 414, 94, { height: 44, tone: "peak" });
  c.text("LIMIT", 445, 174, { size: 16, align: "center", tone: "quiet" });
  if (S.bend && S.bend.distanceM <= 900) {
    c.icon(S.bend.direction === "LEFT" ? "left" : "right", 245, 56, { size: 30, tone: "peak" });
    c.text(`${S.bend.severity} ${S.bend.direction}`, 271, 53, { size: 19, tone: "peak" });
    c.text(`${bendDistance()} AHEAD`, 271, 77, { size: 16, tone: "quiet" });
  }
  if (S.roadName) c.text(S.roadName, 300, 201, { size: 16, align: "center", tone: "quiet" });
}

function drawRoadCard(c) {
  const points = S.fix?.course != null ? projectRoad(S.fix) : [];
  if (points.length >= 2) {
    for (let index = 1; index < points.length; index++) {
      const nearWidth = 12 + 96 / (1 + points[index - 1].forward / 45);
      const farWidth = 12 + 96 / (1 + points[index].forward / 45);
      c.line(points[index - 1].x - nearWidth, points[index - 1].y, points[index].x - farWidth, points[index].y, { width: 3, tone: "trace" });
      c.line(points[index - 1].x + nearWidth, points[index - 1].y, points[index].x + farWidth, points[index].y, { width: 3, tone: "trace" });
      if (index % 2 === 0) c.line(points[index - 1].x, points[index - 1].y, points[index].x, points[index].y, { width: 3, tone: "text" });
    }
    drawTriangle(c, 232, 190, 10);
    if (S.bend) {
      const mark = points.reduce((best, point) => Math.abs(point.forward - S.bend.distanceM) < Math.abs(best.forward - S.bend.distanceM) ? point : best, points[0]);
      const edgeX = Math.max(63, Math.min(477, mark.x - 24));
      c.icon(S.bend.direction === "LEFT" ? "left" : "right", edgeX, mark.y, { size: 34, tone: "peak" });
    }
  } else {
    c.text("ROAD PREVIEW NEEDS LIVE DATA", 270, 111, { size: 19, align: "center", tone: "quiet" });
    c.text(S.message.slice(0, 42), 270, 140, { size: 16, align: "center", tone: "quiet" });
    drawTriangle(c, 270, 190, 10);
  }
  c.text(`${speedText()} MPH`, 18, 53, { size: 19, tone: "text" });
  c.text(`${limitText()} LIMIT`, 522, 53, { size: 19, align: "right", tone: "text" });
  if (S.bend) c.text(`${S.bend.severity} ${S.bend.direction}  ${bendDistance()}`, 270, 78, { size: 16, align: "center", tone: "peak" });
}

function drawQuietCard(c) {
  c.number(speedText(), 38, 54, { height: 98, tone: "text" });
  c.text("MPH", 47, 169, { size: 19, tone: "quiet" });
  c.circle(458, 82, 39, { width: 3, tone: "text" });
  c.number(limitText(), 433, 60, { height: 44, tone: "peak" });
  if (S.bend && S.bend.distanceM <= 650) {
    c.icon(S.bend.direction === "LEFT" ? "left" : "right", 257, 133, { size: 34, tone: "peak" });
    c.text(`${S.bend.severity} ${S.bend.direction}`, 285, 127, { size: 19, tone: "peak" });
    c.text(`${bendDistance()} AHEAD`, 285, 153, { size: 16, tone: "quiet" });
  }
  if (S.roadName) c.text(S.roadName, 270, 202, { size: 16, align: "center", tone: "quiet" });
}

function draw() {
  iolocal.draw((c) => {
    drawHeader(c);
    if (S.mode === 0) drawSpeedCard(c);
    else if (S.mode === 1) drawRoadCard(c);
    else drawQuietCard(c);
  });
}

function parseSnapshot(body) {
  const data = body?.data && !Array.isArray(body.data) ? body.data : body;
  if (!data || typeof data !== "object") throw new Error("Road service returned no snapshot");
  const speedLimit = Number(data.speedLimitMph ?? data.speed_limit_mph);
  S.limitMph = Number.isFinite(speedLimit) && speedLimit > 0 && speedLimit <= 150 ? speedLimit : null;
  S.roadName = String(data.roadName ?? data.road_name ?? "").replace(/[\r\n\t]/g, " ").slice(0, 28);
  S.road = (Array.isArray(data.road) ? data.road : Array.isArray(data.geometry) ? data.geometry : []).map(geoPoint).filter(Boolean).slice(0, 26);
  S.bend = analyseBends(S.road, S.fix?.course);
  S.message = data.previewOnly ? "SYNTHETIC PREVIEW DATA" : S.road.length ? "Road data updated" : "Road shape unavailable";
}

async function refreshRoad(force = false) {
  if (!S.fix || S.paused || S.busy) return;
  const settings = config();
  if (!settings.preview && S.fix.course == null) { S.message = "Waiting for GPS course or compass"; draw(); return; }
  if (settings.error) { S.message = settings.error; draw(); return; }
  const now = Date.now();
  if (!force && now - S.lastLookupAt < (settings.bridge ? 6000 : 30000)) return;
  S.lastLookupAt = now;
  if (settings.preview) {
    S.speedMph = 38;
    parseSnapshot(demoSnapshot());
    S.message = "SYNTHETIC PREVIEW DATA";
    draw();
    return;
  }
  const session = generation;
  S.busy = true;
  try {
    const endpoint = apiEndpoint(settings);
    const response = await iolocal.fetch(endpoint, {
      method: "POST",
      headers: { Accept: "application/json", Authorization: `Bearer ${settings.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ args: { latitude: S.fix.latitude, longitude: S.fix.longitude, course: S.fix.course, radiusM: 900, speedUnit: "mph", sideOfRoad: "left" } }),
    });
    if (!response.ok) throw new Error(`Road-data service returned HTTP ${response.status}`);
    const body = await response.json();
    if (session !== generation) return;
    parseSnapshot(body);
    S.updatedAt = Date.now();
  } catch (error) {
    if (session !== generation) return;
    clearRoad();
    S.message = String(error?.message || "Road-data service unavailable").slice(0, 52);
  } finally { if (session === generation) { S.busy = false; draw(); } }
}

function acceptFix(fix) {
  if (S.paused) return;
  if (fix?.problem) { stop(); S.paused = false; S.message = String(fix.problem).slice(0, 48); draw(); return; }
  if (!Number.isFinite(fix?.latitude) || !Number.isFinite(fix?.longitude)) return;
  S.fix = { latitude: fix.latitude, longitude: fix.longitude, course: Number.isFinite(fix.course) && fix.course >= 0 && fix.course < 360 ? fix.course : null, time: Date.now() };
  S.speedMph = Number.isFinite(fix.speed) && fix.speed >= 0 ? fix.speed * 2.236936 : null;
  if (S.preview) { draw(); return; }
  S.fix.gps = S.fix.course != null;
  if (!S.fix.gps && compass && Date.now() - compass.time < 3000) S.fix.course = compass.degrees;
  clearTimeout(lookupTimer);
  lookupTimer = setTimeout(() => {
    stop();
    S.paused = false;
    S.message = "Waiting for fresh GPS";
    draw();
  }, 11000);
  if ((S.road.length || S.limitMph) && Date.now() - S.updatedAt > 35000) clearRoad();
  if (S.road.length && S.fix.course != null) {
    const ahead = S.road.filter(p => metresAhead(p, S.fix).forward >= 0);
    if (!ahead.length) clearRoad();
    else S.bend = analyseBends([S.fix, ...ahead], S.fix.course);
  }
  draw();
  void refreshRoad();
}

function requestLocation() {
  stop();
  S.paused = false;
  const session = generation;
  S.preview = config().preview === true;
  if (S.preview) {
    acceptFix({ latitude: 51.50025, longitude: -0.12001, course: 2, speed: 17 });
    void refreshRoad(true);
    return;
  }
  if (typeof iolocal.location?.get !== "function") { S.message = "Location unavailable in this Lens build"; draw(); return; }
  S.message = "Waiting for location permission";
  draw();
  iolocal.location.get().then(fix => { if (session === generation && !S.fix) acceptFix(fix); }).catch((error) => {
    if (session !== generation || S.fix) return;
    S.message = String(error?.message || "Location denied or unavailable").slice(0, 48);
    draw();
  });
}

iolocal.on("location", fix => { if (!S.preview) acceptFix(fix); });
iolocal.on("heading", h => {
  if (S.preview || S.paused) return;
  compass = h?.calibrated && !h.problem && Number.isFinite(h.degrees) && h.degrees >= 0 && h.degrees < 360
    ? { degrees: h.degrees, time: Date.now() } : null;
  if (!S.fix || S.fix.gps) return;
  const previous = S.fix.course;
  S.fix.course = compass?.degrees ?? null;
  if (previous == null && compass) { draw(); void refreshRoad(); }
  if (S.mode === 1 && previous !== S.fix.course) draw();
});
iolocal.on("turn", (steps) => { S.mode = (S.mode + steps % MODES.length + MODES.length) % MODES.length; draw(); });
iolocal.on("press", () => { S.mode = (S.mode + 1) % MODES.length; draw(); });
iolocal.on("resume", () => { S.paused = false; requestLocation(); });
iolocal.on("pause", stop);
iolocal.on("stop", stop);
iolocal.on("settings", () => { S.lastLookupAt = 0; requestLocation(); });
draw();
requestLocation();
