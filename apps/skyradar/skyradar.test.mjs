import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";

const manifest = JSON.parse(fs.readFileSync(new URL("./manifest.json", import.meta.url), "utf8"));
const source = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");
function run(settings = { previewMode: true, radiusNm: "10" }) {
  const handlers = new Map(), frames = [], calls = [];
  const motion = { starts: 0, stops: 0 };
  const drawProxy = new Proxy({}, { get: (_, key) => (...args) => {
    if (key === "text" && !["trace", "quiet", "text", "peak"].includes(args[3]?.tone)) throw new Error(`Unsupported text tone: ${args[3]?.tone}`);
    if (["line", "rect", "circle"].includes(key)) {
      if (!Number.isInteger(args.at(-1)?.width) || args.at(-1).width < 2 || args.at(-1).width > 6) throw new Error(`Unsupported ${key} width: ${args.at(-1)?.width}`);
      if (!["trace", "quiet", "text", "peak"].includes(args.at(-1)?.tone)) throw new Error(`Unsupported ${key} tone: ${args.at(-1)?.tone}`);
    }
    frames.at(-1).push([String(key), ...args]);
  } });
  const iolocal = {
    settings: { get: key => settings[key] },
    on: (event, fn) => handlers.set(event, fn),
    draw: fn => { frames.push([]); fn(drawProxy); },
    motion: { start() { motion.starts++; }, stop() { motion.stops++; } }, heading: { stop() {} },
    location: { get: async () => ({ latitude: 51.5, longitude: -0.1, altitude: 20 }) },
    fetch: async (url, options) => { calls.push([url, options]); return { ok: true, json: async () => ({ ac: [] }) }; },
  };
  const app = vm.runInNewContext(`${source}\n;({S, normalizeAircraft, deriveAircraft, distanceBearing, onTurn, onPress, onMotion, radarRotation, syncMotion, loadAircraft, parseRouteHint, draw})`, { iolocal, Date, Math, Number, String, Array, Map, Set, Object, Promise, Error, setInterval: () => 1, clearInterval() {} });
  return { handlers, frames, calls, app, iolocal, motion };
}

test("manifest has three cards, only needed permissions, and synthetic preview", () => {
  assert.equal(manifest.version, "0.1.5");
  assert.deepEqual(manifest.permissions, ["iolocal.location", "iolocal.heading", "iolocal.motion"]);
  assert.equal(manifest.settings.find(x => x.key === "previewMode").default, false);
  assert.ok(manifest.settings.some(x => x.key === "receiverAddress" && x.kind === "address"));
  assert.equal(manifest.settings.find(x => x.key === "orientation").default, "heading");
});

test("looking up increases pitch and Radar View rotates to the wearer pointing direction", () => {
  const app = run({ previewMode: true, radiusNm: "10", orientation: "heading" });
  app.app.S.pitch = 0;
  app.app.S.heading = 90;
  const beforeMotion = app.frames.length;
  app.app.onMotion({ rate: 25, samples: [[0, 0, 0, 1, 0, 1]] });
  assert.ok(app.app.S.pitch > 0);
  assert.ok(app.frames.length > beforeMotion);
  assert.ok(app.app.S.yaw < 0);
  assert.ok(Math.abs(app.app.radarRotation() - (90 + app.app.S.yaw)) < 1e-9);
  app.app.S.yaw = 15;
  assert.equal(app.app.radarRotation(), 105);
  app.app.S.card = 0;
  app.app.draw();
  assert.ok(app.frames.at(-1).some(command => command[0] === "text" && command[1] === "ESE"));
});

test("pointing-up Radar View keeps head motion active and releases it on other cards", () => {
  const app = run({ previewMode: false, automaticLocation: false, latitude: 0, longitude: 0, orientation: "heading" });
  assert.equal(app.motion.starts, 1);
  app.app.S.card = 2;
  app.app.syncMotion();
  assert.equal(app.motion.stops, 1);
  app.app.S.card = 0;
  app.app.syncMotion();
  assert.equal(app.motion.starts, 2);
});

