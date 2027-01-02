import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";

const source = fs.readFileSync(new URL("./emulator.js", import.meta.url), "utf8");
const start = source.indexOf("function workerBootstrap(manifest, settings) {");
const end = source.indexOf("\nfunction runApp()", start);
assert.ok(start >= 0 && end > 1, "workerBootstrap should be present");
const workerBootstrap = vm.runInNewContext(`(function(){let aviationLiveOptIn=false;return (${source.slice(start, end)});})()`);
const optionsStart = source.indexOf("const homeControlEntities = [");
const optionsEnd = source.indexOf("\nfunction say(", optionsStart);
assert.ok(optionsStart >= 0 && optionsEnd > optionsStart, "preview fixture options should be present");
const dynamicOptionsFor = vm.runInNewContext(`(()=>{${source.slice(optionsStart, optionsEnd)};return dynamicOptionsFor;})()`);

test("generated worker scripts parse for each supported RPK", () => {
  for (const packageId of ["local.haz.flappy-wings", "local.haz.flight-departures", "local.haz.trains", "local.haz.home-control", "local.haz.driving-hud", "local.haz.system-monitor", "local.haz.currency"]) {
    const worker = workerBootstrap({ package: packageId, name: "Preview", version: "1.0.0", settings: [] }, {});
    assert.doesNotThrow(() => new vm.Script(`${worker}\n;(()=>{})();`), packageId);
  }
});

test("Currency emulator uses a synthetic Frankfurter fixture and fixed screenshot targets", () => {
  assert.match(source, /const currencyPreview = preview\.manifest\.package === "local\.haz\.currency"/);
  assert.match(source, /currencyPreview&&method==="GET"&&parsed\.hostname==="api\.frankfurter\.dev"&&parsed\.pathname==="\/v2\/rates"/);
  assert.match(source, /currencyPreview&&method==="GET"&&parsed\.hostname==="api\.frankfurter\.dev"&&parsed\.pathname==="\/v2\/currencies"/);
  assert.match(source, /load-currency-example/);
  const html = fs.readFileSync(new URL("./index.html", import.meta.url), "utf8");
  for (const target of ["currency-home", "currency-table", "currency-fees"]) assert.match(html, new RegExp(`value="${target}"`));
  const server = fs.readFileSync(new URL("./server.mjs", import.meta.url), "utf8");
  for (const target of ["currency-home.png", "currency-table.png", "currency-fees.png"]) assert.ok(server.includes(target));
  assert.match(server, /currency-example\.rpk/);
});

test("synthetic gyro widget sends motion only to apps declaring the permission", () => {
  const html = fs.readFileSync(new URL("./index.html", import.meta.url), "utf8");
  assert.match(html, /id="gyro-joystick"/);
  assert.match(html, /id="gyro-roll"/);
  assert.match(source, /send\("motion", \{ pitch: gyro\.pitch, yaw: gyro\.yaw, roll: gyro\.roll \}\)/);
  assert.match(source, /preview\.manifest\.permissions\?\.includes\("iolocal\.motion"\)/);
  const allowed = workerBootstrap({ package: "local.test.motion", name: "Motion", version: "1", permissions: ["iolocal.motion"], settings: [] }, {});
  const denied = workerBootstrap({ package: "local.test.motion", name: "Motion", version: "1", permissions: [], settings: [] }, {});
  assert.match(allowed, /motion:\{start:async\(\)=>\{\},stop:async\(\)=>\{\}\}/);
  assert.match(allowed, /preview\.manifest\.permissions\?\.includes\("iolocal\.motion"\)/);
  assert.match(denied, /preview\.manifest\.permissions\?\.includes\("iolocal\.motion"\)/);
  assert.match(fs.readFileSync(new URL("./README.md", import.meta.url), "utf8"), /Synthetic gyro.*pitch and yaw/s);
});

test("Driving HUD preview receives only a synthetic mode preset", () => {
  assert.match(source, /function drivingHudDemo\(manifest\)/);
  assert.match(source, /return \{ previewMode: true \}/);
  assert.match(source, /load-driving-hud-example/);
  assert.match(source, /options\.height \|\| 28/);
  assert.match(fs.readFileSync(new URL("./README.md", import.meta.url), "utf8"), /fictional GPS speed, speed limit and road geometry/);
});

