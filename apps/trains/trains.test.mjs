import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");

function harness(search = "trains from Stratford to London Liverpool Street", listen = { start: () => {}, stop: () => {} }, denyListenRegistration = false, provider = "darwin", darwinToken = "fake-token") {
  const handlers = new Map(), requests = [], storage = new Map(), drawings = [];
  let timeFormatterCreations = 0;
  const response = { previewOnly: true, trainServices: [
    { std: "08:12", etd: "On time", destination: [{ locationName: "London Liverpool Street" }], platform: "3" },
    { std: "08:27", etd: "08:31", destination: [{ locationName: "London Liverpool Street" }], platform: "2" },
    { std: "08:57", isCancelled: true, destination: [{ locationName: "London Liverpool Street" }] },
  ] };
  const api = {
    settings: { get: (key) => ({ search, provider, darwinToken, refreshSeconds: 120 })[key], missing: [] },
    on: (name, handler) => { if (denyListenRegistration && name === "listen") throw new Error("speech permission is off"); handlers.set(name, handler); },
    draw: (fn) => { const c = Object.fromEntries(["text", "brackets"].map((key) => [key, (...args) => drawings.push([key, ...args])])); fn(c); },
    fetch: async (url, options) => {
      const requestUrl = String(url); requests.push({ url: requestUrl, options });
      if (requestUrl.includes("api.transitous.org")) {
        const parsed = new URL(requestUrl);
        if (parsed.pathname.endsWith("/geocode")) {
          const text = parsed.searchParams.get("text");
          return { ok: true, status: 200, json: async () => [{ id: `gb-${text}`, name: text, stopCode: text === "Stratford" ? "SRA" : "" }] };
        }
        return { ok: true, status: 200, json: async () => ({ stopTimes: [
          { realTime: true, place: { scheduledDeparture: "2026-12-31T08:12:00Z", departure: "2026-12-31T08:14:00Z", platformCode: "3" }, headsign: "London Liverpool Street", tripTo: { name: "London Liverpool Street" }, nextStops: [{ id: "gb-London Liverpool Street", name: "London Liverpool Street" }] },
          { realTime: false, place: { scheduledDeparture: "2026-12-31T08:27:00Z", platformCode: "2" }, headsign: "London Liverpool Street", tripTo: { name: "London Liverpool Street" }, nextStops: [{ id: "gb-London Liverpool Street", name: "London Liverpool Street" }] },
          { realTime: false, place: { scheduledDeparture: "2026-12-31T08:42:00Z" }, headsign: "Cambridge", tripTo: { name: "Cambridge" }, nextStops: [{ id: "gb-Cambridge", name: "Cambridge" }] },
        ] }) };
      }
      return { ok: true, status: 200, json: async () => response };
    },
    storage: { get: async (key) => storage.get(key) ?? null, set: async (key, value) => storage.set(key, value) },
    listen,
  };
  const context = vm.createContext({ iolocal: api, URL, URLSearchParams, btoa: (value) => Buffer.from(value, "binary").toString("base64"), Date, Intl: { DateTimeFormat: function (...args) { timeFormatterCreations++; return new Intl.DateTimeFormat(...args); } }, setInterval: () => 1, clearInterval() {} });
  vm.runInContext(`${source}\nglobalThis.__app = { state: S, parseQuery, stationMatches, serviceRows, settings, transitousStops, transitousRows, transitousTime, getBoard };`, context);
  return { ...context.__app, requests, storage, drawings, handlers, get timeFormatterCreations() { return timeFormatterCreations; } };
}

test("parses station and route searches and flags Stratford ambiguity", () => {
  const h = harness();
  assert.deepEqual(JSON.parse(JSON.stringify(h.parseQuery("London Liverpool Street"))), { kind: "station", from: "London Liverpool Street" });
  assert.deepEqual(JSON.parse(JSON.stringify(h.parseQuery("trains from Stratford to London Liverpool Street"))), { kind: "route", from: "Stratford", to: "London Liverpool Street" });
  assert.deepEqual(Array.from(h.stationMatches("Stratford"), (x) => x.code), ["SRA", "SFA", "SAV", "STY"]);
});

