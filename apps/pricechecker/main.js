const OFF = "https://world.openfoodfacts.org";
const PRICES = "https://prices.openfoodfacts.org/api/v1";
const UA = "PriceChecker/0.1.0 (io-local hosted app)";
const LIMIT = 8;
const CACHE_MS = 10 * 60 * 1000;
const S = {
  screen: "home", cursor: 0, scroll: 0, mode: "all", query: "", transcript: "", status: "Ready · press Crown to speak",
  busy: false, listening: false, products: [], offers: [], currentProduct: null, currentOffer: null, saved: [], recent: [],
  cache: {}, comparePrice: null, showDelivery: false, phoneQuery: "", lastUpdated: null, pageItems: [],
};

function clean(value, max = 120) { return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max); }
function normal(value) { return clean(value, 200).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
function number(value) { const n = Number(value); return Number.isFinite(n) && n >= 0 ? n : null; }
function iso(value) { const d = value ? new Date(value) : null; return d && Number.isFinite(d.getTime()) ? d.toISOString() : null; }
function settings() {
  const get = (key) => { try { return iolocal.settings.get(key); } catch { return null; } };
  return {
    phoneQuery: clean(get("phoneQuery"), 120), country: clean(get("country"), 2).toUpperCase(),
    currency: clean(get("currency"), 3).toUpperCase(), retailAddress: clean(get("retailAddress"), 300),
    retailToken: clean(get("retailToken"), 512),
  };
}
function saveData() {
  try {
    void Promise.all([
      iolocal.storage.set("pricechecker.saved", S.saved.slice(0, 30)),
      iolocal.storage.set("pricechecker.recent", S.recent.slice(0, 8)),
    ]).catch(() => { S.status = "Could not save on phone"; draw(); });
  } catch { S.status = "Phone storage unavailable"; }
}
async function loadSaved() {
  try {
    const saved = await iolocal.storage.get("pricechecker.saved");
    const recent = await iolocal.storage.get("pricechecker.recent");
    if (Array.isArray(saved)) S.saved = saved.filter((x) => x && typeof x === "object").slice(0, 30);
    if (Array.isArray(recent)) S.recent = recent.filter((x) => x && typeof x === "object").slice(0, 8);
  }
  catch { S.status = "Saved products unavailable"; }
  draw();
}
function rememberRecent(product) {
  if (!product) return;
  S.recent = [product, ...S.recent.filter((x) => x.code !== product.code && normal(x.name) !== normal(product.name))].slice(0, 8);
  try { void iolocal.storage.set("pricechecker.recent", S.recent).catch(() => { S.status = "Could not save recent search"; }); } catch { S.status = "Phone storage unavailable"; }
}
function cacheGet(key) { const entry = S.cache[key]; return entry && Date.now() - entry.at < CACHE_MS ? entry.value : null; }
function cacheSet(key, value) { S.cache[key] = { at: Date.now(), value }; }
function offSearchUrl(query) {
  const params = new URLSearchParams({ search_terms: query, search_simple: "1", action: "process", json: "1", page_size: String(LIMIT), fields: "code,product_name,brands,quantity,product_quantity,product_quantity_unit,categories_tags" });
  return `${OFF}/cgi/search.pl?${params}`;
}
function offProducts(body) {
  return (Array.isArray(body?.products) ? body.products : []).map((item) => {
    const code = clean(item?.code, 32), name = clean(item?.product_name, 100);
    if (!code || !name) return null;
    return { id: `off:${code}`, code, name, brand: clean(item.brands, 60), quantity: clean(item.quantity, 40), amount: number(item.product_quantity), unit: clean(item.product_quantity_unit, 12), category: clean(item.categories_tags?.[0], 40), source: "Open Food Facts", condition: "new" };
  }).filter(Boolean);
}
function offProduct(body, code) {
  const p = body?.product;
  if (body?.status !== 1 || !p) return null;
  return offProducts({ products: [{ ...p, code: p.code || code }] })[0] || null;
}
function variantFacts(value) {
  const text = normal(value), facts = [];
  const units = { terabyte: "tb", terabytes: "tb", tb: "tb", gigabyte: "gb", gigabytes: "gb", gb: "gb", megabyte: "mb", megabytes: "mb", mb: "mb", kilogram: "kg", kilograms: "kg", kg: "kg", gram: "g", grams: "g", g: "g", litre: "l", litres: "l", liter: "l", liters: "l", ml: "ml", millilitre: "ml", millilitres: "ml", milliliter: "ml", milliliters: "ml", ounce: "oz", ounces: "oz", oz: "oz", pound: "lb", pounds: "lb", lbs: "lb", lb: "lb", inch: "in", inches: "in", in: "in", cm: "cm" };
  const size = /\b(\d+(?:\.\d+)?)\s*(terabytes?|tb|gigabytes?|gb|megabytes?|mb|kilograms?|kg|grams?|g|litres?|liters?|ml|millilitres?|milliliters?|ounces?|oz|pounds?|lbs?|inches?|inch|in|cm)\b/g;
  for (const match of text.matchAll(size)) {
    const unit = match[2].replace(/s$/, "");
    facts.push(`${Number(match[1])}${units[match[2]] || units[unit] || unit}`);
  }
  for (const colour of ["black", "white", "silver", "grey", "gray", "blue", "red", "green", "pink", "purple", "gold", "yellow", "orange", "brown"]) if (new RegExp(`\\b${colour}\\b`).test(text)) facts.push(`colour:${colour}`);
  return facts.sort();
}
function priceRows(body) {
  return (Array.isArray(body?.items) ? body.items : []).map((row) => {
    const p = row?.product || {}, location = row?.location || {};
    const price = number(row?.price), currency = clean(row?.currency, 3).toUpperCase();
    if (price === null || !currency) return null;
    const date = clean(row?.date, 20), store = clean(location?.osm_name || location?.name || location?.osm_brand || location?.osm_brand_name || "Community observation", 52);
    const amount = number(p.product_quantity), unit = clean(p.product_quantity_unit, 12).toLowerCase();
    let unitPrice = null, unitLabel = "";
    if (amount > 0 && ["g", "kg", "ml", "l"].includes(unit)) {
      const scale = unit === "g" || unit === "ml" ? 1000 / amount : 1 / amount;
      unitPrice = Math.round(price * scale * 100) / 100;
      unitLabel = unit === "g" || unit === "kg" ? `${currency}/kg` : `${currency}/L`;
    } else if (amount > 0 && unit === "unit") { unitPrice = Math.round(price / amount * 100) / 100; unitLabel = `${currency}/item`; }
    return {
      id: `open-prices:${row.id}`, title: clean(p.product_name, 100), brand: clean(p.brands, 60), model: "", retailer: store,
      price, currency, delivery: null, condition: "new", availability: "Observed price · availability unknown", url: clean(location?.osm_url || location?.url || "", 500),
      timestamp: iso(date), observationDate: date, quantity: clean(p.quantity, 40), unitPrice, unitLabel, location: clean([location?.osm_address_city, location?.osm_address_country].filter(Boolean).join(", "), 48),
      provider: "Open Prices", total: null, comparable: true,
    };
  }).filter(Boolean);
}
function equivalent(a, b) {
  if (!a || !b) return false;
  if (a.code && b.code && a.code === b.code) return true;
  const left = normal(`${a.brand || ""} ${a.name || a.title || ""} ${a.quantity || ""} ${a.model || ""}`);
  const right = normal(`${b.brand || ""} ${b.name || b.title || ""} ${b.quantity || ""} ${b.model || ""}`);
  if (!left || !right) return false;
  const leftFacts = variantFacts(left), rightFacts = variantFacts(right);
  if ((leftFacts.length || rightFacts.length) && leftFacts.join("|") !== rightFacts.join("|")) return false;
  const model = (v) => (normal(v).match(/\b[a-z]*\d[a-z0-9-]*\b/g) || []).filter((t) => t.length >= 4);
  const lm = model(left), rm = model(right);
  if (lm.length && rm.length && !lm.some((token) => rm.includes(token))) return false;
  const aTokens = new Set(left.split(" ").filter((x) => x.length > 2));
  const bTokens = new Set(right.split(" ").filter((x) => x.length > 2));
  const overlap = [...aTokens].filter((x) => bTokens.has(x)).length;
  return overlap / Math.max(1, Math.min(aTokens.size, bTokens.size)) >= 0.55;
}
function normaliseRetail(body, providerName = "Custom provider") {
  const offers = Array.isArray(body?.offers) ? body.offers : [];
  return offers.slice(0, 30).map((item, index) => {
    const price = number(item?.price), currency = clean(item?.currency, 3).toUpperCase();
    if (price === null || !/^[A-Z]{3}$/.test(currency)) return null;
    const delivery = item?.deliveryCost === null || item?.deliveryCost === undefined ? null : number(item.deliveryCost);
    const total = delivery === null ? null : Math.round((price + delivery) * 100) / 100;
    const condition = ["new", "used", "refurbished", "auction"].includes(String(item.condition).toLowerCase()) ? String(item.condition).toLowerCase() : "unknown";
    return {
      id: clean(item.id || `${providerName}:${index}`, 100), title: clean(item.title, 120), brand: clean(item.brand, 50), model: clean(item.model, 50),
      retailer: clean(item.retailer || providerName, 50), price, currency, delivery, condition,
      availability: clean(item.availability || "Unknown", 48), url: clean(item.url, 500), timestamp: iso(item.timestamp || body?.timestamp),
      quantity: clean(item.attributes?.size || item.attributes?.capacity || "", 32), provider: clean(item.provider || providerName, 40), total,
      comparable: item.comparable !== false,
    };
  }).filter((x) => x && x.title && x.retailer).sort((a, b) => (a.total ?? Infinity) - (b.total ?? Infinity) || a.price - b.price);
}
function providerUrl(query, mode) {
  const cfg = settings();
  if (!cfg.retailAddress) return null;
  let url;
  try { url = new URL(cfg.retailAddress); } catch { throw new Error("Retail provider address is invalid"); }
  if (url.protocol !== "https:") throw new Error("Retail provider must use HTTPS");
  url.searchParams.set("q", query); url.searchParams.set("mode", mode); url.searchParams.set("limit", "12");
  if (cfg.country) url.searchParams.set("country", cfg.country);
  if (cfg.currency) url.searchParams.set("currency", cfg.currency);
  return { url: url.toString(), token: cfg.retailToken };
}
async function requestJson(url, headers = {}) {
  const response = await iolocal.fetch(url, { method: "GET", headers: { Accept: "application/json", ...headers } });
  if (!response.ok) throw new Error(`Provider returned HTTP ${response.status}`);
  return response.json();
}
async function searchProducts(query) {
  const cleanQuery = clean(query, 100);
  if (!cleanQuery) throw new Error("Say a product name or barcode");
  const code = cleanQuery.replace(/\s/g, "");
  const key = `products:${code}`;
  const cached = cacheGet(key); if (cached) return cached;
  if (/^\d{8,14}$/.test(code)) {
    const result = offProduct(await requestJson(`${OFF}/api/v2/product/${encodeURIComponent(code)}.json?fields=code,product_name,brands,quantity,product_quantity,product_quantity_unit,categories_tags`), code);
    const found = result ? [result] : [];
    cacheSet(key, found); return found;
  }
  const result = offProducts(await requestJson(offSearchUrl(cleanQuery), { "User-Agent": UA }));
  cacheSet(key, result); return result;
}
async function searchOffers(product, mode = S.mode) {
  if (!product) throw new Error("Choose a product first");
  if (mode === "grocery") {
    if (!product.code) throw new Error("This food has no barcode for price lookup");
    const key = `prices:${product.code}`; const cached = cacheGet(key); if (cached) return cached;
    const body = await requestJson(`${PRICES}/prices?product_code=${encodeURIComponent(product.code)}&size=24`, { "User-Agent": UA });
    const rows = priceRows(body);
    cacheSet(key, rows); return rows;
  }
  const request = providerUrl(product.name, mode === "used" ? "used" : "retail");
  if (!request) throw new Error("No general retail provider is configured. Add an authorised HTTPS endpoint in Lens setup, or use Grocery mode.");
  const key = `retail:${normal(product.name)}:${mode}`; const cached = cacheGet(key); if (cached) return cached;
  const headers = request.token ? { Authorization: `Bearer ${request.token}` } : {};
  const body = await requestJson(request.url, headers);
  const rows = normaliseRetail(body, body?.provider || "Custom provider").filter((offer) => mode !== "used" || ["used", "refurbished", "auction"].includes(offer.condition));
  cacheSet(key, rows); return rows;
}
function productFromOffer(offer) { return { id: offer.id, code: "", name: offer.title, brand: offer.brand, model: offer.model, quantity: offer.quantity, source: offer.provider, condition: offer.condition }; }
function parseCommand(raw) {
  let text = clean(raw, 160), lower = text.toLowerCase();
  if (/^(save|favourite|favorite) (this|it|product)/i.test(text)) return { action: "save" };
  if (/delivery costs|shipping|postage/.test(lower)) return { action: "delivery" };
  const deal = lower.match(/(?:(?:the )?shop is charging|store price is|in store price is|they want)\s*(?:£|\$|€)?\s*(\d+(?:\.\d{1,2})?)/);
  if (deal) {
    const amount = Number(deal[1]);
    const start = lower.indexOf(deal[0]);
    text = (text.slice(0, start) + text.slice(start + deal[0].length)).replace(/\b(?:pounds?|dollars?|euros?)\b/gi, " ").replace(/^\s*(?:the\s+)?(?:for|on)\s+(?:this|that)\s+(?:product|one)\b/i, " ").replace(/[,.!?]+/g, " ").trim();
    return { action: "search", query: stripPrefix(text) || S.query, mode: S.mode, comparePrice: amount };
  }
  const cap = lower.match(/(?:under|below|less than)\s*(?:£|\$|€)?\s*(\d+(?:\.\d{1,2})?)/);
  if (cap) S.maxPrice = Number(cap[1]); else S.maxPrice = null;
  const used = /second[ -]?hand|used|refurbished/.test(lower);
  if (/grocery|food|barcode/.test(lower)) S.mode = "grocery";
  else if (used) S.mode = "used";
  return { action: "search", query: stripPrefix(text), mode: S.mode };
}
function stripPrefix(value) {
  return clean(value, 140).replace(/^(?:please\s+)?(?:price check|price-check|find the cheapest|find|how much is|search for|search|compare|look up)\s+/i, "").replace(/\b(?:under|below|less than)\s*(?:£|\$|€)?\s*\d+(?:\.\d{1,2})?/gi, " ").replace(/\b(?:grocery|groceries|food|barcode)\b/gi, " ").replace(/\b(?:second[ -]?hand|used|refurbished)\s+listings?\b/gi, " ").replace(/\b(?:in pounds?|in dollars?|in euros?|pounds?|dollars?|euros?)\b/gi, " ").replace(/\s+/g, " ").trim();
}
function filteredOffers() {
  let list = S.offers.filter((x) => x.comparable !== false);
  if (S.maxPrice !== null && S.maxPrice !== undefined) list = list.filter((x) => (x.total ?? x.price) <= S.maxPrice);
  if (S.currentProduct) list = list.filter((x) => equivalent(S.currentProduct, productFromOffer(x)) || x.provider === "Open Prices");
  return list.slice().sort((a, b) => {
    const at = a.total, bt = b.total;
    if (at !== null && at !== undefined && bt !== null && bt !== undefined) return at - bt;
    if (at !== null && at !== undefined) return -1;
    if (bt !== null && bt !== undefined) return 1;
    return a.price - b.price;
  });
}
function dealSummary() {
  const list = filteredOffers().filter((x) => x.currency === S.dealCurrency || !S.dealCurrency);
  const online = list.find((x) => x.total !== null) || list[0];
  if (!online || S.comparePrice === null) return null;
  const delta = Math.round((S.comparePrice - (online.total ?? online.price)) * 100) / 100;
  return { online, delta, percent: online.price ? Math.round(Math.abs(delta) / online.price * 100) : 0 };
}
function items() {
  if (S.screen === "home") return [
    { type: "voice", label: "VOICE SEARCH", hint: "Press to speak" },
    { type: "mode", value: "grocery", label: S.mode === "grocery" ? "GROCERY MODE ON" : "Grocery mode" },
    { type: "mode", value: "all", label: S.mode === "all" ? "RETAIL SEARCH ON" : "Retail search" },
    { type: "mode", value: "used", label: S.mode === "used" ? "SECOND HAND ON" : "Second hand" },
    { type: "saved", label: `Saved products (${S.saved.length})` },
    { type: "recent", label: "Recent searches" },
    { type: "settings", label: "Settings and help" },
  ];
  if (S.screen === "products") return [...S.products.map((product, index) => ({ type: "product", product, label: `${product.brand ? `${product.brand} ` : ""}${product.name}`.slice(0, 58), index })), { type: "back", label: "← Back to search" }];
  if (S.screen === "offers") return [...filteredOffers().map((offer) => ({ type: "offer", offer, label: `${offer.currency} ${offer.price.toFixed(2)} · ${offer.retailer}`.slice(0, 58) })), { type: "back", label: "← Back to products" }];
  if (S.screen === "saved") return [...S.saved.map((product) => ({ type: "product", product, label: `${product.name}`.slice(0, 58) })), { type: "back", label: "← Back" }];
  if (S.screen === "recent") return [...S.recent.map((product) => ({ type: "product", product, label: product.name.slice(0, 58) })), { type: "back", label: "← Back" }];
  if (S.screen === "detail") return [{ type: "back", label: "← Back to offers" }, { type: "save", label: "Save product" }, { type: "delivery", label: S.showDelivery ? "Hide delivery details" : "Show delivery costs" }];
  if (S.screen === "deal") return [{ type: "back", label: "← Back to offers" }, { type: "save", label: "Save product" }];
  if (S.screen === "settings") return [{ type: "mode", value: "grocery", label: "Grocery prices · Open Prices" }, { type: "mode", value: "all", label: "Retail · custom provider" }, { type: "back", label: "← Back to menu" }];
  return [{ type: "back", label: "← Back" }];
}
function setItems() { S.pageItems = items(); S.cursor = Math.max(0, Math.min(S.cursor, S.pageItems.length - 1)); S.scroll = Math.max(0, Math.min(S.scroll, Math.max(0, S.pageItems.length - 4))); }
function currency(value, code) { try { return new Intl.NumberFormat(undefined, { style: "currency", currency: code, maximumFractionDigits: 2 }).format(value); } catch { return `${code} ${Number(value).toFixed(2)}`; } }
function shortDate(value) { if (!value) return "DATE UNKNOWN"; return value.slice(0, 10); }
function line(c, y) { c.line(18, y, 522, y, { tone: "trace" }); }
function draw() {
  setItems();
  iolocal.draw((c) => {
    c.text("PRICECHECKER", 18, 18, { size: 16, tone: "peak" });
    c.text(S.mode.toUpperCase(), 522, 18, { size: 16, align: "right", tone: "quiet" });
    line(c, 29);
    if (S.screen === "home") {
      c.text("SPEAK PRODUCT OR BARCODE", 20, 57, { size: 19, tone: "text" });
      c.text("“Price check Sony WH-CH720N”", 20, 84, { size: 16, tone: "quiet" });
      c.text("“Shop is charging 129 pounds”", 20, 106, { size: 16, tone: "quiet" });
      c.text("“Search second-hand listings”", 20, 128, { size: 16, tone: "quiet" });
      c.line(281, 43, 281, 169, { tone: "trace" });
      c.text("MENU", 302, 53, { size: 16, tone: "quiet" });
      S.pageItems.slice(S.scroll, S.scroll + 4).forEach((item, i) => {
        const selected = S.scroll + i === S.cursor;
        c.text(`${selected ? "> " : "  "}${item.label}`.slice(0, 26), 302, 73 + i * 22, { size: 16, tone: selected ? "peak" : "text" });
      });
      c.text(S.status.slice(0, 62), 20, 164, { size: 16, tone: S.busy || S.listening ? "peak" : "text" });
      c.text("TURN: MENU · PRESS: SELECT", 270, 205, { size: 16, align: "center", tone: "quiet" });
      return;
    }
    if (S.screen === "listening") {
      c.text(S.listening ? "MIC ON · LISTENING" : "VOICE SEARCH", 20, 59, { size: 22, tone: S.listening ? "peak" : "text" });
      c.text((S.transcript || "Say a product name, barcode or deal price").slice(0, 58), 20, 92, { size: 19, tone: "text" });
      c.text("Lens converts nearby speech to text", 20, 128, { size: 16, tone: "quiet" });
      c.text("PRESS: CANCEL · TURN: RETURN", 270, 205, { size: 16, align: "center", tone: "quiet" }); return;
    }
    if (S.screen === "products" || S.screen === "offers" || S.screen === "saved" || S.screen === "recent" || S.screen === "settings") {
      const heading = S.screen === "products" ? (S.mode === "grocery" ? "OPEN FOOD FACTS MATCHES" : "CHOOSE THE MATCH") : S.screen === "offers" ? (S.mode === "grocery" ? "OPEN PRICES OBSERVATIONS" : "AVAILABLE OFFERS") : S.screen.toUpperCase();
      c.text(heading, 20, 54, { size: 19, tone: "peak" });
      const start = S.scroll, visible = S.pageItems.slice(start, start + 4);
      visible.forEach((item, i) => {
        const y = 83 + i * 27, selected = start + i === S.cursor;
        if (selected) c.brackets(16, y - 18, 507, 24, { tone: "peak" });
        let label = item.label;
        if (item.type === "product" && item.product.quantity) label += ` · ${item.product.quantity}`;
        c.text(`${selected ? "> " : "  "}${label}`.slice(0, 52), 22, y, { size: 16, tone: selected ? "peak" : "text" });
      });
      c.text(S.status.slice(0, 60), 20, 192, { size: 16, tone: S.busy ? "peak" : "quiet" });
      c.text("TURN: SCROLL · PRESS: SELECT · BACK ITEM", 270, 214, { size: 16, align: "center", tone: "quiet" }); return;
    }
    if (S.screen === "detail") {
      const o = S.currentOffer || {};
      c.text((o.retailer || o.provider || "OFFER").toUpperCase().slice(0, 36), 20, 55, { size: 16, tone: "quiet" });
      c.text(currency(o.price || 0, o.currency || "GBP"), 20, 105, { size: 22, tone: "peak" });
      c.text(`${o.condition.toUpperCase()} · ${o.availability}`.slice(0, 52), 205, 76, { size: 16, tone: "text" });
      c.text(`DELIVERY ${o.delivery === null ? "UNKNOWN" : currency(o.delivery, o.currency)}${o.total === null ? " · TOTAL UNKNOWN" : ` · TOTAL ${currency(o.total, o.currency)}`}`, 205, 101, { size: 16, tone: "text" });
      c.text(`DATA ${shortDate(o.timestamp || o.observationDate)}${o.location ? ` · ${o.location}` : ""}`.slice(0, 56), 205, 128, { size: 16, tone: "quiet" });
      if (o.unitPrice !== null && o.unitPrice !== undefined) c.text(`UNIT ${currency(o.unitPrice, o.currency)} / ${o.unitLabel.slice(o.currency.length + 1)}`, 205, 153, { size: 16, tone: "text" });
      c.text((o.title || "").slice(0, 58), 20, 156, { size: 16, tone: "text" });
      c.text(o.url ? "LISTING DATA · PHONE LINK HANDOFF UNAVAILABLE" : "PRICE OBSERVATION · CHECK IN STORE", 270, 205, { size: 16, align: "center", tone: "quiet" }); return;
    }
    if (S.screen === "deal") {
      const summary = dealSummary();
      c.text(`IN STORE ${currency(S.comparePrice || 0, S.dealCurrency || "GBP")}`, 20, 62, { size: 19, tone: "text" });
      if (summary) {
        const verb = summary.delta > 0 ? "POTENTIAL SAVE" : summary.delta < 0 ? "STORE IS LOWER" : "SAME PRICE";
        c.text(verb, 20, 95, { size: 16, tone: "quiet" });
        c.text(currency(Math.abs(summary.delta), summary.online.currency), 20, 128, { size: 22, tone: "peak" });
        c.text(`${summary.percent}% · ONLINE ${currency(summary.online.total ?? summary.online.price, summary.online.currency)}`, 225, 105, { size: 16, tone: "text" });
        c.text(`${summary.online.retailer} · DELIVERY ${summary.online.delivery === null ? "UNKNOWN" : currency(summary.online.delivery, summary.online.currency)}`.slice(0, 52), 225, 130, { size: 16, tone: "text" });
      } else c.text("NO COMPARABLE OFFERS FOUND", 20, 113, { size: 19, tone: "text" });
      c.text("POTENTIAL COMPARISON · NOT A MARKET-WIDE LOWEST PRICE", 270, 205, { size: 16, align: "center", tone: "quiet" }); return;
    }
    c.text(S.status, 20, 96, { size: 19, tone: "text" });
    c.text("TURN OR PRESS TO GO BACK", 270, 205, { size: 16, align: "center", tone: "quiet" });
  });
}
function resetCursor() { S.cursor = 0; S.scroll = 0; }
function showProducts(products, query) {
  S.products = products; S.query = query; S.offers = []; S.currentProduct = null;
  if (!products.length) { S.screen = "message"; S.status = "No matching products found"; }
  else { S.screen = "products"; S.status = `${products.length} product match${products.length === 1 ? "" : "es"} · choose carefully`; }
  resetCursor(); draw();
}
async function runSearch(query, comparePrice = null, mode = S.mode) {
  if (S.busy) return;
  S.busy = true; S.status = "Searching permitted providers…"; S.query = clean(query, 100); S.comparePrice = comparePrice; S.dealCurrency = settings().currency || "GBP"; S.mode = mode; draw();
  try {
    if (mode === "grocery") {
      const products = await searchProducts(query);
      if (products.length === 1 && /^\d{8,14}$/.test(query.replace(/\s/g, ""))) await chooseProduct(products[0], comparePrice);
      else showProducts(products, query);
    } else {
      const products = [{ id: `query:${normal(query)}`, code: "", name: clean(query, 100), brand: "", model: "", source: "Search query", condition: mode === "used" ? "used" : "unknown" }];
      S.products = products; S.currentProduct = products[0]; rememberRecent(products[0]);
      const offers = await searchOffers(products[0], mode);
      S.offers = offers;
      if (comparePrice !== null) S.screen = "deal"; else S.screen = "offers";
      S.status = offers.length ? `${offers.length} listings · confirm model and condition` : "No offers returned";
      resetCursor();
    }
  } catch (error) { S.screen = "message"; S.status = clean(error?.message || "Search failed", 100); }
  finally { S.busy = false; draw(); }
}
async function chooseProduct(product, comparePrice = S.comparePrice) {
  if (!product) return;
  S.currentProduct = product; rememberRecent(product); S.busy = true; S.status = "Loading dated price observations…"; draw();
  try {
    S.offers = await searchOffers(product, "grocery");
    S.screen = comparePrice !== null ? "deal" : "offers";
    S.status = S.offers.length ? `${S.offers.length} observations · historical prices may be stale` : "No community price observations";
  } catch (error) { S.screen = "message"; S.status = clean(error?.message || "Price lookup failed", 100); }
  finally { S.busy = false; draw(); }
}
function addSaved(product) {
  if (!product) return;
  const entry = { ...product, savedAt: new Date().toISOString(), lastPrice: S.currentOffer ? { price: S.currentOffer.price, currency: S.currentOffer.currency, date: S.currentOffer.timestamp || S.currentOffer.observationDate || null } : null };
  S.saved = [entry, ...S.saved.filter((x) => x.code !== entry.code && normal(x.name) !== normal(entry.name))].slice(0, 30); saveData(); S.status = "Product saved on phone"; draw();
}
function activate(item) {
  if (!item) return;
  if (item.type === "voice") return startVoice();
  if (item.type === "mode") { S.mode = item.value; S.screen = "home"; S.status = `${item.value === "grocery" ? "Grocery observations" : item.value === "used" ? "Second-hand search" : "Retail search"} selected`; resetCursor(); draw(); return; }
  if (item.type === "product") return void chooseProduct(item.product);
  if (item.type === "offer") { S.currentOffer = item.offer; S.screen = "detail"; resetCursor(); draw(); return; }
  if (item.type === "save") { addSaved(S.currentProduct); return; }
  if (item.type === "delivery") { S.showDelivery = !S.showDelivery; S.status = S.showDelivery ? "Delivery costs shown where providers supply them" : S.status; draw(); return; }
  if (item.type === "saved") { S.screen = "saved"; resetCursor(); draw(); return; }
  if (item.type === "recent") { S.screen = "recent"; resetCursor(); draw(); return; }
  if (item.type === "settings") { S.screen = "settings"; resetCursor(); draw(); return; }
  if (item.type === "back") {
    S.screen = S.screen === "detail" || S.screen === "deal" ? "offers" : S.screen === "offers" ? (S.mode === "grocery" ? "products" : "home") : "home";
    resetCursor(); draw(); return;
  }
}
function startVoice() {
  if (!S.listenAvailable) { S.status = "Enable Speech text in Lens app permissions"; S.screen = "home"; draw(); return; }
  S.screen = "listening"; S.transcript = ""; S.listening = true; S.status = "Listening"; draw();
  try { iolocal.listen.start(); }
  catch (error) { S.listening = false; S.screen = "home"; S.status = clean(error?.message || "Voice permission unavailable", 90); draw(); }
}
function handleTranscript(event) {
  if (!S.listening) return;
  if (event?.problem) { S.listening = false; try { iolocal.listen.stop(); } catch {} S.screen = "home"; S.status = clean(event.problem, 90); draw(); return; }
  S.transcript = clean(event?.text, 140); draw();
  if (event?.final) {
    S.listening = false;
    try { iolocal.listen.stop(); } catch {}
    const command = parseCommand(S.transcript);
    if (command.action === "save") { addSaved(S.currentProduct); S.screen = "home"; draw(); return; }
    if (command.action === "delivery") { S.showDelivery = true; S.status = "Delivery shown on offer detail"; S.screen = S.currentOffer ? "detail" : "home"; draw(); return; }
    if (!command.query) { S.screen = "home"; S.status = "Say the product name after the price"; draw(); return; }
    void runSearch(command.query, command.comparePrice ?? null, command.mode || S.mode);
  }
}
function back() {
  if (S.listening) { S.listening = false; try { iolocal.listen.stop(); } catch {} S.screen = "home"; S.status = "Voice search cancelled"; draw(); return; }
  activate({ type: "back" });
}
function onAction(event) {
  const key = clean(typeof event === "string" ? event : event?.key || event?.action || event?.name, 40);
  if (key === "searchOnPhone") {
    const query = settings().phoneQuery;
    if (!query) return "Enter Product search text in Lens setup";
    S.screen = "home";
    return runSearch(query, null, S.mode).then(() => S.status);
  }
  if (key === "retailInfo") return "See PriceChecker instructions for the custom provider JSON schema";
  return "Unknown setup action";
}
try { iolocal.on("listen", handleTranscript); S.listenAvailable = true; }
catch { S.listenAvailable = false; }
iolocal.on("turn", (steps) => {
  if (S.screen === "listening") { back(); return; }
  S.cursor = Math.max(0, Math.min(S.pageItems.length - 1, S.cursor + Number(steps || 0)));
  if (S.cursor < S.scroll) S.scroll = S.cursor;
  if (S.cursor > S.scroll + 3) S.scroll = S.cursor - 3;
  draw();
});
iolocal.on("press", () => {
  if (S.screen === "listening") { back(); return; }
  if (S.screen === "home" && S.cursor === 0) { startVoice(); return; }
  activate(S.pageItems[S.cursor]);
});
iolocal.on("action", onAction);
iolocal.on("pause", () => { if (S.listening) { try { iolocal.listen.stop(); } catch {} S.listening = false; S.screen = "home"; S.status = "Listening stopped"; draw(); } });
iolocal.on("settings", () => { draw(); });
iolocal.on("stop", () => { if (S.listening) { try { iolocal.listen.stop(); } catch {} S.listening = false; } });
void loadSaved();
draw();

globalThis.__pricechecker = { S, clean, normal, offProducts, offProduct, priceRows, normaliseRetail, equivalent, parseCommand, stripPrefix, providerUrl, searchProducts, searchOffers, dealSummary, filteredOffers, handleTranscript, runSearch, chooseProduct, addSaved, onAction, settings };
