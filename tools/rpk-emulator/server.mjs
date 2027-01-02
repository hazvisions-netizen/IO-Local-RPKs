#!/usr/bin/env node
// Loopback-only hosted RPK preview. Imported archives are inspected in memory and never saved.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const toolsDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(toolsDir, "..", "..");
const exampleRpk = path.join(repoRoot, "Latest RPK's Developed (Current Versions)", "Home Control", "home-control-0.6.6.rpk");
const flightExampleRpk = path.join(repoRoot, "Latest RPK's Developed (Current Versions)", "Flight Departures", "flight-departures-0.5.0.rpk");
const trainsExampleRpk = path.join(repoRoot, "Latest RPK's Developed (Current Versions)", "Trains", "trains-1.4.0.rpk");
const drivingHudExampleRpk = path.join(repoRoot, "Latest RPK's Developed (Current Versions)", "Driving HUD", "driving-hud-0.1.5.rpk");
const systemMonitorExampleRpk = path.join(repoRoot, "Latest RPK's Developed (Current Versions)", "System Monitor", "system-monitor-0.1.0.rpk");
const skyRadarExampleRpk = path.join(repoRoot, "Latest RPK's Developed (Current Versions)", "SkyRadar", "skyradar-0.1.5.rpk");
const compassExampleRpk = path.join(repoRoot, "Latest RPK's Developed (Current Versions)", "Compass", "compass-1.0.0.rpk");
const currencyExampleRpk = path.join(repoRoot, "Latest RPK's Developed (Current Versions)", "Currency", "currency-0.1.0.rpk");
const measureKitExampleRpk = path.join(repoRoot, "Latest RPK's Developed (Current Versions)", "MeasureKit", "measurekit-0.1.0.rpk");
const staticRoutes = new Map([
  ["/", [path.join(toolsDir, "index.html"), "text/html; charset=utf-8"]],
  ["/preview.js", [path.join(toolsDir, "emulator.js"), "text/javascript; charset=utf-8"]],
  ["/compass-example.rpk", [compassExampleRpk, "application/vnd.rayneo.rpk"]],
  ["/measurekit-example.rpk", [measureKitExampleRpk, "application/vnd.rayneo.rpk"]],
]);
const port = Number(process.argv[2] || 4173);
const maxArchiveBytes = 8 * 1024 * 1024;
const maxAppFileBytes = 4 * 1024 * 1024;
const maxUnpackedBytes = 8 * 1024 * 1024;
const galleryTargets = new Map([
  ["local.haz.home-control", "home-control-dashboard.png"],
  ["local.haz.flight-departures", "flight-departures-board.png"],
  ["local.haz.trains", "trains-route-board.png"],
  ["local.haz.driving-hud", new Map([
    ["speed-first", "driving-hud-speed-first.png"],
    ["road-preview", "driving-hud-road-preview.png"],
    ["quiet-glance", "driving-hud-quiet-glance.png"],
  ])],
  ["local.haz.flappy-wings", "flappy-io-title.png"],
  ["local.haz.rainwatch", new Map([
    ["home", "rainwatch-home.png"], ["graph", "rainwatch-graph.png"], ["hourly", "rainwatch-hourly.png"],
  ])],
  ["local.haz.star-finder", new Map([
    ["star-finder-calibrate", "star-finder-calibrate.png"], ["sky", "star-finder-sky.png"], ["find", "star-finder-find.png"], ["info", "star-finder-info.png"], ["tonight", "star-finder-tonight.png"],
  ])],
  ["local.haz.skyradar", new Map([
    ["radar", "skyradar-radar.png"], ["skyradar-sky", "skyradar-sky.png"], ["nearby", "skyradar-nearby.png"], ["details", "skyradar-details.png"],
  ])],
  ["local.haz.system-monitor", "system-monitor-pc.png"],
  ["local.haz.compass", "compass-main.png"],
  ["local.haz.currency", new Map([["currency-home", "currency-home.png"], ["currency-table", "currency-table.png"], ["currency-fees", "currency-fees.png"]])],
  ["local.haz.gyropaint", new Map([
    ["home", "gyropaint-home.png"],
    ["canvas", "gyropaint-canvas.png"],
  ])],
  ["org.iolocal.measurekit", new Map([
    ["measurekit-calibration", "measurekit-calibration.png"],
    ["measurekit-menu", "measurekit-menu.png"],
    ["measurekit-level", "measurekit-level.png"],
    ["measurekit-result", "measurekit-result.png"],
    ["measurekit-history", "measurekit-history.png"],
  ])],
]);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Port must be between 1 and 65535");