test("manifest requests only speech text for user-started voice search", () => {
  const manifest = JSON.parse(fs.readFileSync(new URL("./manifest.json", import.meta.url), "utf8"));
  assert.deepEqual(manifest.permissions, ["iolocal.listen"]);
  assert.equal(manifest.version, "1.6.1");
});

test("manifest keeps Darwin as default and declares Transitous without requiring a token", () => {
  const manifest = JSON.parse(fs.readFileSync(new URL("./manifest.json", import.meta.url), "utf8"));
  assert.equal(manifest.version, "1.6.1");
  assert.deepEqual(manifest.networkHosts, ["realtime.nationalrail.co.uk", "api.transitous.org"]);
  assert.equal(manifest.permissions.includes("iolocal.listen"), true);
  assert.equal(manifest.settings.find((setting) => setting.key === "provider").default, "darwin");
  assert.equal(manifest.settings.find((setting) => setting.key === "darwinToken").required, false);
});

test("Transitous can run without a Darwin token while Darwin still requires it", () => {
  const transitous = harness("LST", { start() {}, stop() {} }, false, "transitous", "");
  assert.equal(transitous.settings().provider, "transitous");
  assert.equal(transitous.settings().token, "");
  const darwin = harness("LST", { start() {}, stop() {} }, false, "darwin", "");
  assert.match(darwin.settings().error, /Darwin token/);
});

test("Transitous timestamps render in UK local time across daylight saving", () => {
  const h = harness("LST");
  assert.equal(h.transitousTime("2026-07-01T08:14:00Z"), "09:14");
  assert.equal(h.transitousTime("2026-12-31T08:14:00Z"), "08:14");
  assert.equal(h.timeFormatterCreations, 1);
});

test("Transitous uses current geocode and v6 stop-times endpoints, filters a route, and labels realtime per row", async () => {
  const h = harness("trains from Stratford to London Liverpool Street", { start() {}, stop() {} }, false, "transitous");
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(h.requests.length, 3);
  assert.match(h.requests[0].url, /\/api\/v1\/geocode\?/);
  assert.match(h.requests[2].url, /\/api\/v6\/stoptimes\?/);
  const boardUrl = new URL(h.requests[2].url);
  assert.equal(boardUrl.searchParams.get("n"), "20");
  assert.equal(boardUrl.searchParams.get("arriveBy"), "false");
  assert.equal(boardUrl.searchParams.get("realtimeMode"), "REALTIME_ANNOTATION_ONLY");
  assert.equal(h.requests[0].options.headers["User-Agent"], "Trains/1.6.1 (+https://github.com/hazvisions-netizen/IO-Local-RPKs)");
  assert.equal(h.state.rows.length, 2);
  assert.equal(h.state.rows[0].time, "08:14");
  assert.equal(h.state.rows[0].status, "LIVE 08:14");
  assert.equal(h.state.rows[1].time, "08:27");
  assert.equal(h.state.rows[1].status, "TIMETABLE");
});

test("route search filters Darwin departures and maps live schedule fields", async () => {
  const h = harness();
  await h.handlers.get("press")();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(h.requests.length, 1);
  const request = h.requests[0];
  const url = new URL(request.url);
  assert.equal(url.pathname, "/LDBWS/api/20220120/GetDepBoardWithDetails/SRA");
  assert.equal(url.searchParams.get("filterCrs"), "LST");
  assert.equal(url.searchParams.get("filterType"), "to");
  assert.match(request.options.headers.Authorization, /^Basic /);
  assert.equal(request.url.includes("fake-token"), false);
  assert.equal(h.state.rows[0].time, "08:12");
  assert.equal(h.state.rows[0].place, "London Liverpool Street");
  assert.equal(h.state.rows[0].status, "On time");
  assert.equal(h.state.rows[0].platform, "3");
  assert.equal(h.state.rows[1].status, "Due 08:31");
  assert.equal(h.state.rows[2].status, "CANCELLED");
  assert.equal(h.state.previewOnly, true);
});