test("Flight Departures preview exposes only labelled synthetic quick-airport options", () => {
  assert.match(source, /const flightAirportOptions = \[/);
  assert.match(source, /Synthetic preview list matching the app's common airports/);
  assert.match(source, /does not call app action callbacks/);
});

test("Trains preview uses station fixtures and never Home Control entities", () => {
  const stations = dynamicOptionsFor("local.haz.trains", { key: "stations", kind: "pick" });
  const originChoices = dynamicOptionsFor("local.haz.trains", { key: "originStation", kind: "choice", list: "stations" });
  assert.ok(stations.some((station) => station.value === "LST" && station.label === "London Liverpool Street"));
  assert.deepEqual(JSON.parse(JSON.stringify(stations)), JSON.parse(JSON.stringify(originChoices)));
  assert.equal(stations.some((station) => station.value.startsWith("switch.") || station.value.startsWith("light.") || station.value.startsWith("climate.") || station.value.startsWith("alarm_")), false);
  assert.equal(dynamicOptionsFor("local.haz.home-control", { key: "stations", kind: "pick" }), null);
});

test("Home Control preview defaults to Clean Folder View and includes separate synthetic AC choices", () => {
  const source = fs.readFileSync(new URL("./emulator.js", import.meta.url), "utf8");
  assert.match(source, /dashboard: "clean-folder-view"/);
  const aircons = dynamicOptionsFor("local.haz.home-control", { key: "airconEntities", kind: "pick", group: "Climate" });
  assert.deepEqual(JSON.parse(JSON.stringify(aircons.map(({ value }) => value))), ["climate.ac_lounge", "climate.ac_bedroom"]);
  assert.equal(dynamicOptionsFor("local.haz.flight-departures", { key: "airconEntities", kind: "pick" }), null);
  const worker = workerBootstrap({ package: "local.haz.home-control", name: "Preview", version: "0.6.0", settings: [] }, { airconEntities: ["climate.ac_lounge", "climate.ac_bedroom"] });
  assert.match(worker, /climate\.ac_lounge/);
  assert.match(worker, /climate\.ac_bedroom/);
});


test("Driving HUD gallery export has a separate target for all three synthetic cards", () => {
  assert.match(source, /gallery-screen/);
  assert.match(source, /save-gallery-preview/);
  const server = fs.readFileSync(new URL("./server.mjs", import.meta.url), "utf8");
  for (const name of ["driving-hud-speed-first.png", "driving-hud-road-preview.png", "driving-hud-quiet-glance.png"]) assert.ok(server.includes(name));
});

test("Star Finder gallery export has fixed targets for calibration and all four app screens", () => {
  const server = fs.readFileSync(new URL("./server.mjs", import.meta.url), "utf8");
  for (const name of ["star-finder-calibrate.png", "star-finder-sky.png", "star-finder-find.png", "star-finder-info.png", "star-finder-tonight.png"]) assert.ok(server.includes(name));
  const html = fs.readFileSync(new URL("./index.html", import.meta.url), "utf8");
  for (const value of ["star-finder-calibrate", "sky", "find", "info", "tonight"]) assert.ok(html.includes(`value="${value}"`));
});

test("System Monitor uses separate synthetic entity choices for each dashboard category", () => {
  const pc = dynamicOptionsFor("local.haz.system-monitor", { key: "pcCpu", kind: "choice", group: "PC" });
  const extra = dynamicOptionsFor("local.haz.system-monitor", { key: "extras", kind: "pick" });
  assert.ok(pc.some((item) => item.value === "sensor.pc_cpu"));
  assert.equal(pc.some((item) => item.value === "sensor.server_cpu"), false);
  assert.ok(extra.some((item) => item.value === "sensor.pihole_blocked"));
  const worker = workerBootstrap({ package: "local.haz.system-monitor", name: "Preview", version: "0.1.0", settings: [] }, { pcCpu: "sensor.pc_cpu" });
  assert.match(worker, /sensor\.pc_cpu/);
  assert.match(worker, /sensor\.last_download/);
  assert.match(source, /Synthetic Home Assistant sensors only/);
  const server = fs.readFileSync(new URL("./server.mjs", import.meta.url), "utf8");
  assert.match(server, /system-monitor-pc\.png/);
});
