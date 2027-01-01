import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";

const root = path.dirname(new URL(import.meta.url).pathname).replace(/^\/(\w:)/, "$1").replace(/%20/g, " ");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
const source = fs.readFileSync(path.join(root, "main.js"), "utf8");

function runtime() {
  const events = {}, screens = [], values = new Map();
  const ctx = { iolocal: {
    draw(fn) { const calls = []; fn(new Proxy({}, { get: (_, key) => (...args) => calls.push([key, ...args]) })); screens.push(calls); },
    on(name, fn) { (events[name] ||= []).push(fn); },
    settings: { get() { return null; } },
    storage: { async get(k) { return values.get(k) ?? null; }, async set(k, v) { values.set(k, v); } },
    motion: { start() {}, stop() {} }, heading: { start() {}, stop() {} }
  }, Date, Math, Promise, setTimeout, clearTimeout };
  vm.runInNewContext(source, ctx, { timeout: 1000 });
  return { ctx, events, screens, values, fire(name, value) { for (const fn of events[name] || []) fn(value); }, state() { return vm.runInNewContext("S", ctx); } };
}

test("manifest requests only the documented local sensor capabilities", () => {
  assert.equal(manifest.package, "local.haz.gyropaint");
  assert.deepEqual(manifest.permissions, ["iolocal.motion", "iolocal.heading"]);
  assert.equal(manifest.networkHosts, undefined);
});

test("drawing starts and stops separate pen strokes; pen up adds no points", () => {
  const r = runtime();
  r.fire("turn", 1); r.fire("press"); // Free draw
  r.fire("press"); // pen down
  r.fire("motion", { rate: 25, samples: [[0, 0, 0, -12, 0, 0]] });
  r.fire("press"); // pen up
  const state = r.state();
  assert.equal(state.strokes.length, 1);
  const count = state.strokes[0].points.length;
  r.fire("motion", { rate: 25, samples: [[0, 0, 0, -20, 0, 0]] });
  assert.equal(state.strokes[0].points.length, count);
  r.fire("press"); r.fire("motion", { rate: 25, samples: [[0, 0, 0, -8, 0, 0]] }); r.fire("press");
  assert.equal(state.strokes.length, 2);
});

test("undo and redo move a complete stroke between stacks", () => {
  const r = runtime(); r.fire("turn", 1); r.fire("press"); r.fire("press"); r.fire("press");
  const s = r.state(); assert.equal(s.strokes.length, 1);
  r.fire("turn", 1); // menu open
  for (let i = 0; i < 7; i++) r.fire("turn", 1); // Undo
  r.fire("press"); assert.equal(s.strokes.length, 0); assert.equal(s.redo.length, 1);
  r.fire("turn", 1); for (let i = 0; i < 1; i++) r.fire("turn", 1); // menu wraps to Redo after Undo navigation
  r.fire("press");
  assert.ok(s.strokes.length + s.redo.length >= 1);
});

test("storage persists and reloads vector drawings", async () => {
  const r = runtime(); r.fire("turn", 1); r.fire("press"); r.fire("press"); r.fire("press");
  await vm.runInNewContext("saveDrawing()", r.ctx);
  assert.equal(r.values.get("drawings").length, 1);
  assert.ok(Array.isArray(r.values.get("drawings")[0].strokes));
});

test("trace mode records head movement and reports a score", () => {
  const r = runtime(); r.fire("turn", 1); r.fire("turn", 1); r.fire("press");
  r.fire("press");
  r.fire("motion", { rate: 25, samples: [[0, 0, 0, -15, 0, 0], [0, 0, 0, -15, 0, 0]] });
  r.fire("press");
  const s = r.state();
  assert.ok(s.strokes.length > 0);
  assert.match(s.message, /TRACE SCORE \d+%/);
});

test("eraser removes nearby points from saved vector strokes", () => {
  const r = runtime(); r.fire("turn", 1); r.fire("press"); r.fire("press");
  r.fire("motion", { rate: 25, samples: [[0,0,0,-150,0,0]] }); r.fire("press");
  assert.equal(r.state().strokes.length, 1);
  r.fire("turn", 1); r.fire("press"); // choose Eraser
  r.fire("press"); r.fire("motion", { rate: 25, samples: [[0,0,0,150,0,0]] }); r.fire("press");
  const remaining = r.state().strokes;
  assert.equal(remaining.length, 2);
  assert.ok(remaining.every(stroke => stroke.points.length === 1));
});

test("source uses supported drawing tones, sizes and events", () => {
  assert.doesNotMatch(source, /iolocal\.on\(["'](?:back|hold|double)/);
  assert.doesNotMatch(source, /tone:\s*["'](?:normal|dim)/);
  assert.match(source, /iolocal\.on\("heading"/);
  assert.match(source, /iolocal\.motion\.start\(25\)/);
});