function extractApp(archive) {
  const floor = Math.max(0, archive.length - 22 - 65535);
  let endAt = -1;
  for (let at = archive.length - 22; at >= floor; at--) {
    if (archive.readUInt32LE(at) === 0x06054b50) { endAt = at; break; }
  }
  if (endAt < 0 || endAt + 22 > archive.length) throw new Error("This file is not a supported RPK ZIP archive");
  const disk = archive.readUInt16LE(endAt + 4), directoryDisk = archive.readUInt16LE(endAt + 6);
  const diskCount = archive.readUInt16LE(endAt + 8), entryCount = archive.readUInt16LE(endAt + 10);
  const directorySize = archive.readUInt32LE(endAt + 12), directoryStart = archive.readUInt32LE(endAt + 16);
  if (disk || directoryDisk || diskCount !== entryCount || entryCount > 256 || directoryStart + directorySize > endAt) {
    throw new Error("Multi-disk, ZIP64 or oversized app archives are not supported");
  }
  const files = new Map();
  let cursor = directoryStart, unpackedTotal = 0;
  for (let i = 0; i < entryCount; i++) {
    if (cursor + 46 > archive.length || archive.readUInt32LE(cursor) !== 0x02014b50) throw new Error("RPK directory is damaged");
    const flags = archive.readUInt16LE(cursor + 8), method = archive.readUInt16LE(cursor + 10);
    const checksum = archive.readUInt32LE(cursor + 16), packedSize = archive.readUInt32LE(cursor + 20);
    const plainSize = archive.readUInt32LE(cursor + 24), nameSize = archive.readUInt16LE(cursor + 28);
    const extraSize = archive.readUInt16LE(cursor + 30), commentSize = archive.readUInt16LE(cursor + 32);
    const localAt = archive.readUInt32LE(cursor + 42);
    const recordEnd = cursor + 46 + nameSize + extraSize + commentSize;
    if (recordEnd > archive.length || flags & 1 || ![0, 8].includes(method)) throw new Error("Encrypted or unsupported ZIP entries are not allowed");
    const name = new TextDecoder("utf-8", { fatal: true }).decode(archive.subarray(cursor + 46, cursor + 46 + nameSize));
    cursor = recordEnd;
    if (name.endsWith("/")) continue;
    if (plainSize > maxAppFileBytes || unpackedTotal + plainSize > maxUnpackedBytes) throw new Error("RPK unpacks beyond the preview size limit");
    if (localAt + 30 > archive.length || archive.readUInt32LE(localAt) !== 0x04034b50) throw new Error("RPK file record is damaged");
    const localNameSize = archive.readUInt16LE(localAt + 26), localExtraSize = archive.readUInt16LE(localAt + 28);
    const bodyAt = localAt + 30 + localNameSize + localExtraSize, bodyEnd = bodyAt + packedSize;
    if (bodyEnd > archive.length) throw new Error("RPK file data is truncated");
    const packed = archive.subarray(bodyAt, bodyEnd);
    const plain = method === 0 ? Buffer.from(packed) : zlib.inflateRawSync(packed, { maxOutputLength: maxAppFileBytes });
    if (plain.length !== plainSize || zlib.crc32(plain) !== checksum) throw new Error(`RPK file failed its integrity check: ${name}`);
    unpackedTotal += plain.length;
    if (name === "manifest.json" || name === "main.js") {
      if (files.has(name)) throw new Error(`RPK contains a duplicate ${name}`);
      files.set(name, plain);
    }
  }
  if (!files.has("manifest.json") || !files.has("main.js")) throw new Error("RPK must contain manifest.json and main.js at its root");
  let manifest;
  try { manifest = JSON.parse(files.get("manifest.json").toString("utf8")); }
  catch { throw new Error("RPK manifest.json is not valid JSON"); }
  if (!manifest || typeof manifest.package !== "string" || typeof manifest.name !== "string") throw new Error("RPK manifest is missing its app identity");
  return { manifest, source: files.get("main.js").toString("utf8") };
}

function respondJson(response, status, value) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(JSON.stringify(value));
}

async function readBody(request) {
  const parts = [];
  let size = 0;
  for await (const part of request) {
    size += part.length;
    if (size > maxArchiveBytes) throw new Error("RPK is larger than the 8 MB preview limit");
    parts.push(part);
  }
  if (!size) throw new Error("Choose an RPK file first");
  return Buffer.concat(parts, size);
}