test("saves and reloads favourite searches using phone storage", async () => {
  const h = harness("London Liverpool Street");
  await h.handlers.get("press")();
  await new Promise((resolve) => setTimeout(resolve, 0));
  h.handlers.get("turn")({ delta: 1 });
  h.handlers.get("turn")({ delta: 1 });
  h.handlers.get("turn")({ delta: 1 });
  await h.handlers.get("press")();
  assert.deepEqual(JSON.parse(JSON.stringify(h.storage.get("favourites"))), ["London Liverpool Street"]);
  h.handlers.get("turn")({ delta: 1 });
  await h.handlers.get("press")();
  h.handlers.get("turn")({ delta: 1 });
  h.handlers.get("turn")({ delta: 1 });
  h.handlers.get("turn")({ delta: 1 });
  h.handlers.get("turn")({ delta: 1 });
  await h.handlers.get("press")();
  await h.handlers.get("press")();
  assert.equal(h.state.activeQuery, "London Liverpool Street");
});

test("draws menu and favourites with a visible back item", async () => {
  const h = harness("London Liverpool Street");
  await h.handlers.get("press")();
  assert.equal(h.state.mode, "menu");
  assert.ok(h.drawings.some((item) => item[0] === "text" && item[1] === "MENU"));
  assert.ok(h.drawings.some((item) => item[0] === "text" && item[1] === "Refresh"));
  h.handlers.get("turn")({ delta: 1 });
  h.handlers.get("turn")({ delta: 1 });
  h.handlers.get("turn")({ delta: 1 });
  h.handlers.get("turn")({ delta: 1 });
  await h.handlers.get("press")();
  assert.equal(h.state.mode, "favourites");
  assert.ok(h.drawings.some((item) => item[0] === "text" && item[1] === "FAVOURITES"));
  assert.ok(h.drawings.some((item) => item[0] === "text" && item[1] === "Back"));
});

test("two quick backwards Crown turns back out of nested menus", async () => {
  const h = harness("London Liverpool Street");
  await h.handlers.get("press")();
  h.handlers.get("turn")({ delta: -1 });
  h.handlers.get("turn")({ delta: -1 });
  assert.equal(h.state.mode, "board");

  await h.handlers.get("press")();
  h.handlers.get("turn")({ delta: 1 });
  h.handlers.get("turn")({ delta: 1 });
  h.handlers.get("turn")({ delta: 1 });
  h.handlers.get("turn")({ delta: 1 });
  await h.handlers.get("press")();
  assert.equal(h.state.mode, "favourites");
  h.handlers.get("turn")({ delta: -1 });
  h.handlers.get("turn")({ delta: -1 });
  assert.equal(h.state.mode, "menu");
});

test("voice search starts only after selecting and pressing Voice search, then consumes final speech event", async () => {
  let starts = 0, stops = 0;
  const h = harness("LST", { start: () => { starts++; }, stop: () => { stops++; } });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(starts, 0);
  await h.handlers.get("press")();
  h.handlers.get("turn")({ delta: 1 });
  assert.equal(h.state.menu[1], "Voice search");
  await h.handlers.get("press")();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(starts, 1);
  assert.equal(stops, 0);
  h.handlers.get("listen")({ text: "trains from Stratford (London) to London Liverpool Street", final: true });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(stops, 1);
  assert.equal(h.state.destination.code, "LST");
  assert.equal(new URL(h.requests.at(-1).url).searchParams.get("filterCrs"), "LST");
});