test("preview loads fictional aircraft and Crown switches all three cards", () => {
  const app = run();
  assert.equal(app.app.S.card, 0);
  assert.equal(app.app.S.aircraft.length, 4);
  app.handlers.get("turn")(1); assert.equal(app.app.S.card, 1);
  app.handlers.get("turn")(1); assert.equal(app.app.S.card, 2);
  app.handlers.get("turn")(1); assert.equal(app.app.S.card, 2);
  app.handlers.get("turn")(3);
  app.handlers.get("press")(); assert.equal(app.app.S.card, 0);
  assert.match(app.frames.at(-1).flat().join(" "), /SELECTED AIRCRAFT/);
});

test("all three cards and detail screens draw with supported Lens text tones", () => {
  const app = run();
  app.app.S.aircraft = app.app.deriveAircraft(app.app.normalizeAircraft([
    { hex: "tone01", flight: "TEST01", lat: 0.03, lon: -0.07, alt_baro: 12500, gs: 320, track: 245 },
  ]));
  for (const card of [0, 1, 2]) {
    app.app.S.card = card;
    app.app.S.details = false;
    app.app.draw();
  }
  app.app.S.card = 2;
  app.app.S.details = true;
  app.app.draw();
  app.app.S.detailPage = 1;
  app.app.draw();
});

test("geodesy and ADS-B normalization retain valid observations and sort proximity", () => {
  const app = run();
  const rows = app.app.normalizeAircraft([
    { hex: "a", flight: "FAR1", lat: 0.2, lon: 0.1, alt_baro: 10000, gs: 300, track: 92 },
    { hex: "b", flight: "NEAR2", lat: 0.01, lon: 0.01, alt_baro: 8000 },
    { hex: "bad", lat: 999, lon: 0 },
  ]);
  assert.equal(rows.length, 2);
  const derived = app.app.deriveAircraft(rows);
  assert.equal(derived[0].flight, "NEAR2");
  assert.ok(derived[1].distanceNm > derived[0].distanceNm);
  assert.ok(derived[1].bearing >= 0 && derived[1].bearing < 360);
  assert.ok(Math.abs(app.app.distanceBearing({ lat: 0, lon: 0 }, { lat: 0, lon: 1 }).distanceNm - 60) < 0.1);
});

test("stale aircraft are filtered and route hints are parsed without claiming certainty", () => {
  const app = run();
  const rows = app.app.normalizeAircraft([
    { hex: "new", flight: "ABC123", lat: 51, lon: 0, seen_pos: 4 },
    { hex: "old", flight: "OLD123", lat: 51, lon: 0, seen_pos: 121 },
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].flight, "ABC123");
  assert.equal(app.app.parseRouteHint([{ callsign: "ABC123", _airport_codes_iata: "AAA-BBB" }], "ABC123"), "AAA-BBB");
  assert.equal(app.app.parseRouteHint([], "ABC123"), "");
});

test("manual receiver is user-entered and fetches only its documented tar1090 path", async () => {
  const app = run({ previewMode: false, automaticLocation: false, latitude: 0, longitude: 0, source: "receiver", receiverAddress: "https://receiver.example", radiusNm: "10" });
  await app.app.loadAircraft(0);
  assert.equal(app.calls.length, 1);
  assert.equal(app.calls[0][0], "https://receiver.example/tar1090/data/aircraft.json");
});

test("ADS-B.fi uses the documented v3 geographic endpoint", async () => {
  const app = run({ previewMode: false, automaticLocation: false, latitude: 0, longitude: 0, source: "adsbfi", radiusNm: "25" });
  await app.app.loadAircraft(0);
  assert.equal(app.calls[0][0], "https://opendata.adsb.fi/api/v3/lat/0.00000/lon/0.00000/dist/25");
});

test("nearby list scrolls, opens details, and offers a reachable return to radar", () => {
  const app = run();
  app.app.S.card = 2;
  app.handlers.get("turn")(1);
  assert.equal(app.app.S.card, 2);
  assert.equal(app.app.S.selected, 1);
  app.handlers.get("press")();
  assert.equal(app.app.S.details, true);
  app.handlers.get("press")();
  assert.equal(app.app.S.details, false);
  app.app.S.selected = 4;
  app.handlers.get("press")();
  assert.equal(app.app.S.card, 0);
  app.app.S.card = 0;
  app.handlers.get("press")();
  assert.equal(app.app.S.selected, 1);
});
