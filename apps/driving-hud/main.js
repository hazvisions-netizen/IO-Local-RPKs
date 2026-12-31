"use strict";

const MODES = ["SPEED FIRST", "ROAD PREVIEW", "QUIET GLANCE"];
const S = {
  mode: 0, speedMph: null, limitMph: null, roadName: "", road: [], bend: null,
  fix: null, updatedAt: 0, lastLookupAt: 0, busy: false, message: "Waiting for location",
  preview: false, paused: false,
};
let lookupTimer = null;

function config() {
  const preview = iolocal.settings.get("previewMode") === true;
  if (preview) return { preview: true };
  const address = String(iolocal.settings.get("serviceAddress") || "").trim();
  const token = String(iolocal.settings.get("serviceToken") || "").trim();
  const site = String(iolocal.settings.get("serviceSite") || "").trim();
  const operation = String(iolocal.settings.get("serviceOperation") || "").trim();
  let base;
  try { base = new URL(address); } catch { return { error: "Add an API Anything road-data address in Lens setup" }; }
  if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash) {
    return { error: "Road-data address must be HTTPS, without credentials or query text" };
  }
  if (!token || !/^[a-zA-Z0-9_-]{1,64}$/.test(site) || !/^[a-zA-Z0-9_-]{1,64}$/.test(operation)) {
    return { error: "Complete the API Anything token, site and read operation" };
  }
  if (typeof iolocal.fetch !== "function") return { error: "Lens network access is unavailable" };
  return { preview: false, base, token, site, operation };
}

