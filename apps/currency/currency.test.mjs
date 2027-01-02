import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";

const source = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");
const manifest = JSON.parse(fs.readFileSync(new URL("./manifest.json", import.meta.url), "utf8"));

function harness({ homeCurrency = "GBP", online = true, listen = true, storageSeed = new Map() } = {}) {
  const handlers = new Map(), storage = new Map(storageSeed), requests = [], drawings = [];
  let listenStarts = 0, listenStops = 0, locationCalls = 0;
  const api = {
    settings: { get(key) { return ({ homeCurrency, foreignCurrency: "USD", amount: "10", refreshRates: 24, decimalPlaces: 2, historyEnabled: true })[key] ?? null; }, offer() {}, status() {} },
    storage: { get: async (key) => storage.get(key) ?? null, set: async (key, value) => storage.set(key, structuredClone(value)), remove: async (key) => storage.delete(key), keys: async () => [...storage.keys()] },
    on(name, fn) { handlers.set(name, fn); }, draw(fn) { const commands = []; fn({ text: (...args) => commands.push(["text", ...args]), number: (...args) => commands.push(["number", ...args]), line: (...args) => commands.push(["line", ...args]), rect: (...args) => commands.push(["rect", ...args]), circle: (...args) => commands.push(["circle", ...args]) }); drawings.push(commands); },
    fetch: async (url) => {
      requests.push(String(url));
      if (!online) throw new Error("offline");
      if (String(url).includes("/rates?")) return { ok: true, status: 200, json: async () => [
        { date: "2027-01-02", base: "EUR", quote: "USD", rate: 1.25 }, { date: "2027-01-02", base: "EUR", quote: "GBP", rate: 0.8 },
        { date: "2027-01-02", base: "EUR", quote: "JPY", rate: 160 }, { date: "2027-01-02", base: "EUR", quote: "KWD", rate: 0.33 },
      ] };
      if (String(url).includes("/currencies")) return { ok: true, status: 200, json: async () => [{ iso_code: "GBP", name: "British Pound", symbol: "GBP", subunit_to_unit: 100, type: "currency" }, { iso_code: "USD", name: "US Dollar", symbol: "USD", subunit_to_unit: 100, type: "currency" }, { iso_code: "JPY", name: "Japanese Yen", symbol: "JPY", subunit_to_unit: 1, type: "currency" }, { iso_code: "KWD", name: "Kuwaiti Dinar", symbol: "KWD", subunit_to_unit: 1000, type: "currency" }] };
      if (String(url).includes("nominatim")) return { ok: true, status: 200, json: async () => ({ address: { country_code: "mx" }, licence: "OpenStreetMap contributors" }) };
      return { ok: false, status: 404, json: async () => ({}) };
    },
    listen: listen ? { start() { listenStarts++; }, stop() { listenStops++; } } : undefined,
    location: { async get() { locationCalls++; return { latitude: 25, longitude: -100, coarse: true }; } },
  };
  const context = vm.createContext({ iolocal: api, Date, Intl, URL, URLSearchParams, setInterval: () => 1, clearInterval() {} });
  vm.runInContext(`${source}\nglobalThis.__currency = { S, convert, rateFor, currencyDigits, ageDays, pairRateDate, pairIsStale, parseNumberWords, currencyCandidates, parseCommand, refresh, offerCurrencies, press, turn, handleCommand, onListen, suggestLocalCurrency, selectList, draw };`, context);
  return { ...context.__currency, handlers, storage, requests, drawings, get listenStarts() { return listenStarts; }, get listenStops() { return listenStops; }, get locationCalls() { return locationCalls; } };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test("manifest scopes network and optional Lens permissions to Currency", () => {
  assert.equal(manifest.package, "local.haz.currency");
  assert.deepEqual(manifest.permissions, ["iolocal.listen", "iolocal.location.coarse"]);
  assert.deepEqual(manifest.networkHosts, ["api.frankfurter.dev", "nominatim.openstreetmap.org"]);
  assert.equal(manifest.settings.find((item) => item.key === "homeCurrency").default, undefined);
});

test("EUR-base ratios match the same pair rate and convert amounts locally", () => {
  const h = harness();
  assert.equal(h.rateFor("USD", "GBP", { USD: 1.25, GBP: 0.8 }), 0.64);
  h.S.from = "USD"; h.S.to = "GBP"; h.S.rates = { USD: 1.25, GBP: 0.8 };
  h.handleCommand("Swap currencies");
  assert.equal(h.S.from, "GBP");
  assert.equal(h.S.to, "USD");
  assert.equal(h.convert(150, "USD", "GBP", { USD: 1.25, GBP: 0.8 }), 96);
  assert.equal(h.convert(49, "EUR", "GBP", { GBP: 0.8 }), 39.2);
  assert.equal(h.convert(10, "JPY", "EUR", { JPY: 160 }), 0.06);
  assert.equal(h.convert(1, "GBP", "GBP", {}), 1);
  assert.equal(h.convert(1, "XXX", "GBP", { GBP: 0.8 }), null);
});

test("rounding follows currency minor units and handles large and decimal amounts", () => {
  const h = harness();
  assert.equal(h.currencyDigits("JPY", {}, 2), 0);
  assert.equal(h.currencyDigits("KWD", {}, 4), 3);
  assert.equal(h.currencyDigits("GBP", {}, 3), 2);
  assert.equal(h.convert(123456789.12, "EUR", "GBP", { GBP: 0.8 }, 2), 98765431.3);
  assert.equal(h.convert(12.345, "EUR", "JPY", { JPY: 160 }, 0), 1975);
  assert.equal(h.convert(-1, "EUR", "GBP", { GBP: 0.8 }), null);
});

test("parses spoken numbers and requested natural-language conversion commands", () => {
  const h = harness();
  assert.equal(h.parseNumberWords("twenty-five dollars and fifty cents"), 25.5);
  assert.equal(h.parseNumberWords("one thousand five hundred"), 1500);
  assert.deepEqual(JSON.parse(JSON.stringify(h.parseCommand("How much is 49 euros?", { from: "USD", to: "GBP" }))), { kind: "convert", amount: 49, from: "EUR", to: "GBP" });
  assert.deepEqual(JSON.parse(JSON.stringify(h.parseCommand("Convert twenty-five dollars and fifty cents.", { from: "EUR", to: "GBP" }))), { kind: "clarify", ambiguous: "dollar", message: "Which dollar? Choose its ISO code", candidates: ["USD", "CAD", "AUD", "NZD", "SGD", "HKD"] });
  assert.equal(h.parseCommand("Split 120 euros between four people").people, 4);
  assert.equal(h.parseCommand("Split 120 dollars between four people").kind, "clarify");
  assert.deepEqual(JSON.parse(JSON.stringify(h.parseCommand("Add a three percent transaction fee"))), { kind: "fee", percent: 3 });
  assert.deepEqual(JSON.parse(JSON.stringify(h.parseCommand("Add a 15 percent tip"))), { kind: "tipPercent", percent: 15 });
  assert.equal(h.parseCommand("Switch to Mexican pesos").to, "MXN");
  assert.equal(h.parseCommand("Change currency to Canadian dollars").to, "CAD");
  h.S.currencyMeta = { PLN: { name: "Polish Zloty", symbol: "PLN", subunit_to_unit: 100 } };
  assert.equal(h.parseCommand("Convert 25 PLN to GBP", { from: "USD", to: "GBP" }).from, "PLN");
  assert.equal(h.parseCommand("What is the exchange rate for euros?").from, "EUR");
  assert.equal(h.parseCommand("Swap currencies").kind, "swap");
  assert.equal(h.parseCommand("Refresh exchange rates").kind, "refresh");
  assert.equal(h.parseCommand("Repeat last conversion").kind, "repeat");
});

test("asks for ambiguous names and lets Crown selection complete the command", () => {
  const h = harness();
  const parsed = h.parseCommand("Convert 150 dollars to British pounds", { from: "EUR", to: "GBP" });
  assert.equal(parsed.kind, "clarify");
  assert.equal(parsed.ambiguous, "dollar");
  h.S.rates = { USD: 1.25, GBP: 0.8, EUR: 1 };
  h.handleCommand("Convert 150 dollars to British pounds");
  h.S.selectedPlace = 1; h.selectList();
  assert.equal(h.S.screen, "home");
  assert.equal(h.S.from, "USD");
  assert.equal(h.S.to, "GBP");
  assert.equal(h.S.amount, 150);
  assert.equal(h.convert(h.S.amount, h.S.from, h.S.to, h.S.rates), 96);
});

test("voice starts only on a press, shows interim speech, and ends cleanly on final or problem", () => {
  const h = harness();
  h.press();
  assert.equal(h.listenStarts, 1);
  assert.equal(h.S.listening, true);
  h.onListen({ text: "How much is 49 euros?", final: false });
  assert.equal(h.S.listenText, "How much is 49 euros?");
  assert.equal(h.S.listening, true);
  h.onListen({ text: "How much is 49 euros?", final: true });
  assert.equal(h.S.listening, false);
  assert.equal(h.S.amount, 49);
  assert.equal(h.S.from, "EUR");
  assert.equal(h.listenStops, 1);
  h.press(); h.onListen({ problem: "recognition timeout" });
  assert.equal(h.S.listening, false);
  assert.equal(h.S.message, "Speech stopped - retry or use Crown");
  h.press(); h.press();
  assert.equal(h.S.listening, false);
  assert.equal(h.listenStops, 3);
});

test("voice unavailable leaves Crown amount adjustment and companion text configuration", () => {
  const h = harness({ listen: false });
  h.press();
  assert.equal(h.S.message, "Voice unavailable - use Crown or Lens text");
  h.turn(7);
  assert.equal(h.S.amount, 17);
  assert.equal(manifest.settings.some((item) => item.key === "amount" && item.kind === "text"), true);
});

test("manual Crown entry can be cancelled with the documented two quick presses", () => {
  const h = harness();
  h.S.screen = "manual"; h.S.lastManualPressAt = Date.now();
  h.press();
  assert.equal(h.S.screen, "home");
  assert.equal(h.S.message, "Amount cancelled");
});

test("voice repeated-conversion command restores the last converted pair and amount", () => {
  const h = harness();
  h.S.rates = { EUR: 1, GBP: 0.8 };
  h.S.home = "GBP"; h.S.to = "GBP";
  h.handleCommand("How much is 49 euros?");
  assert.equal(h.S.amount, 49);
  assert.equal(h.S.from, "EUR");
  h.S.amount = 3;
  h.handleCommand("Repeat last conversion");
  assert.equal(h.S.amount, 49);
  assert.equal(h.S.from, "EUR");
  assert.equal(h.S.to, "GBP");
});

test("refresh caches the provider response, uses it offline, and never invents a missing rate", async () => {
  const h = harness();
  await h.refresh(false);
  assert.equal(h.S.rates.GBP, 0.8);
  assert.equal(h.S.rateDate, "2027-01-02");
  assert.equal(h.storage.get("rates").base, "EUR");
  assert.equal(h.requests.some((url) => url.endsWith("/rates?base=EUR")), true);
  h.S.rates = {}; h.S.rateDate = "";
  assert.equal(h.convert(2, "XXX", "GBP", h.S.rates), null);
  assert.equal(h.convert(2, "XXX", "GBP", h.S.rates), null);
});

test("stale dates are reported and configured table values remain exact", () => {
  const h = harness();
  assert.equal(h.ageDays("2026-12-28") > 3, true);
  assert.equal(h.S.amounts.join(","), "1,5,10,20,50,100,500,1000");
  assert.equal(h.S.menu.includes("Quick amounts"), true);
  h.S.rateDate = "2027-01-02"; h.S.rateDates = { USD: "2026-12-26", GBP: "2027-01-02" };
  assert.equal(h.pairIsStale(), true);
  assert.equal(h.pairRateDate(), "2026-12-26");
});

test("currency setup offers metadata and uses it for minor-unit display", async () => {
  const h = harness();
  await h.offerCurrencies();
  assert.equal(h.S.currencyMeta.JPY.subunit_to_unit, 1);
  assert.equal(h.currencyDigits("JPY", h.S.currencyMeta, 2), 0);
  assert.equal(h.currencyDigits("GBP", h.S.currencyMeta, 3), 2);
});

test("coarse location is requested only after a user selects the suggestion", async () => {
  const h = harness();
  assert.equal(h.locationCalls, 0);
  await h.suggestLocalCurrency();
  assert.equal(h.locationCalls, 1);
  assert.equal(h.S.suggestion, "MXN");
  assert.equal(h.S.from, "USD");
  h.selectList();
  assert.equal(h.S.from, "MXN");
  assert.equal(h.S.to, "GBP");
  assert.equal(h.requests.some((url) => url.includes("nominatim") && url.includes("zoom=3")), true);
});

