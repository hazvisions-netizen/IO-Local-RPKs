import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");
function harness({ values = {}, denyListen = false } = {}) {
  const handlers = new Map(), calls = [], draws = [], storage = new Map();
  const context = vm.createContext({
    URL, URLSearchParams, Date, Intl, console,
    iolocal: {
      settings: { get: (key) => values[key] ?? null },
      on: (event, handler) => { if (denyListen && event === "listen") throw new Error("speech off"); handlers.set(event, handler); },
      draw: (fn) => { const c = Object.fromEntries(["text", "line", "brackets"].map((key) => [key, (...args) => draws.push([key, ...args])])); fn(c); },
      fetch: async (url, options) => { calls.push({ url: String(url), options }); return { ok: true, status: 200, json: async () => ({ products: [], items: [], offers: [] }) }; },
      listen: { start() {}, stop() {} },
      storage: { get: async (key) => storage.get(key) ?? null, set: async (key, value) => storage.set(key, value) },
    },
  });
  vm.runInContext(`${source}\nglobalThis.__app = __pricechecker;`, context);
  return { ...context.__app, handlers, calls, draws, storage, context };
}

test("manifest declares only press-started speech and the two public food hosts", () => {
  const manifest = JSON.parse(fs.readFileSync(new URL("./manifest.json", import.meta.url), "utf8"));
  assert.equal(manifest.package, "local.pricechecker.app");
  assert.deepEqual(manifest.permissions, ["iolocal.listen"]);
  assert.deepEqual(manifest.networkHosts, ["world.openfoodfacts.org", "prices.openfoodfacts.org"]);
  assert.equal(manifest.settings.find((x) => x.key === "retailToken").kind, "secret");
  assert.equal(manifest.settings.find((x) => x.key === "retailAddress").kind, "address");
});

test("food product normalization keeps barcode, brand and package size", () => {
  const h = harness();
  const products = h.offProducts({ products: [{ code: "12345678", product_name: "Milk", brands: "Farm", quantity: "2 L" }, { code: "", product_name: "Missing code" }] });
  assert.equal(products.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(products[0])), { id: "off:12345678", code: "12345678", name: "Milk", brand: "Farm", quantity: "2 L", amount: null, unit: "", category: "", source: "Open Food Facts", condition: "new" });
});

test("Open Prices observations retain currency, date and shop location and no implied current stock", () => {
  const h = harness();
  const rows = h.priceRows({ items: [{ id: 9, price: 2.5, currency: "GBP", date: "2026-11-03", product: { product_name: "Tea", brands: "Leaf", quantity: "100 g", product_quantity: 100, product_quantity_unit: "g" }, location: { osm_name: "Market Shop", osm_address_city: "Leeds", osm_address_country: "GB" } }] });
  assert.equal(rows[0].retailer, "Market Shop");
  assert.equal(rows[0].observationDate, "2026-11-03");
  assert.equal(rows[0].availability, "Observed price · availability unknown");
  assert.equal(rows[0].delivery, null);
  assert.equal(rows[0].location, "Leeds, GB");
  assert.equal(rows[0].unitPrice, 25);
  assert.equal(rows[0].unitLabel, "GBP/kg");
});

test("retail response normalization omits invalid price and unknown delivery keeps total unknown", () => {
  const h = harness();
  const offers = h.normaliseRetail({ provider: "Demo", offers: [
    { title: "Headphones", retailer: "Shop", price: 99, currency: "GBP", deliveryCost: 4.5, condition: "new" },
    { title: "Used headphones", retailer: "Used Shop", price: 70, currency: "GBP", deliveryCost: null, condition: "used" },
    { title: "Bad", retailer: "Shop", price: -1, currency: "GBP" },
  ] });
  assert.equal(offers.length, 2);
  assert.equal(offers[0].total, 103.5);
  assert.equal(offers[1].total, null);
});

test("equivalence rejects mismatched model identifiers and accepts matching barcode", () => {
  const h = harness();
  assert.equal(h.equivalent({ brand: "Sony", name: "WH-CH720N" }, { brand: "Sony", title: "WH-CH520" }), false);
  assert.equal(h.equivalent({ brand: "Samsung", name: "990 Pro 2 TB black" }, { brand: "Samsung", title: "990 Pro 2 terabytes black" }), true);
  assert.equal(h.equivalent({ brand: "Samsung", name: "990 Pro 2 TB black" }, { brand: "Samsung", title: "990 Pro 1 TB white" }), false);
  assert.equal(h.equivalent({ code: "12345678" }, { code: "12345678" }), true);
});

test("voice parser extracts product, used mode, price ceiling and shop deal", () => {
  const h = harness();
  const search = h.parseCommand("Find this Dyson V15 under 100 pounds");
  assert.equal(search.query, "this Dyson V15");
  assert.equal(h.S.maxPrice, 100);
  const used = h.parseCommand("Search second-hand listings for a Nintendo Switch");
  assert.equal(used.mode, "used");
  assert.equal(used.query, "for a Nintendo Switch");
  const deal = h.parseCommand("The shop is charging 129 pounds for this product");
  assert.equal(deal.comparePrice, 129);
  assert.equal(deal.query, "");
});

test("custom endpoint must be HTTPS and receives only documented query parameters", () => {
  const h = harness({ values: { retailAddress: "https://prices.example/search", country: "GB", currency: "GBP" } });
  const request = h.providerUrl("Sony WH-CH720N", "retail");
  const url = new URL(request.url);
  assert.equal(url.searchParams.get("q"), "Sony WH-CH720N");
  assert.equal(url.searchParams.get("mode"), "retail");
  assert.equal(url.searchParams.get("country"), "GB");
  const bad = harness({ values: { retailAddress: "http://prices.example/search" } });
  assert.throws(() => bad.providerUrl("x", "retail"), /Retail provider must use HTTPS/);
});

test("denied speech registration is handled without crashing and no mic starts at launch", () => {
  const h = harness({ denyListen: true });
  assert.equal(h.S.listenAvailable, false);
  assert.equal(h.S.listening, false);
  h.handlers.get("press")();
  assert.equal(h.S.listening, false);
  assert.match(h.S.status, /Enable Speech text/);
});

test("Crown menu item selection reaches saved products and offers a visible back item", () => {
  const h = harness();
  h.handlers.get("turn")(4);
  h.handlers.get("press")();
  assert.equal(h.S.screen, "saved");
  assert.equal(h.S.pageItems.at(-1).type, "back");
});

test("voice final result stops listening and starts only a user-requested search", async () => {
  const h = harness();
  h.S.mode = "grocery";
  h.S.listenAvailable = true;
  h.S.listening = true;
  h.S.screen = "listening";
  h.handlers.get("listen")({ text: "Price check Twix 12345678", final: true });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(h.S.listening, false);
  assert.equal(h.S.query, "Twix 12345678");
  assert.equal(h.calls.length, 1);
  assert.match(h.calls[0].url, /world\.openfoodfacts\.org/);
});