async function readSmallJson(request) {
  const parts = []; let size = 0;
  for await (const part of request) {
    size += part.length;
    if (size > 16 * 1024) throw new Error("Live request is too large");
    parts.push(part);
  }
  try { return JSON.parse(Buffer.concat(parts).toString("utf8")); }
  catch { throw new Error("Live request was not valid JSON"); }
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://127.0.0.1:${port}`);
  if (request.headers.origin && request.headers.origin !== `http://127.0.0.1:${port}`) {
    response.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" }).end("This preview accepts requests only from its local page");
    return;
  }
  if (request.method === "POST" && url.pathname === "/load-rpk") {
    try { respondJson(response, 200, extractApp(await readBody(request))); }
    catch (error) { respondJson(response, 400, { error: String(error?.message || "Could not read RPK") }); }
    return;
  }
  if (request.method === "POST" && url.pathname === "/save-gallery-preview") {
    try {
      const app = url.searchParams.get("app"), galleryTarget = galleryTargets.get(app);
      const filename = galleryTarget instanceof Map ? galleryTarget.get(url.searchParams.get("screen")) : galleryTarget;
      if (!filename) throw new Error("This app has no gallery screenshot target");
      const image = await readBody(request);
      if (image.length < 8 || !image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) throw new Error("Only a valid PNG screenshot can be saved");
      const target = path.join(repoRoot, "screenshots", "apps", filename);
      fs.writeFileSync(target, image, { flag: "w" });
      respondJson(response, 200, { path: `screenshots/apps/${filename}` });
    } catch (error) { respondJson(response, 400, { error: String(error?.message || "Could not save gallery screenshot") }); }
    return;
  }
  if (request.method === "POST" && url.pathname === "/aviationstack") {
    try {
      const body = await readSmallJson(request);
      const target = new URL(body.url);
      if (body.method !== "GET" || target.protocol !== "https:" || target.hostname !== "api.aviationstack.com" || !["/v1/airports", "/v1/timetable"].includes(target.pathname) || target.username || target.password || target.port) {
        throw new Error("Only Aviationstack HTTPS airport and timetable GET requests are allowed");
      }
      const upstream = await fetch(target, { method: "GET", redirect: "error", signal: AbortSignal.timeout(15000), headers: { Accept: "application/json" } });
      const text = await upstream.text();
      if (text.length > 1024 * 1024) throw new Error("Aviationstack response exceeds 1 MB");
      response.writeHead(upstream.status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }).end(text);
    } catch (error) {
      respondJson(response, 502, { error: String(error?.message || "Aviationstack request failed") });
    }
    return;
  }
  if (request.method === "GET" && url.pathname === "/home-control-example.rpk") {
    try {
      const data = fs.readFileSync(exampleRpk);
      response.writeHead(200, { "Content-Type": "application/vnd.rayneo.rpk", "Content-Length": data.length, "Cache-Control": "no-store" }).end(data);
    } catch { response.writeHead(404).end("Home Control example package not found"); }
    return;
  }
  if (request.method === "GET" && url.pathname === "/flight-departures-example.rpk") {
    try {
      const data = fs.readFileSync(flightExampleRpk);
      response.writeHead(200, { "Content-Type": "application/vnd.rayneo.rpk", "Content-Length": data.length, "Cache-Control": "no-store" }).end(data);
    } catch { response.writeHead(404).end("Flight Departures example package not found"); }
    return;
  }
  if (request.method === "GET" && url.pathname === "/trains-example.rpk") {
    try {
      const data = fs.readFileSync(trainsExampleRpk);
      response.writeHead(200, { "Content-Type": "application/vnd.rayneo.rpk", "Content-Length": data.length, "Cache-Control": "no-store" }).end(data);
    } catch { response.writeHead(404).end("Trains example package not found"); }
    return;
  }
  if (request.method === "GET" && url.pathname === "/driving-hud-example.rpk") {
    try {
      const data = fs.readFileSync(drivingHudExampleRpk);
      response.writeHead(200, { "Content-Type": "application/vnd.rayneo.rpk", "Content-Length": data.length, "Cache-Control": "no-store" }).end(data);
    }
    catch { response.writeHead(404).end("Driving HUD example package not found"); }
    return;
  }
  if (request.method === "GET" && url.pathname === "/system-monitor-example.rpk") {
    try {
      const data = fs.readFileSync(systemMonitorExampleRpk);
      response.writeHead(200, { "Content-Type": "application/vnd.rayneo.rpk", "Content-Length": data.length, "Cache-Control": "no-store" }).end(data);
    } catch { response.writeHead(404).end("System Monitor example package not found"); }
    return;
  }
  if (request.method === "GET" && url.pathname === "/currency-example.rpk") {
    try {
      const data = fs.readFileSync(currencyExampleRpk);
      response.writeHead(200, { "Content-Type": "application/vnd.rayneo.rpk", "Content-Length": data.length, "Cache-Control": "no-store" }).end(data);
    } catch { response.writeHead(404).end("Currency example package not found"); }
    return;
  }
  if (request.method === "GET" && url.pathname === "/skyradar-example.rpk") {
    try {
      const data = fs.readFileSync(skyRadarExampleRpk);
      response.writeHead(200, { "Content-Type": "application/vnd.rayneo.rpk", "Content-Length": data.length, "Cache-Control": "no-store" }).end(data);
    } catch { response.writeHead(404).end("SkyRadar example package not found"); }
    return;
  }
  const target = staticRoutes.get(url.pathname);
  if (request.method !== "GET" || !target) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
    return;
  }
  try {
    const body = fs.readFileSync(target[0]);
    response.writeHead(200, {
      "Content-Type": target[1],
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    }).end(body);
  } catch { response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" }).end("Preview file unavailable"); }
});
server.listen(port, "127.0.0.1", () => console.log(`IO-Local RPK preview: http://127.0.0.1:${port}`));
