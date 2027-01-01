import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const folder = path.dirname(fileURLToPath(import.meta.url));
const source = fs.readFileSync(path.join(folder, "main.js"), "utf8");
const manifest = JSON.parse(fs.readFileSync(path.join(folder, "manifest.json"), "utf8"));

function createApp(overrides = {}) {
  const handlers = new Map();
  const notices = [];
  let commands = [];
  const settings = { previewMode: true, refreshMinutes: 15, coordinates: "", location: "", rainNotice: false, noticeLeadMinutes: 10, ...overrides };
  const iolocal = {
    settings: { get: key => settings[key] },
    on: (name, handler) => handlers.set(name, handler),
    fetch: overrides.fetch || (async () => { throw new Error("Synthetic preview must not fetch"); }),
    location: { get: async () => { throw new Error("Preview must not request location"); } },
    notice: { at: (when, text) => notices.push({ when, text }), cancel: () => notices.push({ cancelled: true }) },
    draw: work => {
      commands = [];
      const c = {};
      for (const type of ["text", "line", "rect", "circle", "brackets"]) c[type] = (...args) => commands.push({ type, args });
      work(c);
    },
  };
  vm.runInNewContext(source, { iolocal, setInterval: () => 1, clearInterval() {}, setTimeout, clearTimeout, Date, Math, Number, String, Promise, Error });
  return { handlers, settings, commands: () => commands, notices };
}

test("manifest declares only documented location, speech and Open-Meteo access", () => {
  assert.deepEqual(manifest.permissions, ["iolocal.location", "iolocal.listen", "iolocal.notice"]);
  assert.deepEqual(manifest.networkHosts, ["api.open-meteo.com", "geocoding-api.open-meteo.com"]);
  assert.equal(manifest.package, "local.haz.rainwatch");
});

test("opt-in rain notice schedules one forecast-based Lens notice", async () => {
  const app = createApp({ rainNotice: true });
  await new Promise(resolve => setImmediate(resolve));
  const scheduled = app.notices.filter(item => Number.isFinite(item.when));
  assert.equal(scheduled.length, 1);
  assert.match(scheduled[0].text, /forecast rain in/);
  assert.ok(scheduled[0].when > Date.now());
});

test("network failure remains visible on the home screen", async () => {
  const app = createApp({ previewMode: false, coordinates: "51.507,-0.128", fetch: async () => { throw new Error("offline fixture"); } });
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(app.commands().some(x => x.type === "text" && x.args[0] === "offline fixture"));
});

test("synthetic preview renders at the home screen without sensor or network calls", async () => {
  const app = createApp();
  await new Promise(resolve => setImmediate(resolve));
  const text = app.commands().filter(x => x.type === "text").map(x => x.args[0]);
  assert.ok(text.includes("SYNTHETIC"));
  assert.ok(text.some(x => String(x).includes("RAIN LIKELY IN")));
  assert.ok(text.includes("Forecast estimate · not a rain observation"));
});

test("Crown rotation visits graph and hourly forecast, then Crown press returns home", async () => {
  const app = createApp();
  await new Promise(resolve => setImmediate(resolve));
  app.handlers.get("turn")(1);
  assert.ok(app.commands().some(x => x.type === "text" && x.args[0] === "PRECIPITATION · NEXT 60 MIN"));
  app.handlers.get("turn")(1);
  assert.ok(app.commands().some(x => x.type === "text" && x.args[0] === "HOURLY OUTLOOK"));
  app.handlers.get("press")();
  assert.ok(app.commands().some(x => x.type === "text" && x.args[0] === "SYNTHETIC LONDON"));
});
