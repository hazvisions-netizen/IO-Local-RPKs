import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";

const manifest = JSON.parse(fs.readFileSync(new URL("./manifest.json", import.meta.url), "utf8"));
const source = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");
function run(settings = { automaticLocation: false, latitude: 51.5, longitude: 0 }, calibrate = true) {
  const handlers = new Map(), frames = [], motionCalls = { start: 0, stop: 0 }, draw = new Proxy({}, { get: (_, key) => (...args) => frames.at(-1).push([String(key), ...args]) });
  const iolocal = { settings: { get: k => settings[k] }, on: (k, fn) => handlers.set(k, fn), draw: fn => { frames.push([]); fn(draw); }, motion: { start() { motionCalls.start++; }, stop() { motionCalls.stop++; } }, listen: { start() {}, stop() {} } };
  const screen = vm.runInNewContext(`${source}\n;({S,OBJECTS,calculateObjects,equatorialToHorizontal,moonPosition,sunTimes,relative,effectiveHeading})`, { iolocal, Date, Math, Number, String, Array, Set, Object, Promise, setInterval: () => 1, setTimeout, clearTimeout });
  if (calibrate) handlers.get("press")();
  return { handlers, frames, motionCalls, screen, settings };
}

test("manifest limits itself to location, heading and motion and provides manual/display settings", () => {
  assert.equal(manifest.version, "0.1.6");
  assert.deepEqual(manifest.permissions, ["iolocal.location", "iolocal.heading", "iolocal.motion", "iolocal.listen"]);
  assert.ok(manifest.settings.some(x => x.key === "latitude"));
  assert.ok(manifest.settings.some(x => x.key === "headingCorrection"));
  assert.deepEqual(manifest.settings.find(x => x.key === "headingDirection").options.map(x => x.value), ["normal", "reversed"]);
  assert.equal(manifest.settings.find(x => x.key === "invertHeadMotion").default, false);
  assert.equal(manifest.settings.find(x => x.key === "horizonCorrection").default, 40);
  assert.equal(manifest.networkHosts, undefined);
});

