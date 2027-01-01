import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";

const manifest = JSON.parse(fs.readFileSync(new URL("./manifest.json", import.meta.url), "utf8"));
const source = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");
function run(settings = { previewMode: true, radiusNm: "10" }) {
  const handlers = new Map(), frames = [], calls = [];
  const drawProxy = new Proxy({}, { get: (_, key) => (...args) => frames.at(-1).push([String(key), ...args]) });
  const iolocal = {
    settings: { get: key => settings[key] },
    on: (event, fn) => handlers.set(event, fn),
    draw: fn => { frames.push([]); fn(drawProxy); },
    motion: { start() {}, stop() {} }, heading: { stop() {} },
    location: { get: async () => ({ latitude: 51.5, longitude: -0.1, altitude: 20 }) },
    fetch: async (url, options) => { calls.push([url, options]); return { ok: true, json: async () => ({ ac: [] }) }; },
  };
  const app = vm.runInNewContext(`${source}\n;({S, normalizeAircraft, deriveAircraft, distanceBearing, onTurn, onPress, loadAircraft})`, { iolocal, Date, Math, Number, String, Array, Map, Set, Object, Promise, Error, setInterval: () => 1, clearInterval() {} });
  return { handlers, frames, calls, app, iolocal };
}

test("manifest has three cards, only needed permissions, and synthetic preview", () => {
  assert.equal(manifest.version, "0.1.0");
  assert.deepEqual(manifest.permissions, ["iolocal.location", "iolocal.heading", "iolocal.motion"]);
  assert.equal(manifest.settings.find(x => x.key === "previewMode").default, true);
  assert.ok(manifest.settings.some(x => x.key === "receiverAddress" && x.kind === "address"));
});

test("preview loads fictional aircraft and Crown switches all three cards", () => {
  const app = run();
  assert.equal(app.app.S.card, 0);
  assert.equal(app.app.S.aircraft.length, 4);
  app.handlers.get("turn")(1); assert.equal(app.app.S.card, 1);
  app.handlers.get("turn")(1); assert.equal(app.app.S.card, 2);
  app.handlers.get("turn")(1); assert.equal(app.app.S.card, 2);
  app.handlers.get("turn")(1); assert.equal(app.app.S.card, 2);
  app.handlers.get("press")(); assert.equal(app.app.S.card, 0);
  assert.match(app.frames.at(-1).flat().join(" "), /SELECTED AIRCRAFT/);
});

test("geodesy and ADS-B normalization retain valid observations and sort proximity", () => {
  const app = run();
  const rows = app.app.normalizeAircraft([
    { hex: "a", flight: "FAR1", lat: 52, lon: 0, alt_baro: 10000, gs: 300, track: 92 },
    { hex: "b", flight: "NEAR2", lat: 51.51, lon: -0.1, alt_baro: 8000 },
    { hex: "bad", lat: 999, lon: 0 },
  ]);
  assert.equal(rows.length, 2);
  const derived = app.app.deriveAircraft(rows);
  assert.equal(derived[0].flight, "NEAR2");
  assert.ok(derived[1].distanceNm > derived[0].distanceNm);
  assert.ok(derived[1].bearing >= 0 && derived[1].bearing < 360);
  assert.ok(Math.abs(app.app.distanceBearing({ lat: 0, lon: 0 }, { lat: 0, lon: 1 }).distanceNm - 60) < 0.1);
});

test("manual receiver is user-entered and fetches only its documented tar1090 path", async () => {
  const app = run({ previewMode: false, automaticLocation: false, latitude: 51.5, longitude: -0.1, source: "receiver", receiverAddress: "https://receiver.example", radiusNm: "10" });
  await app.app.loadAircraft(0);
  assert.equal(app.calls.length, 1);
  assert.equal(app.calls[0][0], "https://receiver.example/tar1090/data/aircraft.json");
});

test("nearby list scrolls by Crown and press opens the radar details", () => {
  const app = run();
  app.app.S.card = 2;
  app.handlers.get("turn")(1);
  assert.equal(app.app.S.card, 2);
  assert.equal(app.app.S.selected, 1);
  app.handlers.get("press")();
  assert.equal(app.app.S.card, 0);
  app.app.S.card = 0;
  app.handlers.get("press")();
  assert.equal(app.app.S.selected, 2);
});
