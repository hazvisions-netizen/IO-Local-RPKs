import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const manifest = JSON.parse(fs.readFileSync(new URL("./manifest.json", import.meta.url), "utf8"));
const source = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");

function setup(overrides = {}) {
  const handlers = {}, frames = [], requests = [], offered = [], statuses = [];
  let airportiaExpired = false;
  const settings = { airport: "LHR", source: "aviationstack", apiKey: "fake-preview-key", refreshSeconds: "300", ...overrides };
  const iolocal = {
    settings: {
      missing: [], get: (key) => settings[key],
      offer: (key, items) => offered.push({ key, items }),
      status: (section, value) => statuses.push({ section, value }),
    },
    on(name, fn) { handlers[name] = fn; },
    draw(fn) { const calls = []; fn({ text: (...args) => calls.push(["text", ...args]), line() {}, brackets() {} }); frames.push(calls); },
    async fetch(url, init) {
      requests.push({ url, init });
      if (overrides.fetch) return overrides.fetch(url, init);
      if (new URL(url).pathname === "/v1/airports") return { ok: true, status: 200, json: async () => ({ data: [
        { airport_name: "London Heathrow Airport", city_name: "London", country_name: "United Kingdom", iata_code: "LHR" },
      ] }) };
      if (new URL(url).pathname === "/mcp") {
        const body = JSON.parse(init.body);
        if (body.method === "notifications/initialized") return { ok: true, status: 202, headers: { get: () => "synthetic-session" }, text: async () => "" };
        if (body.method === "tools/call" && overrides.expireAirportiaOnce && !airportiaExpired) {
          airportiaExpired = true;
          return { ok: false, status: 404, headers: { get: () => "synthetic-session" }, text: async () => "" };
        }
        const payload = body.method === "initialize" ? { jsonrpc: "2.0", id: 1, result: { protocolVersion: "2025-03-26", capabilities: {}, serverInfo: { name: "Airportia", version: "test" } } } : { jsonrpc: "2.0", id: body.id, result: { content: [{ type: "text", text: JSON.stringify({ flights: [
          { flight_number: "BA117", destination: { airport: { iata_code: "JFK", name: "John F Kennedy International" }, city: { name: "New York" } }, scheduled_time: { local_time: "10:30" }, status: "Boarding", terminal: "5", gate: "B12" },
          { flight_number: "LH919", destination: { iata_code: "FRA", city: "Frankfurt" }, departure: { scheduled: { time: { hour: 12, minute: 45 } }, terminal: "2", gate: "A7" }, status: "Scheduled" },
        ] }) }] } };
        return { ok: true, status: 200, headers: { get: () => "synthetic-session" }, text: async () => JSON.stringify(payload) };
      }
      if (new URL(url).pathname.startsWith("/v1/call/")) return { ok: true, status: 200, json: async () => ({ ok: true, class: "ok", data: [
        { flightNumber: "BA117", destination: "New York JFK", scheduledTime: "2026-12-31T10:30:00", status: "Boarding", terminal: "5", gate: "B12" },
      ] }) };
      return { ok: true, status: 200, json: async () => ({ ...(settings.demoPreview ? { previewOnly: true } : {}), data: [
        { type: "departure", status: "En-Route, Arriving in 1h16'", departure: { scheduledTime: "2026-12-30T10:30:00", terminal: "5", gate: "B12" }, arrival: { iataCode: "JFK" }, flight: { iataNumber: "BA117" } },
        { type: "arrival", status: "landed", departure: {}, arrival: {}, flight: { iataNumber: "XX1" } },
      ] }) };
    },
    listen: overrides.listen,
    location: overrides.location,
  };
  const sandbox = { iolocal, URL, URLSearchParams, setInterval: () => 1, clearInterval() {}, setTimeout, clearTimeout, Date, console };
  vm.runInNewContext(`${source}\nglobalThis.__state = S; globalThis.__actions = { voiceSearch, findNearestAirport, refresh };`, sandbox);
  return { handlers, frames, requests, offered, statuses, state: sandbox.__state, actions: sandbox.__actions };
}

