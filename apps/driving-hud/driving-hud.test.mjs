import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";

const manifest = JSON.parse(fs.readFileSync(new URL("./manifest.json", import.meta.url), "utf8"));
const source = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");

function run(settings = { previewMode: true }) {
  const handlers = new Map(), frames = [];
  const drawing = new Proxy({}, { get: (_, name) => (...args) => frames.at(-1).push([String(name), ...args]) });
  const iolocal = {
    app: { id: manifest.package }, settings: { get: (key) => settings[key], missing: [] },
    on: (name, fn) => handlers.set(name, fn),
    draw: (fn) => { frames.push([]); fn(drawing); },
    location: { get: async () => ({ latitude: 51.50025, longitude: -0.12001, course: 2, speed: 17 }) },
  };
  vm.runInNewContext(source, { iolocal, URL, Date, Math, Number, String, Array, Set, Promise, setTimeout, clearTimeout });
  return { handlers, frames, iolocal };
}

test("manifest declares location and heading and the three user-selectable HUD cards", () => {
  assert.deepEqual(manifest.permissions, ["iolocal.location", "iolocal.heading"]);
  assert.equal(manifest.networkHosts, undefined);
  assert.ok(manifest.settings.some((setting) => setting.key === "previewMode" && setting.default === false));
  assert.match(source, /SPEED FIRST/);
  assert.match(source, /ROAD PREVIEW/);
  assert.match(source, /QUIET GLANCE/);
});

test("synthetic preview starts with speed and bends, then Crown presses switch all three cards", async () => {
  const app = run();
  await new Promise((resolve) => setTimeout(resolve, 0));
  const text = app.frames.at(-1).flat().join(" ");
  assert.match(text, /SPEED FIRST/);
  assert.match(text, /38/);
  assert.match(text, /55/);
  assert.match(text, /BEND LEFT/);
  assert.match(text, /Synthetic A-road/);
  app.handlers.get("press")();
  assert.match(app.frames.at(-1).flat().join(" "), /ROAD PREVIEW/);
  app.handlers.get("press")();
  assert.match(app.frames.at(-1).flat().join(" "), /QUIET GLANCE/);
  app.handlers.get("turn")(-1);
  assert.match(app.frames.at(-1).flat().join(" "), /ROAD PREVIEW/);
});

test("speed is taken from GPS and API Anything remains supported", () => {
  assert.match(source, /fix\.speed \* 2\.236936/);
  assert.match(source, /\/v1\/call\//);
  assert.match(source, /Authorization: `Bearer \$\{settings\.token\}`/);
  assert.match(source, /sideOfRoad: "left"/);
  assert.match(source, /settings\.bridge \? 6000 : 30000/);
});

test("calibrated heading fills missing course and GPS takes priority", async () => {
  const app = run({serviceAddress:"https://example.org",serviceToken:"fake"});
  const calls = [];
  app.iolocal.fetch = async (url,options) => {
    calls.push([url,JSON.parse(options.body).args.course]);
    return {ok:true,json:async()=>({road:[],speedLimitMph:30})};
  };
  const fix = {latitude:51,longitude:0,speed:10,course:null};
  app.handlers.get("location")(fix);
  app.handlers.get("heading")({calibrated:false,degrees:90});
  assert.equal(calls.length,0);
  app.handlers.get("heading")({calibrated:true,degrees:90});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,[["https://example.org/road",90]]);
  assert.match(app.frames.at(-1).flat().join(" "),/COMPASS 90/);
  app.handlers.get("location")({...fix,course:0});
  app.handlers.get("heading")({calibrated:true,degrees:180});
  assert.match(app.frames.at(-1).flat().join(" "),/GPS 0/);
  app.handlers.get("pause")();
});
