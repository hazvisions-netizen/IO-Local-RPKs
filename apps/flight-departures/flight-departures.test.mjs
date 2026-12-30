import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const manifest = JSON.parse(fs.readFileSync(new URL("./manifest.json", import.meta.url), "utf8"));
const source = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");

function setup(overrides = {}) {
  const handlers = {}, frames = [], requests = [];
  const settings = { airport: "LHR", apiKey: "fake-preview-key", refreshSeconds: "300", ...overrides };
  const iolocal = {
    settings: { missing: [], get: (key) => settings[key] },
    on(name, fn) { handlers[name] = fn; },
    draw(fn) { const calls = []; fn({ text: (...args) => calls.push(["text", ...args]), line() {}, brackets() {} }); frames.push(calls); },
    async fetch(url, init) {
      requests.push({ url, init });
      return { ok: true, status: 200, json: async () => ({ data: [
        { type: "departure", status: "delayed", departure: { scheduledTime: "2026-12-30T10:30:00", terminal: "5", gate: "B12" }, arrival: { iataCode: "JFK" }, flight: { iataNumber: "BA117" } },
        { type: "arrival", status: "landed", departure: {}, arrival: {}, flight: { iataNumber: "XX1" } },
      ] }) };
    },
  };
  const sandbox = { iolocal, URLSearchParams, setInterval: () => 1, clearInterval() {}, Date, console };
  vm.runInNewContext(source, sandbox);
  return { handlers, frames, requests };
}

test("manifest declares only Aviationstack host and stores its key as a secret", () => {
  assert.deepEqual(manifest.networkHosts, ["api.aviationstack.com"]);
  assert.equal(manifest.settings.find((setting) => setting.key === "apiKey")?.kind, "secret");
  assert.equal(manifest.settings.find((setting) => setting.key === "airport")?.kind, "text");
});

test("requests live departures and renders provider response without arrivals", async () => {
  const app = setup();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(app.requests.length, 1);
  const requested = new URL(app.requests[0].url);
  assert.equal(requested.hostname, "api.aviationstack.com");
  assert.equal(requested.pathname, "/v1/timetable");
  assert.equal(requested.searchParams.get("iataCode"), "LHR");
  assert.equal(requested.searchParams.get("type"), "departure");
  assert.equal(requested.searchParams.get("access_key"), "fake-preview-key");
  const rendered = app.frames.at(-1).flat().join(" ");
  assert.match(rendered, /BA117/);
  assert.match(rendered, /JFK/);
  assert.match(rendered, /10:30/);
  assert.match(rendered, /delayed/);
  assert.match(rendered, /T5  G B12/);
  assert.doesNotMatch(rendered, /XX1/);
});

test("turn scrolls selected departure and press refreshes", async () => {
  const app = setup();
  await new Promise((resolve) => setTimeout(resolve, 0));
  const before = app.requests.length;
  app.handlers.turn(1);
  app.handlers.press();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(app.requests.length, before + 1);
});