function apiEndpoint(settings) {
  const base = new URL(settings.base.href);
  base.pathname = `${base.pathname.replace(/\/+$/, "")}/v1/call/${encodeURIComponent(settings.site)}/${encodeURIComponent(settings.operation)}`;
  return base.href;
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
  if (Number.isFinite(course)) {
    let best = 181;
    headings.forEach((value, index) => {
      const difference = Math.abs(angleDelta(course, value));
      if (difference < best) { best = difference; start = index; }
    });
  }
  let travelled = 0;
  for (let index = start + 1; index < headings.length; index++) {
    const turn = angleDelta(headings[index - 1], headings[index]);
    const a = line[index], b = line[index + 1];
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
    .filter((point) => point.forward >= -15 && point.forward <= 1200)
    .sort((a, b) => a.forward - b.forward);
  return projected.map((point) => {
    const scale = 920 / (point.forward + 145);
    return { x: Math.max(45, Math.min(495, 270 + point.lateral * scale)), y: Math.max(42, Math.min(206, 204 - Math.sqrt(point.forward) * 6.2)), forward: point.forward };
  });
}
function drawTriangle(c, x, y, size = 12) {
  c.line(x, y - size, x - size * 0.72, y + size, { width: 3, tone: "text" });
  c.line(x - size * 0.72, y + size, x + size * 0.72, y + size, { width: 3, tone: "text" });
  c.line(x + size * 0.72, y + size, x, y - size, { width: 3, tone: "text" });
}
function drawHeader(c) {
  c.text(MODES[S.mode], 18, 18, { size: 16, tone: "quiet" });
  c.text(`${S.mode + 1}/3`, 522, 18, { size: 16, align: "right", tone: "quiet" });
  c.line(18, 34, 522, 34, { width: 2, tone: "quiet" });
}
function speedText() { return Number.isFinite(S.speedMph) ? String(Math.max(0, Math.round(S.speedMph))) : "--"; }
function limitText() { return Number.isFinite(S.limitMph) ? String(Math.round(S.limitMph)) : "--"; }
function bendLabel() { return S.bend ? `${S.bend.severity} ${S.bend.direction}  ${S.bend.distanceM} M` : "NO SHARP BEND AHEAD"; }

function drawSpeedCard(c) {
  c.number(speedText(), 35, 56, { height: 104, tone: "text" });
  c.text("MPH", 43, 181, { size: 19, tone: "quiet" });
  c.circle(430, 109, 48, { width: 3, tone: "text" });
  c.number(limitText(), 396, 88, { height: 40, tone: "peak" });
  c.text("LIMIT", 430, 164, { size: 16, align: "center", tone: "quiet" });
  if (S.bend && S.bend.distanceM <= 900) {
    c.icon(S.bend.direction === "LEFT" ? "left" : "right", 235, 58, { size: 24, tone: "peak" });
    c.text(bendLabel(), 256, 58, { size: 16, tone: "peak" });
  }
  c.text(S.roadName || "ROAD LIMIT", 300, 176, { size: 16, tone: "quiet" });
}

function drawRoadCard(c) {
  const points = S.fix ? projectRoad(S.fix) : [];
  if (points.length >= 2) {
    for (let index = 1; index < points.length; index++) {
      c.line(points[index - 1].x - 3, points[index - 1].y, points[index].x - 3, points[index].y, { width: 3, tone: "quiet" });
      c.line(points[index - 1].x + 3, points[index - 1].y, points[index].x + 3, points[index].y, { width: 3, tone: "quiet" });
      if (index % 2 === 0) c.line(points[index - 1].x, points[index - 1].y, points[index].x, points[index].y, { width: 2, tone: "trace" });
    }
    drawTriangle(c, 270, 184, 9);
    if (S.bend) {
      const mark = points.reduce((best, point) => Math.abs(point.forward - S.bend.distanceM) < Math.abs(best.forward - S.bend.distanceM) ? point : best, points[0]);
      const edgeX = Math.max(63, Math.min(477, mark.x - 24));
      c.icon(S.bend.direction === "LEFT" ? "left" : "right", edgeX, mark.y, { size: 26, tone: "peak" });
    }
  } else {
    c.text("ROAD PREVIEW NEEDS LIVE DATA", 270, 103, { size: 19, align: "center", tone: "quiet" });
    c.text(S.message.slice(0, 42), 270, 133, { size: 16, align: "center", tone: "quiet" });
    drawTriangle(c, 270, 184, 9);
  }
  c.number(speedText(), 16, 47, { height: 32, tone: "text" });
  c.text(`MPH  /  ${limitText()} LIMIT`, 522, 61, { size: 16, align: "right", tone: "text" });
  if (S.bend) c.text(`${S.bend.severity} ${S.bend.direction}  ${S.bend.distanceM} M`, 18, 82, { size: 16, tone: "peak" });
}

function drawQuietCard(c) {
  c.number(speedText(), 42, 68, { height: 76, tone: "text" });
  c.text("MPH", 46, 167, { size: 19, tone: "quiet" });
  c.circle(455, 111, 38, { width: 3, tone: "text" });
  c.number(limitText(), 432, 97, { height: 28, tone: "peak" });
  if (S.bend && S.bend.distanceM <= 650) {
    c.icon(S.bend.direction === "LEFT" ? "left" : "right", 282, 92, { size: 30, tone: "peak" });
    c.text(`${S.bend.severity} ${S.bend.direction}`, 318, 92, { size: 19, tone: "peak" });
    c.text(`${S.bend.distanceM} M`, 318, 124, { size: 16, tone: "quiet" });
  }
  c.text(S.roadName || "", 270, 189, { size: 16, align: "center", tone: "quiet" });
}

function draw() {
  iolocal.draw((c) => {
    drawHeader(c);
    if (S.mode === 0) drawSpeedCard(c);
    else if (S.mode === 1) drawRoadCard(c);
    else drawQuietCard(c);
    c.text("TURN OR PRESS  /  SWITCH CARD", 270, 215, { size: 16, align: "center", tone: "quiet" });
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
  if (settings.error) { S.message = settings.error; draw(); return; }
  const now = Date.now();
  if (!force && now - S.lastLookupAt < 30000) return;
  S.lastLookupAt = now;
  if (settings.preview) {
    S.speedMph = 38;
    parseSnapshot(demoSnapshot());
    S.message = "SYNTHETIC PREVIEW DATA";
    draw();
    return;
  }
  S.busy = true;
  try {
    const endpoint = apiEndpoint(settings);
    const response = await iolocal.fetch(endpoint, {
      method: "POST",
      headers: { Accept: "application/json", Authorization: `Bearer ${settings.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ args: { latitude: S.fix.latitude, longitude: S.fix.longitude, course: S.fix.course, radiusM: 900, speedUnit: "mph", sideOfRoad: "left" } }),
    });
    if (!response.ok) throw new Error(`Road-data service returned HTTP ${response.status}`);
    parseSnapshot(await response.json());
  } catch (error) {
    S.message = String(error?.message || "Road-data service unavailable").slice(0, 52);
  } finally { S.busy = false; draw(); }
}

function acceptFix(fix) {
  if (fix?.problem) { S.message = String(fix.problem).slice(0, 48); draw(); return; }
  if (!Number.isFinite(fix?.latitude) || !Number.isFinite(fix?.longitude)) return;
  S.fix = { latitude: fix.latitude, longitude: fix.longitude, course: Number.isFinite(fix.course) ? fix.course : null, time: Date.now() };
  S.speedMph = Number.isFinite(fix.speed) && fix.speed >= 0 ? fix.speed * 2.236936 : null;
  if (S.preview) { draw(); return; }
  draw();
  if (!S.lastLookupAt || Date.now() - S.lastLookupAt >= 30000) void refreshRoad();
}

function requestLocation() {
  S.preview = config().preview === true;
  if (S.preview) {
    acceptFix({ latitude: 51.50025, longitude: -0.12001, course: 2, speed: 17 });
    void refreshRoad(true);
    return;
  }
  if (typeof iolocal.location?.get !== "function") { S.message = "Location unavailable in this Lens build"; draw(); return; }
  S.message = "Waiting for location permission";
  draw();
  iolocal.location.get().then(acceptFix).catch((error) => {
    S.message = String(error?.message || "Location denied or unavailable").slice(0, 48);
    draw();
  });
}

iolocal.on("location", acceptFix);
iolocal.on("turn", (steps) => { S.mode = (S.mode + steps % MODES.length + MODES.length) % MODES.length; draw(); });
iolocal.on("press", () => { S.mode = (S.mode + 1) % MODES.length; draw(); });
iolocal.on("resume", () => { S.paused = false; requestLocation(); });
iolocal.on("pause", () => { S.paused = true; if (lookupTimer) clearTimeout(lookupTimer); lookupTimer = null; });
iolocal.on("stop", () => { S.paused = true; if (lookupTimer) clearTimeout(lookupTimer); lookupTimer = null; });
iolocal.on("settings", () => { S.lastLookupAt = 0; requestLocation(); });
draw();
requestLocation();