test("voice search handles denied and unavailable access", async () => {
  const denied = harness("LST", { start: () => { throw new Error("permission denied"); }, stop: () => {} });
  await new Promise((resolve) => setTimeout(resolve, 0));
  await denied.handlers.get("press")();
  denied.handlers.get("turn")({ delta: 1 });
  await denied.handlers.get("press")();
  assert.match(denied.state.message, /Speech unavailable or permission denied/);

  const eventDenied = harness("LST", { start: () => {}, stop: () => {} });
  await new Promise((resolve) => setTimeout(resolve, 0));
  await eventDenied.handlers.get("press")();
  eventDenied.handlers.get("turn")({ delta: 1 });
  await eventDenied.handlers.get("press")();
  eventDenied.handlers.get("listen")({ problem: "permission denied" });
  assert.match(eventDenied.state.message, /Speech unavailable or permission denied/);

  const unavailable = harness("LST", {});
  await new Promise((resolve) => setTimeout(resolve, 0));
  await unavailable.handlers.get("press")();
  unavailable.handlers.get("turn")({ delta: 1 });
  await unavailable.handlers.get("press")();
  assert.match(unavailable.state.message, /Speech search unavailable/);

  const permissionOff = harness("LST", { start: () => {}, stop: () => {} }, true);
  await new Promise((resolve) => setTimeout(resolve, 0));
  await permissionOff.handlers.get("press")();
  permissionOff.handlers.get("turn")({ delta: 1 });
  await permissionOff.handlers.get("press")();
  assert.match(permissionOff.state.message, /Speech search unavailable/);
});

test("Crown press cancels listening and app stop shuts it down", async () => {
  let stops = 0;
  const h = harness("LST", { start: () => {}, stop: () => { stops++; } });
  await new Promise((resolve) => setTimeout(resolve, 0));
  await h.handlers.get("press")();
  h.handlers.get("turn")({ delta: 1 });
  await h.handlers.get("press")();
  h.handlers.get("listen")({ text: "hearing", final: false });
  assert.match(h.state.message, /Hearing search/);
  await h.handlers.get("press")();
  assert.equal(stops, 1);
  assert.match(h.state.message, /cancelled/);

  await h.handlers.get("press")();
  h.handlers.get("turn")({ delta: 1 });
  await h.handlers.get("press")();
  h.handlers.get("stop")();
  assert.equal(stops, 2);
});

test("Change origin opens a station list and keeps the route destination", async () => {
  const h = harness("trains from Stratford (London) to London Liverpool Street");
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(h.state.destination.code, "LST");
  await h.handlers.get("press")();
  h.handlers.get("turn")({ delta: 1 });
  h.handlers.get("turn")({ delta: 1 });
  await h.handlers.get("press")();
  assert.equal(h.state.mode, "origin");
  assert.ok(h.drawings.some((item) => item[0] === "text" && item[1] === "CHOOSE A NEW ORIGIN"));
  h.handlers.get("turn")({ delta: 1 });
  await h.handlers.get("press")();
  assert.equal(h.state.station.code, "CBG");
  assert.equal(h.state.destination.code, "LST");
  const url = new URL(h.requests.at(-1).url);
  assert.equal(url.pathname, "/LDBWS/api/20220120/GetDepBoardWithDetails/CBG");
  assert.equal(url.searchParams.get("filterCrs"), "LST");
});

test("Crown up from the first train focuses the top-right Back button", async () => {
  const h = harness("trains from Stratford (London) to London Liverpool Street");
  await new Promise((resolve) => setTimeout(resolve, 0));
  h.handlers.get("turn")({ delta: -1 });
  assert.equal(h.state.cursor, -1);
  assert.ok(h.drawings.some((item) => item[0] === "brackets" && item[1] === 444 && item[2] === 6));
  assert.ok(h.drawings.some((item) => item[0] === "text" && item[1] === "BACK"));
  await h.handlers.get("press")();
  assert.equal(h.state.mode, "origin");
});