async function settle(app) {
  for (let attempt = 0; attempt < 100 && (app.state.busy || app.state.refreshQueued); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
}

test("manifest declares provider hosts, source choices and required credential secrets", () => {
  assert.deepEqual(manifest.networkHosts, ["api.aviationstack.com", "www.airportia.com"]);
  assert.equal(manifest.version, "0.8.2");
  assert.deepEqual(manifest.permissions, ["iolocal.location", "iolocal.listen"]);
  assert.deepEqual(manifest.settings.find((setting) => setting.key === "source")?.options.map((option) => option.value), ["aviationstack", "airportia", "api-anything"]);
  assert.equal(manifest.settings.find((setting) => setting.key === "apiKey")?.kind, "secret");
  assert.equal(manifest.settings.find((setting) => setting.key === "airport")?.kind, "text");
  assert.equal(manifest.settings.find((setting) => setting.key === "airport")?.required, undefined);
  assert.deepEqual(manifest.settings.find((setting) => setting.key === "airportPicker"), {
    key: "airportPicker", label: "Quick airport", kind: "pick", from: "app", max: 1, inline: true,
    help: "Choose one common airport. You can still type any airport name or IATA code above.",
  });
  assert.equal(manifest.sections.length, 4);
  assert.equal(manifest.settings.find((setting) => setting.key === "apiAnythingToken")?.kind, "secret");
  assert.equal(manifest.settings.find((setting) => setting.key === "apiAnythingAddress")?.kind, "address");
});

test("Airportia uses MCP airport_board without a credential and maps near-now departures", async () => {
  const app = setup({ source: "airportia", airport: "LHR", apiKey: "" });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(app.requests.length, 3);
  assert.equal(new URL(app.requests[0].url).hostname, "www.airportia.com");
  assert.equal(JSON.parse(app.requests[0].init.body).method, "initialize");
  assert.equal(JSON.parse(app.requests[1].init.body).method, "notifications/initialized");
  const call = JSON.parse(app.requests[2].init.body);
  assert.equal(call.method, "tools/call");
  assert.equal(call.params.name, "airport_board");
  assert.deepEqual(call.params.arguments, { airport: "Heathrow", direction: "departures" });
  assert.equal(app.requests[2].init.headers.Authorization, undefined);
  assert.equal(app.requests[2].init.headers["Mcp-Session-Id"], "synthetic-session");
  const rendered = app.frames.at(-1).filter((call) => call[0] === "text").map((call) => String(call[1])).join(" ");
  assert.match(rendered, /AIRPORTIA \/ NEAR-NOW/);
  assert.match(rendered, /BA117/);
  await app.actions.refresh();
  assert.equal(app.requests.length, 4);
  assert.equal(JSON.parse(app.requests[3].init.body).method, "tools/call");
  const refreshed = app.frames.at(-1).filter((call) => call[0] === "text").map((call) => String(call[1])).join(" ");
  assert.match(refreshed, /New York · JFK/);
  assert.match(refreshed, /10:30/);
  assert.match(refreshed, /12:45/);
  assert.match(refreshed, /GATE/);
  assert.match(refreshed, /A7/);
  assert.doesNotMatch(refreshed, /\[object Object\]/);
});

test("spoken destination filter is local, scrollable and clearable from the Crown menu", async () => {
  const app = setup({ source: "airportia", airport: "LHR", apiKey: "", listen: {
    start: async () => { setTimeout(() => app.handlers.listen({ text: "New York" }), 5); },
    stop: async () => {},
  } });
  await settle(app);
  const requestCount = app.requests.length;
  await app.handlers.press(); app.handlers.turn(3);
  await app.handlers.press();
  let rendered = app.frames.at(-1).flat().join(" ");
  assert.match(rendered, /BA117/);
  assert.doesNotMatch(rendered, /LH919/);
  assert.match(rendered, /To New York/);
  assert.equal(app.state.destinationFilter, "New York");
  assert.equal(app.requests.length, requestCount);
  await app.handlers.press(); app.handlers.turn(4);
  await app.handlers.press();
  rendered = app.frames.at(-1).flat().join(" ");
  assert.equal(app.state.destinationFilter, "");
  assert.match(rendered, /BA117/);
  assert.match(rendered, /LH919/);
});

test("Airportia reinitializes once when its cached session has expired", async () => {
  const app = setup({ source: "airportia", airport: "LHR", apiKey: "", expireAirportiaOnce: true });
  await new Promise((resolve) => setTimeout(resolve, 0));
  const methods = app.requests.map(({ init }) => JSON.parse(init.body).method);
  assert.deepEqual(methods, ["initialize", "notifications/initialized", "tools/call", "initialize", "notifications/initialized", "tools/call"]);
  assert.match(app.frames.at(-1).flat().join(" "), /AIRPORTIA \/ NEAR-NOW/);
});

test("voice search starts only after explicit menu selection and stops after transcription", async () => {
  let starts = 0, stops = 0;
  const app = setup({ airport: "LHR", listen: { start: async () => { starts++; setTimeout(() => app.handlers.listen({ text: "JFK" }), 10); }, stop: async () => { stops++; } } });
  await settle(app);
  assert.equal(starts, 0);
  await app.handlers.press(); app.handlers.turn(1);
  await app.handlers.press();
  await settle(app);
  assert.equal(starts, 1);
  assert.equal(stops, 1);
  assert.equal(new URL(app.requests.at(-1).url).searchParams.get("iataCode"), "JFK");
});

test("voice search waits for the listen event and reports empty or failed transcription", async () => {
  const noWords = setup({ airport: "LHR", listen: { start: async () => { setTimeout(() => noWords.handlers.listen({ text: "   " }), 5); }, stop: async () => {} } });
  await settle(noWords);
  await noWords.actions.voiceSearch();
  assert.match(noWords.frames.at(-1).flat().join(" "), /No airport recognised/);
  const denied = setup({ airport: "LHR", listen: { start: async () => { throw new Error("permission denied"); }, stop: async () => {} } });
  await settle(denied);
  await denied.actions.voiceSearch();
  assert.match(denied.frames.at(-1).flat().join(" "), /permission denied/);
});

test("nearest airport uses one location fix and exposes speed without starting a watcher", async () => {
  let gets = 0;
  const app = setup({ airport: "LHR", location: { get: async () => { gets++; return { latitude: 51.15, longitude: -0.18, speed: 10 }; } } });
  await settle(app);
  await app.actions.findNearestAirport();
  await settle(app);
  assert.equal(gets, 1);
  assert.equal(new URL(app.requests.at(-1).url).searchParams.get("iataCode"), "LGW");
  assert.match(app.frames.at(-1).flat().join(" "), /36 km\/h/);
});

test("sensor permission denial and unavailable APIs produce visible messages", async () => {
  const denied = setup({ airport: "LHR", listen: { start: async () => { throw new Error("denied"); }, stop: async () => {} } });
  await settle(denied);
  await denied.actions.voiceSearch();
  assert.match(denied.frames.at(-1).flat().join(" "), /permission denied/);
  const unavailable = setup({ airport: "LHR" });
  await settle(unavailable);
  await unavailable.actions.findNearestAirport();
  assert.match(unavailable.frames.at(-1).flat().join(" "), /Location unavailable/);
});

test("nearest airport queues a refresh while the startup provider request is busy", async () => {
  let release;
  const firstResponse = new Promise((resolve) => { release = resolve; });
  let calls = 0;
  const app = setup({
    airport: "LHR",
    fetch: async () => {
      calls++;
      if (calls === 1) return firstResponse;
      return { ok: true, status: 200, json: async () => ({ data: [] }) };
    },
    location: { get: async () => ({ latitude: 51.15, longitude: -0.18 }) },
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  await app.handlers.press(); app.handlers.turn(2);
  await app.handlers.press();
  assert.equal(app.state.refreshQueued, true);
  release({ ok: true, status: 200, json: async () => ({ data: [] }) });
  await settle(app);
  assert.equal(calls, 2);
  assert.equal(new URL(app.requests.at(-1).url).searchParams.get("iataCode"), "LGW");
});

test("Lens offer handler returns common airports and selection supplies the airport when text is blank", async () => {
  const app = setup({ airport: "", airportPicker: ["LGW"] });
  const result = app.handlers.offer("airportPicker");
  assert.equal(result, "9 common airports");
  assert.equal(app.offered.length, 1);
  assert.equal(app.offered[0].key, "airportPicker");
  assert.deepEqual(Array.from(app.offered[0].items, (item) => item.value), ["LHR", "LGW", "MCO", "MIA", "FLL", "TPA", "JFK", "LGA", "EWR"]);
  assert.deepEqual(JSON.parse(JSON.stringify(app.statuses)), [{ section: "airports", value: { text: "9 airports ready", tone: "ok" } }]);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(new URL(app.requests.at(-1).url).searchParams.get("iataCode"), "LGW");

  const typed = setup({ airport: "London Heathrow", airportPicker: ["LGW"] });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(new URL(typed.requests.at(-1).url).searchParams.get("iataCode"), "LHR");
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
  assert.match(rendered, /En-Route, Arriving in… \| T5/);
  const statusLine = app.frames.at(-1).find((call) => call[0] === "text" && String(call[1]).startsWith("En-Route"));
  assert.equal(statusLine[2], 146);
  assert.ok(statusLine[1].length <= 28);
  assert.match(rendered, /T5/);
  assert.match(rendered, /B12/);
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
  assert.match(rendered, /T5/);
  assert.match(rendered, /B12/);
  await app.handlers.press();
  app.handlers.turn(6);
  app.handlers.turn(1);
  await app.handlers.press();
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
  await app.handlers.press();
  assert.match(app.frames.at(-1).flat().join(" "), /AIRPORT OPTIONS/);
  app.handlers.turn(6);
  assert.match(app.frames.at(-1).flat().join(" "), /CHOOSE AIRPORT/);
  app.handlers.turn(1);
  await app.handlers.press();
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