test("drawing uses only documented tones, text sizes and shape options", () => {
  assert.doesNotMatch(source, /tone\s*:\s*["'](?:normal|dim)["']/);
  assert.doesNotMatch(source, /\b(?:stroke|fill)\s*:/);
  assert.match(source, /const fontSize=size<=16\?16:size<=19\?19:22/);
});

test("local sky calculation returns bright objects with valid horizontal coordinates", () => {
  const { screen } = run();
  const objects = screen.calculateObjects(new Date("2027-01-01T20:00:00Z"));
  assert.ok(objects.length >= 35);
  assert.ok(objects.some(o => o.name === "Sirius"));
  assert.ok(objects.some(o => o.name === "Jupiter"));
  assert.ok(objects.some(o => o.name === "Neptune"));
  for (const object of objects) {
    assert.ok(object.az >= 0 && object.az < 360, `${object.name} azimuth`);
    assert.ok(object.alt >= -90 && object.alt <= 90, `${object.name} altitude`);
  }
  const moon = screen.moonPosition(new Date("2027-01-01T20:00:00Z"));
  assert.ok(moon.phase >= 0 && moon.phase <= 1);
});

test("Crown browses pages and targets, and press returns to sky", () => {
  const app = run();
  app.handlers.get("heading")({ calibrated: true, degrees: 45 });
  app.handlers.get("turn")(1);
  assert.equal(app.screen.S.page, "find");
  const findFrame = app.frames.at(-1).flat().join(" ");
  assert.match(findFrame, /line/);
  assert.match(findFrame, /rect 220 96 100 82/);
  assert.match(findFrame, /BELOW HORIZON|° TO TARGET/);
  app.handlers.get("press")();
  assert.equal(app.screen.S.page, "info");
  assert.equal(app.screen.S.target, "Moon");
  app.handlers.get("press")();
  assert.equal(app.screen.S.page, "sky");
  app.handlers.get("turn")(-1);
  assert.equal(app.screen.S.page, "tonight");
});

test("uncalibrated heading is not presented as a compass fix", () => {
  const app = run();
  app.handlers.get("heading")({ calibrated: false, degrees: 123 });
  assert.equal(app.screen.S.heading, null);
  assert.match(app.screen.S.message, /calibration/);
  app.handlers.get("heading")({ calibrated: true, degrees: 123 });
  assert.equal(app.screen.S.heading, 123);
});

test("app opens on forward calibration and starts raw motion only after Set", () => {
  const app = run(undefined, false);
  assert.equal(app.screen.S.page, "calibrate");
  assert.equal(app.motionCalls.start, 0);
  assert.match(app.frames.at(-1).flat().join(" "), /LOOK STRAIGHT AHEAD/);
  app.handlers.get("heading")({ calibrated: true, degrees: 225 });
  app.handlers.get("press")();
  assert.equal(app.screen.S.page, "sky");
  assert.equal(app.screen.S.calibrated, true);
  assert.equal(app.screen.S.heading, 225);
  assert.equal(app.motionCalls.start, 1);
});

test("verified RayNeo IO inversion reverses both axes and compass updates reset integrated yaw", () => {
  const app = run({ automaticLocation: false, latitude: 51.5, longitude: 0, invertHeadMotion: true });
  app.handlers.get("heading")({ calibrated: true, degrees: 180 });
  app.handlers.get("motion")({ rate: 25, time: 40, samples: [[0, 0, 1, 90, 0, 90], [0, 0, 1, 90, 0, 90], [0, 0, 1, 90, 0, 90], [0, 0, 1, 90, 0, 90], [0, 0, 1, 90, 0, 90], [0, 0, 1, 90, 0, 90]] });
  assert.ok(app.screen.S.pitch < 0, "RayNeo IO pitch sign is inverted after integrating degrees per second");
  assert.ok(app.screen.S.yaw > 0, "RayNeo IO yaw sign is inverted after integrating degrees per second");
  app.handlers.get("turn")(0);
  assert.match(app.frames.at(-1).flat().join(" "), /TURN > RIGHT/);
  assert.match(app.frames.at(-1).flat().join(" "), /LOOK 180 S/);
  app.handlers.get("heading")({ calibrated: true, degrees: 174 });
  assert.equal(app.screen.S.yaw, 0, "a fresh absolute compass sample replaces integrated yaw");
  assert.equal(app.screen.relative({ az: 174, alt: 10 }).az, 0);
  assert.ok(app.screen.relative({ az: 174, alt: 10 }).alt > 10);
});

test("gyro deadband and smoothing suppress stillness noise while retaining deliberate movement", () => {
  const app = run({ automaticLocation: false, latitude: 51.5, longitude: 0, invertHeadMotion: true });
  for (let i = 0; i < 100; i++) app.handlers.get("motion")({ rate: 25, samples: [[0, 0, 1, 1.5, 0, -1.5]] });
  assert.equal(app.screen.S.pitch, 0);
  assert.equal(app.screen.S.yaw, 0);
  app.handlers.get("motion")({ rate: 25, samples: [[0, 0, 1, 40, 0, 40]] });
  assert.ok(app.screen.S.pitch < 0);
  assert.ok(app.screen.S.yaw > 0);
  assert.ok(Math.abs(app.screen.S.pitch) <= 0.8, "smoothing softens the first movement sample");
});

test("compass ignores changes under five degrees and accepts accumulated movement at the threshold", () => {
  const app = run();
  app.handlers.get("heading")({ calibrated: true, degrees: 100 });
  app.handlers.get("heading")({ calibrated: true, degrees: 103 });
  assert.equal(app.screen.S.heading, 100);
  app.handlers.get("heading")({ calibrated: true, degrees: 105 });
  assert.equal(app.screen.S.heading, 105);
});

test("positive horizon correction shifts calculated targets down by the requested angle", () => {
  const app = run({ automaticLocation: false, latitude: 51.5, longitude: 0, horizonCorrection: 40 });
  const beforeCorrection = { az: 0, alt: 25 };
  const relative = app.screen.relative(beforeCorrection);
  assert.equal(relative.alt, -15);
  assert.equal(relative.dist, 15);
});

test("raw head-motion axes are the default and inversion can be enabled for another mapping", () => {
  const app = run();
  app.handlers.get("motion")({ rate: 25, samples: [[0, 0, 1, 90, 0, 90]] });
  assert.ok(app.screen.S.pitch > 0 && app.screen.S.pitch < 3.6);
  assert.ok(app.screen.S.yaw < 0 && app.screen.S.yaw > -3.6);
});

test("changing gyro mapping asks for a new forward calibration before motion resumes", () => {
  const app = run();
  assert.equal(app.screen.S.calibrated, true);
  app.settings.invertHeadMotion = true;
  app.handlers.get("settings")();
  assert.equal(app.screen.S.calibrated, false);
  assert.equal(app.screen.S.page, "calibrate");
  assert.equal(app.motionCalls.stop, 1);
  app.handlers.get("press")();
  assert.equal(app.screen.S.calibrated, true);
  assert.equal(app.screen.S.motionSign, -1);
});

test("Neptune remains a selectable directional target but is omitted from naked-eye Visible Now", () => {
  const app = run();
  app.screen.S.objects = [
    { name: "Neptune", type: "Planet", alt: 12, az: 260, mag: 7.8 },
    { name: "Saturn", type: "Planet", alt: 10, az: 259, mag: null }
  ];
  app.handlers.get("turn")(3);
  const frame = app.frames.at(-1).flat().join(" ");
  assert.match(frame, /Saturn/);
  assert.doesNotMatch(frame, /Neptune/);
});

test("reverse compass setting rotates the interpreted heading by 180 degrees", () => {
  const app = run({ automaticLocation: false, latitude: 51.5, longitude: 0, headingDirection: "reversed" });
  app.handlers.get("heading")({ calibrated: true, degrees: 90 });
  assert.equal(app.screen.relative({ az: 270, alt: 0 }).az, 0);
});

test("finder provides a Crown reachable back item and registers no unsupported back event", () => {
  const app = run();
  assert.equal(app.handlers.has("back"), false);
  app.handlers.get("turn")(1);
  app.screen.S.index = app.screen.OBJECTS.length + 1;
  app.handlers.get("turn")(0);
  app.handlers.get("press")();
  assert.equal(app.screen.S.page, "sky");
});

test("missing manual and automatic location produces a visible setup prompt", () => {
  const app = run({ automaticLocation: false });
  assert.equal(app.screen.S.locationReady, false);
  assert.match(app.frames.at(-1).flat().join(" "), /LOCATION NEEDED/);
  assert.equal(app.screen.S.objects.length, 0);
});

test("voice search starts from Crown press and selects a spoken object name", () => {
  const app = run();
  app.handlers.get("turn")(1);
  app.screen.S.index = app.screen.OBJECTS.length;
  app.handlers.get("press")();
  assert.equal(app.screen.S.listening, true);
  app.handlers.get("listen")({ final: true, text: "Find Jupiter" });
  assert.equal(app.screen.S.listening, false);
  assert.equal(app.screen.S.target, "Jupiter");
  assert.equal(app.screen.S.page, "find");
});
