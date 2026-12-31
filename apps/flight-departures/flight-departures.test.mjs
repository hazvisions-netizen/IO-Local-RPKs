import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const manifest = JSON.parse(fs.readFileSync(new URL("./manifest.json", import.meta.url), "utf8"));
const source = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");

function setup(overrides = {}) {
  const handlers = {}, frames = [], requests = [];
  const settings = { airport: "LHR", source: "aviationstack", apiKey: "fake-preview-key", refreshSeconds: "300", ...overrides };
  const iolocal = {
    settings: { missing: [], get: (key) => settings[key] },
    on(name, fn) { handlers[name] = fn; },
    draw(fn) { const calls = []; fn({ text: (...args) => calls.push(["text", ...args]), line() {}, brackets() {} }); frames.push(calls); },
    async fetch(url, init) {
      requests.push({ url, init });
      if (new URL(url).pathname === "/v1/airports") return { ok: true, status: 200, json: async () => ({ data: [
        { airport_name: "London Heathrow Airport", city_name: "London", country_name: "United Kingdom", iata_code: "LHR" },
      ] }) };
      if (new URL(url).pathname.startsWith("/v1/call/")) return { ok: true, status: 200, json: async () => ({ ok: true, class: "ok", data: [
        { flightNumber: "BA117", destination: "New York JFK", scheduledTime: "2026-12-31T10:30:00", status: "Boarding", terminal: "5", gate: "B12" },
      ] }) };
      return { ok: true, status: 200, json: async () => ({ ...(settings.demoPreview ? { previewOnly: true } : {}), data: [
        { type: "departure", status: "delayed", departure: { scheduledTime: "2026-12-30T10:30:00", terminal: "5", gate: "B12" }, arrival: { iataCode: "JFK" }, flight: { iataNumber: "BA117" } },
        { type: "arrival", status: "landed", departure: {}, arrival: {}, flight: { iataNumber: "XX1" } },
      ] }) };
    },
  };
  const sandbox = { iolocal, URL, URLSearchParams, setInterval: () => 1, clearInterval() {}, Date, console };
  vm.runInNewContext(source, sandbox);
  return { handlers, frames, requests };
}

test("manifest declares Aviationstack host and stores both provider credentials as secrets", () => {
  assert.deepEqual(manifest.networkHosts, ["api.aviationstack.com"]);
  assert.equal(manifest.version, "0.4.0");
  assert.equal(manifest.settings.find((setting) => setting.key === "apiKey")?.kind, "secret");
  assert.equal(manifest.settings.find((setting) => setting.key === "airport")?.kind, "text");
  assert.equal(manifest.settings.find((setting) => setting.key === "apiAnythingToken")?.kind, "secret");
  assert.equal(manifest.settings.find((setting) => setting.key === "apiAnythingAddress")?.kind, "address");
});

test("airport setup accepts a name, resolves it, then requests departures by IATA code", async () => {
  const app = setup({ airport: "London Heathrow" });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(app.requests.length, 2);
  const lookup = new URL(app.requests[0].url);
  assert.equal(lookup.pathname, "/v1/airports");
  assert.equal(lookup.searchParams.get("search"), "London Heathrow");
  const board = new URL(app.requests[1].url);
  assert.equal(board.pathname, "/v1/timetable");
  assert.equal(board.searchParams.get("iataCode"), "LHR");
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

test("API Anything mode calls the configured HTTPS bridge with a bearer secret and renders its rows", async () => {
  const app = setup({
    source: "api-anything", airport: "London Heathrow", apiKey: "", apiAnythingAddress: "https://home-server.example:8787",
    apiAnythingToken: "fake-bridge-token", apiAnythingSite: "heathrow",
    apiAnythingOperation: "departures", apiAnythingAirportArg: "airport",
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(app.requests.length, 1);
  const request = app.requests[0];
  const url = new URL(request.url);
  assert.equal(url.protocol, "https:");
  assert.equal(url.pathname, "/v1/call/heathrow/departures");
  assert.equal(request.init.method, "POST");
  assert.equal(request.init.headers.Authorization, "Bearer fake-bridge-token");
  assert.deepEqual(JSON.parse(request.init.body), { args: { airport: "LHR" } });
  const rendered = app.frames.at(-1).flat().join(" ");
  assert.match(rendered, /API ANYTHING/);
  assert.match(rendered, /BA117/);
  assert.match(rendered, /New York JFK/);
  assert.match(rendered, /10:30/);
  assert.match(rendered, /T5  G B12/);
  app.handlers.press();
  app.handlers.turn(1);
  app.handlers.press();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(app.requests.length, 2);
  assert.deepEqual(JSON.parse(app.requests.at(-1).init.body), { args: { airport: "LGW" } });
});

test("API Anything mode rejects a non-HTTPS bridge before making a request", async () => {
  const app = setup({
    source: "api-anything", apiKey: "", apiAnythingAddress: "http://home-server.example:8787",
    apiAnythingToken: "fake-bridge-token", apiAnythingSite: "heathrow", apiAnythingOperation: "departures",
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(app.requests.length, 0);
  assert.match(app.frames.at(-1).flat().join(" "), /HTTPS URL/);
});

test("Crown press opens the built-in airport menu and switches to Gatwick", async () => {
  const app = setup();
  await new Promise((resolve) => setTimeout(resolve, 0));
  const before = app.requests.length;
  app.handlers.press();
  assert.match(app.frames.at(-1).flat().join(" "), /CHOOSE AIRPORT/);
  app.handlers.turn(1);
  app.handlers.press();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(app.requests.length, before + 1);
  assert.equal(new URL(app.requests.at(-1).url).searchParams.get("iataCode"), "LGW");
  assert.match(app.frames.at(-1).flat().join(" "), /LGW  DEPARTURES/);
});

test("marks emulator-only fixture data as synthetic", async () => {
  const app = setup({ demoPreview: true });
  await new Promise((resolve) => setTimeout(resolve, 0));
  const rendered = app.frames.at(-1).flat().join(" ");
  assert.match(rendered, /SYNTHETIC DEMO \/ NOT LIVE/);
});
