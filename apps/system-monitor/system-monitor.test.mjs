import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const root = new URL("../../", import.meta.url);
const manifest = JSON.parse(fs.readFileSync(new URL("manifest.json", import.meta.url), "utf8"));
const source = fs.readFileSync(new URL("main.js", import.meta.url), "utf8");

function setup(settings = {}) {
  const events = new Map(), calls = [], frames = [], offered = [];
  const states = [
    { entity_id: "sensor.fps", state: "144", attributes: { friendly_name: "Gaming FPS", unit_of_measurement: "fps" } },
    { entity_id: "sensor.cpu", state: "42", attributes: { friendly_name: "PC CPU", unit_of_measurement: "%" } },
  ];
  const iolocal = {
    settings: { get: (key) => settings[key] ?? null, get missing() { return []; }, offer: (key, items) => offered.push({ key, items }), status: () => {} },
    fetch: async (url, options) => {
      calls.push({ url, options });
      const body = url.endsWith("/api/states") ? states : states.find((item) => decodeURIComponent(url).endsWith(item.entity_id));
      return { ok: Boolean(body), status: body ? 200 : 404, json: async () => body };
    },
    draw: (fn) => { const commands = []; const c = new Proxy({}, { get: (_, key) => (...args) => commands.push([key, ...args]) }); fn(c); frames.push(commands); },
    on: (name, fn) => events.set(name, fn),
    storage: { get: async () => null, set: async () => {} },
  };
  vm.runInNewContext(source, { iolocal, setInterval: () => 1, clearInterval() {}, Date, Math, Number, String, Object, Array, Map, Set, Promise, RegExp, JSON, Error });
  return { events, calls, frames, offered };
}

test("manifest stays within Lens field and card limits with explicit HA secrets and addresses", () => {
  assert.equal(manifest.package, "local.haz.system-monitor");
  assert.equal(manifest.settings.length, 24);
  assert.equal(manifest.settings.find((item) => item.key === "token").kind, "secret");
  assert.deepEqual(manifest.permissions, []);
  assert.equal(manifest.sections.length, 5);
});

test("entity offer returns dynamic Home Assistant choices without assumed entity IDs", async () => {
  const app = setup({ primaryAddress: "https://ha.invalid", token: "test-token" });
  const result = await app.events.get("offer")("pcCpu");
  assert.match(result, /entities loaded/);
  assert.equal(app.offered[0].key, "pcCpu");
  assert.ok(app.offered[0].items.some((item) => item.value === "sensor.cpu"));
  assert.ok(app.offered[0].items.every((item) => item.group === "PC"));
  assert.match(app.calls[0].options.headers.Authorization, /^Bearer test-token$/);
});

test("dashboard refresh requests only selected entities and Crown changes category", async () => {
  const app = setup({ primaryAddress: "https://ha.invalid", token: "test-token", pcFps: "sensor.fps", pcCpu: "sensor.cpu", refresh: 15 });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.ok(app.calls.some((call) => decodeURIComponent(call.url).endsWith("sensor.fps")));
  assert.ok(app.calls.some((call) => decodeURIComponent(call.url).endsWith("sensor.cpu")));
  assert.equal(app.calls.some((call) => call.url.endsWith("/api/states")), false);
  await app.events.get("turn")(1);
  const texts = app.frames.at(-1).filter((command) => command[0] === "text").map((command) => command[1]);
  assert.ok(texts.includes("SERVER MONITOR"));
});

test("missing entity setup and unavailable readings stay visible", async () => {
  const app = setup({ primaryAddress: "https://ha.invalid", token: "test-token", pcFps: "sensor.missing" });
  await new Promise((resolve) => setTimeout(resolve, 0));
  const texts = app.frames.at(-1).filter((command) => command[0] === "text").map((command) => command[1]);
  assert.ok(texts.includes("UNAVAILABLE"));
});
