"use strict";

const API = "https://api.frankfurter.dev/v2";
const DEFAULT_AMOUNTS = [1, 5, 10, 20, 50, 100, 500, 1000];
const CURRENCY_NAMES = {
  USD: ["us dollar", "us dollars", "american dollar", "american dollars", "dollar", "dollars", "buck", "bucks"],
  CAD: ["canadian dollar", "canadian dollars", "canadian"], AUD: ["australian dollar", "australian dollars", "aussie dollars"],
  NZD: ["new zealand dollar", "new zealand dollars"], SGD: ["singapore dollar", "singapore dollars"],
  HKD: ["hong kong dollar", "hong kong dollars"], MXN: ["mexican peso", "mexican pesos"],
  ARS: ["argentine peso", "argentine pesos"], CLP: ["chilean peso", "chilean pesos"], COP: ["colombian peso", "colombian pesos"],
  PHP: ["philippine peso", "philippine pesos"], UYU: ["uruguayan peso", "uruguayan pesos"], DOP: ["dominican peso", "dominican pesos"],
  GBP: ["british pound", "british pounds", "pound sterling", "pounds sterling", "pound", "pounds", "quid"],
  EGP: ["egyptian pound", "egyptian pounds"], LBP: ["lebanese pound", "lebanese pounds"],
  EUR: ["euro", "euros"], JPY: ["japanese yen", "yen"], CNY: ["chinese yuan", "yuan", "renminbi"],
  INR: ["indian rupee", "indian rupees", "rupee", "rupees"], CHF: ["swiss franc", "swiss francs"],
  SEK: ["swedish krona", "swedish kronor", "swedish crowns"], NOK: ["norwegian krone", "norwegian kroner"],
  DKK: ["danish krone", "danish kroner"], BRL: ["brazilian real", "brazilian reais"], ZAR: ["south african rand", "rand"],
};
const CURRENCY_SYMBOLS = { GBP: "GBP", USD: "USD", EUR: "EUR", JPY: "JPY", CAD: "CAD", AUD: "AUD", NZD: "NZD", CHF: "CHF", CNY: "CNY", INR: "INR", MXN: "MXN", BRL: "BRL", ZAR: "ZAR", SEK: "SEK", NOK: "NOK", DKK: "DKK" };
const S = {
  screen: "home", menu: ["Convert", "Currencies", "Quick amounts", "Reference table", "Favourites", "Fee estimate", "Tip + split", "History", "Travel Mode", "Refresh rates", "Manual amount"],
  cursor: 0, subCursor: 0, amount: 10, from: "USD", to: "", home: "", rates: {}, rateDates: {}, rateDate: "", fetchedAt: 0,
  message: "Starting", list: [], listTitle: "", selectedPlace: 0, favorites: [], history: [], historyEnabled: true,
  amounts: DEFAULT_AMOUNTS, currencyMeta: {}, feePercent: 0, feeFixed: 0, tipPercent: 10, people: 1, decimals: 2,
  listening: false, listenText: "", wave: 0, travel: false, busy: false, lastPair: "", lastCmd: "", lastConversion: null, pendingSpeech: "", pendingAmbiguous: "", suggestion: "", tableCursor: 0, inputStep: 1, lastManualPressAt: 0,
};
let waveTimer = null;

function code(value) { return String(value || "").trim().toUpperCase(); }
function validAmount(value) { const n = Number(value); return Number.isFinite(n) && n >= 0 && n <= 1e12; }
function rateFor(from, to, rates) {
  const a = code(from), b = code(to);
  if (a === b) return 1;
  const ra = a === "EUR" ? 1 : Number(rates?.[a]);
  const rb = b === "EUR" ? 1 : Number(rates?.[b]);
  if (!(ra > 0) || !(rb > 0)) return null;
  return rb / ra;
}
function currencyDigits(currency, metadata = S.currencyMeta, preferred = S.decimals) {
  const c = code(currency), item = metadata?.[c];
  const unit = Number(item?.subunit_to_unit);
  let minor = unit > 0 ? Math.max(0, Math.min(4, Math.round(Math.log10(unit)))) : null;
  if (minor === null) {
    if (["BHD", "IQD", "JOD", "KWD", "LYD", "OMR", "TND"].includes(c)) minor = 3;
    else if (["BIF", "CLP", "DJF", "GNF", "ISK", "JPY", "KMF", "KRW", "PYG", "RWF", "UGX", "UYI", "VND", "VUV", "XAF", "XOF", "XPF"].includes(c)) minor = 0;
    else minor = 2;
  }
  return Math.min(Math.max(0, Math.min(4, Math.trunc(Number(preferred) || 0))), minor, 4);
}
function convert(amount, from, to, rates, decimals = 2) {
  const n = Number(amount), r = rateFor(from, to, rates);
  if (!Number.isFinite(n) || n < 0 || !Number.isFinite(r)) return null;
  const places = Math.max(0, Math.min(4, Math.trunc(Number(decimals) || 0)));
  return Number((n * r).toFixed(places));
}
function formatNumber(value, places = 2) {
  return Number(value).toLocaleString("en-GB", { minimumFractionDigits: places, maximumFractionDigits: places });
}
function ageDays(date) {
  if (!/^\d{4}-\d\d-\d\d$/.test(String(date))) return Infinity;
  const d = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(d.getTime()) ? Math.floor((Date.now() - d.getTime()) / 86400000) : Infinity;
}
function parseNumberWords(input) {
  const s = String(input).toLowerCase().replace(/-/g, " ").trim();
  const cents = s.match(/\b(.+?)\s+and\s+([a-z -]+?)\s+(?:cents?|pence)\b/);
  if (cents) {
    const whole = parseNumberWords(cents[1]), minor = parseNumberWords(cents[2]);
    if (whole !== null && minor !== null) return whole + minor / 100;
  }
  const numeric = s.replace(/,/g, "").match(/(?:\d+\.?\d*|\.\d+)/);
  if (numeric) return Number(numeric[0]);
  const tokens = s.replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
  const small = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  const tens = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  let total = 0, group = 0, fraction = "", afterPoint = false, found = false;
  for (const token of tokens) {
    if (token === "and" && !afterPoint) continue;
    if (token === "point" || token === "dot") { if (found) afterPoint = true; continue; }
    if (afterPoint && small[token] !== undefined && small[token] < 10) { fraction += String(small[token]); continue; }
    if (small[token] !== undefined) { group += small[token]; found = true; }
    else if (tens[token] !== undefined) { group += tens[token]; found = true; }
    else if (token === "hundred" && group) group *= 100;
    else if (token === "thousand") { total += (group || 1) * 1000; group = 0; found = true; }
    else if (token === "million") { total += (group || 1) * 1000000; group = 0; found = true; }
    else if (["cent", "cents", "penny", "pennies"].includes(token)) { if (!afterPoint && group) { fraction = String(group).padStart(2, "0"); group = 0; } }
  }
  if (!found) return null;
  return total + group + (fraction ? Number(`0.${fraction}`) : 0);
}
function currencyCandidates(text) {
  const knownCodes = new Set([...Object.keys(CURRENCY_NAMES), ...Object.keys(S.currencyMeta || {})]);
  const t = String(text).toLowerCase().replace(/\b[a-z]{3}\b/gi, (v) => knownCodes.has(v.toUpperCase()) ? ` ${v.toUpperCase()} ` : v);
  const found = [];
  for (const [c, names] of Object.entries(CURRENCY_NAMES)) if (new RegExp(`\\b${c}\\b`, "i").test(t) || names.some((name) => t.includes(name))) found.push(c);
  for (const c of knownCodes) if (new RegExp(`\\b${c}\\b`, "i").test(t)) found.push(c);
  let unique = [...new Set(found)];
  const qualifier = (pattern) => t.match(pattern)?.[1] || "";
  const dollarName = qualifier(/\b(us|american|canadian|australian|new zealand|singapore|hong kong)\s+dollars?\b/);
  const pesoName = qualifier(/\b(mexican|argentine|chilean|colombian|philippine|uruguayan|dominican)\s+pesos?\b/);
  const poundName = qualifier(/\b(british|sterling|egyptian|lebanese)\s+pounds?\b/);
  const explicitDollar = Boolean(dollarName), explicitPeso = Boolean(pesoName), explicitPound = Boolean(poundName);
  const dollarAmbiguous = /\b(?:dollars?|bucks?)\b/.test(t) && !explicitDollar;
  const pesoAmbiguous = /\bpesos?\b/.test(t) && !explicitPeso;
  const poundAmbiguous = /\bpounds?\b/.test(t) && !explicitPound;
  if (explicitDollar) {
    const chosen = { us: "USD", american: "USD", canadian: "CAD", australian: "AUD", "new zealand": "NZD", singapore: "SGD", "hong kong": "HKD" }[dollarName];
    unique = [...unique.filter((v) => !["USD", "CAD", "AUD", "NZD", "SGD", "HKD"].includes(v)), chosen];
  }
  if (explicitPeso) {
    const chosen = { mexican: "MXN", argentine: "ARS", chilean: "CLP", colombian: "COP", philippine: "PHP", uruguayan: "UYU", dominican: "DOP" }[pesoName];
    unique = [...unique.filter((v) => !["MXN", "ARS", "CLP", "COP", "PHP", "UYU", "DOP"].includes(v)), chosen];
  }
  if (explicitPound) {
    const chosen = { british: "GBP", sterling: "GBP", egyptian: "EGP", lebanese: "LBP" }[poundName];
    unique = [...unique.filter((v) => !["GBP", "EGP", "LBP"].includes(v)), chosen];
  }
  if (dollarAmbiguous) return { codes: ["USD", "CAD", "AUD", "NZD", "SGD", "HKD"], ambiguous: "dollar" };
  if (pesoAmbiguous) return { codes: ["MXN", "ARS", "CLP", "COP", "PHP", "UYU", "DOP"], ambiguous: "peso" };
  if (poundAmbiguous) return { codes: ["GBP", "EGP", "LBP"], ambiguous: "pound" };
  return { codes: unique, ambiguous: "" };
}
function parseCommand(text, current = { from: "USD", to: "GBP", amount: 10 }) {
  const raw = String(text || "").trim();
  const t = raw.toLowerCase().replace(/[’']/g, "").replace(/\s+/g, " ");
  if (!t) return { kind: "empty" };
  if (/\b(?:menu|open menu|show menu|settings)\b/.test(t)) return { kind: "menu" };
  if (/\b(?:cancel|go back|back)\b/.test(t)) return { kind: "back" };
  if (/\b(?:show|open) (?:the )?(?:reference )?table\b/.test(t)) return { kind: "table" };
  if (/\b(?:show|open) (?:my )?favourites\b/.test(t)) return { kind: "favourites" };
  if (/\b(?:show|open) (?:my )?history\b/.test(t)) return { kind: "history" };
  if (/\b(?:open|show) (?:the )?(?:fee|fees|fee estimate)\b/.test(t)) return { kind: "fees" };
  if (/\b(?:start|enable|open) travel mode\b/.test(t)) return { kind: "travel" };
  if (/\b(?:swap|switch the currencies|reverse the conversion)\b/.test(t)) return { kind: "swap" };
  if (/\b(?:refresh|update) (?:the )?(?:exchange )?rates\b/.test(t)) return { kind: "refresh" };
  if (/\b(?:repeat|again) (?:the )?(?:last )?(?:conversion|convert)\b|\brepeat last conversion\b/.test(t)) return { kind: "repeat" };
  const fee = t.match(/\b(?:add|set|use) (?:a )?(?:(?:transaction )?fee(?: of)?\s+([\d.]+|[a-z -]+?)|([\d.]+|[a-z -]+?)\s*(?:percent|per cent|%)\s+(?:transaction )?fee)\s*(?:percent|per cent|%)?\b/);
  if (fee) { const n = parseNumberWords(fee[1] || fee[2]); return n === null ? { kind: "clarify", message: "Say the fee percentage" } : { kind: "fee", percent: Math.min(20, Math.max(0, n)) }; }
  const split = t.match(/\bsplit\s+(.+?)\s+(?:between|among)\s+([\d]+|[a-z -]+?)\s+people\b/);
  if (split) {
    const amount = parseNumberWords(split[1]), people = parseNumberWords(split[2]);
    const cur = currencyCandidates(split[1]);
    if (cur.ambiguous) return { kind: "clarify", ambiguous: cur.ambiguous, message: `Which ${cur.ambiguous}? Choose its ISO code`, candidates: cur.codes };
    return amount === null || people === null ? { kind: "clarify", message: "Say the bill and number of people" } : { kind: "tip", amount, people: Math.max(1, Math.min(20, Math.trunc(people))), from: cur.codes[0] || current.from };
  }
  const tip = t.match(/\b(?:add|set) (?:a )?(?:(\d+(?:\.\d+)?)|([a-z -]+?))\s*(?:percent|per cent|%)\s+tip\b/);
  if (tip) { const n = tip[1] ? Number(tip[1]) : parseNumberWords(tip[2]); return n === null ? { kind: "clarify", message: "Say the tip percentage" } : { kind: "tipPercent", percent: Math.max(0, Math.min(100, n)) }; }
  const change = t.match(/\b(?:switch|change)(?: currency)? to\s+(.+?)(?:\s+currency)?[.!?]*$/);
  if (change) {
    const c = currencyCandidates(change[1]);
    const literal = change[1].trim().toUpperCase();
    if (/^[A-Z]{3}$/.test(literal) && !c.codes.includes(literal)) c.codes.push(literal);
    return c.ambiguous || c.codes.length > 1 ? { kind: "clarify", ambiguous: c.ambiguous, message: `Which ${c.ambiguous || "currency"}? Choose its ISO code`, candidates: c.codes } : c.codes[0] ? { kind: "pair", from: current.from, to: c.codes[0] } : { kind: "clarify", message: "Choose a supported currency" };
  }
  if (/\b(?:exchange rate|rate) for\b/.test(t)) {
    const c = currencyCandidates(t);
    return c.ambiguous ? { kind: "clarify", ambiguous: c.ambiguous, message: `Which ${c.ambiguous}? Choose its ISO code`, candidates: c.codes } : { kind: "rate", from: c.codes[0] || current.from };
  }
  const number = parseNumberWords(t);
  if (number === null) return { kind: "unknown", message: "Try: convert 25 euros to pounds" };
  const match = t.match(/\b(?:to|in|into)\s+([a-z ]+?)(?:[.!?]|$)/);
  const c = currencyCandidates(match ? t.slice(0, match.index) : t);
  if (c.ambiguous) return { kind: "clarify", ambiguous: c.ambiguous, message: `Which ${c.ambiguous}? Choose its ISO code`, candidates: c.codes };
  let to = "";
  if (match) {
    const destText = match[1].replace(/\b(?:please|today)\b/g, "").trim();
    const dest = currencyCandidates(destText);
    const literal = destText.toUpperCase();
    if (dest.ambiguous) return { kind: "clarify", ambiguous: dest.ambiguous, message: `Which ${dest.ambiguous}? Choose its ISO code`, candidates: dest.codes };
    if (/^[A-Z]{3}$/.test(literal) && !dest.codes.includes(literal)) dest.codes.push(literal);
    if (dest.codes.length > 1) return { kind: "clarify", message: "Choose one destination currency" };
    to = dest.codes[0] || "";
  }
  let from = c.codes[0] || "";
  if (!from && to && current.from === to) from = current.to;
  if (from && to && from === to && !c.codes.length) from = current.from;
  return { kind: "convert", amount: number, from: from || current.from, to: to || current.to };
}

function safeSet(key, value) { try { const p = iolocal.storage?.set?.(key, value); if (p?.catch) p.catch(() => {}); } catch {} }
function loadState() {
  const home = code(iolocal.settings?.get?.("homeCurrency")); if (home) S.home = home;
  const foreign = code(iolocal.settings?.get?.("foreignCurrency")); if (foreign) S.from = foreign;
  const amount = String(iolocal.settings?.get?.("amount") || ""); if (validAmount(amount)) S.amount = Number(amount);
  const amounts = String(iolocal.settings?.get?.("quickAmounts") || "").split(",").map(Number).filter((n) => Number.isFinite(n) && n > 0).slice(0, 16);
  if (amounts.length) S.amounts = amounts;
  const suggestion = code(iolocal.settings?.get?.("localSuggestion")); if (suggestion) S.suggestion = suggestion;
  S.travel = iolocal.settings?.get?.("travelMode") === true; S.historyEnabled = iolocal.settings?.get?.("historyEnabled") !== false;
  S.feePercent = Number(iolocal.settings?.get?.("feePercent") || 0); S.feeFixed = Number(iolocal.settings?.get?.("feeFixed") || 0);
  S.tipPercent = Number(iolocal.settings?.get?.("tipPercent") ?? 10); S.people = Number(iolocal.settings?.get?.("people") || 1);
  S.decimals = Number(iolocal.settings?.get?.("decimalPlaces") ?? 2);
  S.to = S.home;
}
async function restore() {
  try {
    const [cache, favorites, history, pair, last, metadata] = await Promise.all([iolocal.storage.get("rates"), iolocal.storage.get("favorites"), iolocal.storage.get("history"), iolocal.storage.get("pair"), iolocal.storage.get("lastConversion"), iolocal.storage.get("currencyMeta")]);
    if (cache && cache.base === "EUR" && cache.rates && typeof cache.rates === "object") { S.rates = cache.rates; S.rateDates = cache.rateDates && typeof cache.rateDates === "object" ? cache.rateDates : {}; S.rateDate = cache.date || ""; S.fetchedAt = Number(cache.savedAt) || 0; }
    if (Array.isArray(favorites)) S.favorites = favorites.filter((p) => /^[A-Z]{3}\/[A-Z]{3}$/.test(p)).slice(0, 12);
    if (Array.isArray(history)) S.history = history.slice(0, 20);
    if (metadata && typeof metadata === "object") S.currencyMeta = metadata;
    if (last && Number.isFinite(Number(last.amount)) && /^[A-Z]{3}\/[A-Z]{3}$/.test(`${last.from}/${last.to}`)) S.lastConversion = last;
    if (typeof pair === "string" && /^[A-Z]{3}\/[A-Z]{3}$/.test(pair)) { [S.from, S.to] = pair.split("/"); S.lastPair = pair; }
  } catch { S.message = "Local storage unavailable"; }
  if (!S.to || S.to === S.from) S.to = S.home || "GBP";
  if (S.fetchedAt && Date.now() - S.fetchedAt > 24 * 3600000) S.message = "Saved rate - check age";
  draw();
  if (!S.fetchedAt || Date.now() - S.fetchedAt > Math.max(6, Number(iolocal.settings?.get?.("refreshRates") || 24)) * 3600000) void refresh(false);
}
async function refresh(manual = true) {
  if (S.busy) return;
  S.busy = true; S.message = "Updating reference rates..."; draw();
  try {
    if (!Object.keys(S.currencyMeta).length) await fetchCurrencyMetadata();
    const response = await iolocal.fetch(`${API}/rates?base=EUR`, { method: "GET", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`Rates unavailable (${response.status})`);
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error("Unexpected rate data");
    const rates = {}, rateDates = {};
    let newest = "";
    for (const row of rows) if (S.currencyMeta[row?.quote] && row?.base === "EUR" && /^[A-Z]{3}$/.test(row.quote) && Number.isFinite(Number(row.rate)) && Number(row.rate) > 0 && /^\d{4}-\d\d-\d\d$/.test(row.date)) { rates[row.quote] = Number(row.rate); rateDates[row.quote] = row.date; if (row.date > newest) newest = row.date; }
    if (!newest || !rates.USD) throw new Error("No usable exchange rates");
    S.rates = rates; S.rateDates = rateDates; S.rateDate = newest; S.fetchedAt = Date.now();
    safeSet("rates", { base: "EUR", date: newest, rateDates, savedAt: S.fetchedAt, rates });
    S.message = `Reference rates ${newest}`;
  } catch (error) { S.message = S.rateDate ? `Offline - saved rates ${S.rateDate}` : "No saved rate for this pair"; }
  finally { S.busy = false; draw(); }
}
async function fetchCurrencyMetadata() {
  const response = await iolocal.fetch(`${API}/currencies`, { method: "GET", headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`Currency list unavailable (${response.status})`);
  const rows = await response.json();
  const metadata = {};
  for (const row of rows) if (row?.type === "currency" && /^[A-Z]{3}$/.test(row.iso_code)) metadata[row.iso_code] = { name: row.name, symbol: row.symbol || row.iso_code, subunit_to_unit: Number(row.subunit_to_unit) || 100 };
  S.currencyMeta = metadata; safeSet("currencyMeta", metadata);
  return metadata;
}
async function offerCurrencies() {
  if (!Object.keys(S.currencyMeta).length) await fetchCurrencyMetadata();
  const metadata = S.currencyMeta;
  const items = Object.entries(metadata).map(([iso_code, row]) => ({ value: iso_code, label: `${iso_code} - ${row.name}`.slice(0, 60), detail: row.symbol || iso_code, group: iso_code[0], icon: "reader" }));
  iolocal.settings.offer("homeCurrency", items); iolocal.settings.offer("foreignCurrency", items);
  iolocal.settings.status("home", { text: `${items.length} currencies ready`, tone: "ok" });
  return `${items.length} currencies ready`;
}
function pairValid(from, to) { return /^[A-Z]{3}$/.test(from) && /^[A-Z]{3}$/.test(to); }
function result() { return convert(S.amount, S.from, S.to, S.rates, currencyDigits(S.to)); }
function pairRateDate() { const dates = [S.from === "EUR" ? S.rateDate : S.rateDates[S.from], S.to === "EUR" ? S.rateDate : S.rateDates[S.to]].filter(Boolean).sort(); return dates[0] || S.rateDate; }
function pairIsStale() { return [S.from === "EUR" ? S.rateDate : S.rateDates[S.from], S.to === "EUR" ? S.rateDate : S.rateDates[S.to]].some((date) => date && ageDays(date) > 3); }
function savePair() { S.lastPair = `${S.from}/${S.to}`; safeSet("pair", S.lastPair); }
function addHistory() {
  if (result() === null) return;
  const entry = { amount: S.amount, from: S.from, value: result(), to: S.to, rate: rateFor(S.from, S.to, S.rates), rateDate: pairRateDate(), at: Date.now() };
  S.lastConversion = entry; safeSet("lastConversion", entry);
  if (S.historyEnabled) { S.history.unshift(entry); S.history = S.history.slice(0, 20); safeSet("history", S.history); }
}
function setPair(from, to) {
  if (!pairValid(from, to)) { S.message = "Use supported 3-letter currency codes"; return; }
  S.from = from; S.to = to; S.screen = "home"; S.cursor = 0; savePair();
  if (result() !== null) addHistory();
  if (rateFor(S.from, S.to, S.rates) === null) void refresh(false);
  draw();
}
function swap() { [S.from, S.to] = [S.to, S.from]; savePair(); addHistory(); S.message = "Currencies swapped"; draw(); }
function toggleFavorite() {
  const key = `${S.from}/${S.to}`;
  S.favorites = S.favorites.includes(key) ? S.favorites.filter((p) => p !== key) : [key, ...S.favorites].slice(0, 12);
  safeSet("favorites", S.favorites); S.message = S.favorites.includes(key) ? "Pair saved to favourites" : "Favourite removed"; draw();
}
function submitConversion(amount, from, to) { S.amount = amount; S.from = from; S.to = to; S.screen = "home"; S.message = "Converted"; savePair(); addHistory(); if (result() === null) void refresh(false); draw(); }
function handleCommand(text) {
  const c = parseCommand(text, { from: S.from, to: S.to, amount: S.amount }); S.lastCmd = String(text).slice(0, 160);
  if (c.kind === "convert") { submitConversion(c.amount, c.from, c.to); return; }
  if (c.kind === "swap") { swap(); return; }
  if (c.kind === "refresh") { void refresh(true); return; }
  if (c.kind === "repeat") { if (S.lastConversion) submitConversion(S.lastConversion.amount, S.lastConversion.from, S.lastConversion.to); else S.message = "No previous conversion"; draw(); return; }
  if (c.kind === "pair") { setPair(c.from, c.to); return; }
  if (c.kind === "menu") { enterMenu(); return; }
  if (c.kind === "back") { back(); return; }
  if (c.kind === "table") { S.screen = "table"; draw(); return; }
  if (c.kind === "favourites") { S.screen = "currencies"; S.listTitle = "FAVOURITE PAIRS"; S.list = [...S.favorites, "Save current pair", "Back"]; S.selectedPlace = 0; draw(); return; }
  if (c.kind === "history") { S.screen = "history"; S.subCursor = 0; draw(); return; }
  if (c.kind === "fees") { S.screen = "fees"; draw(); return; }
  if (c.kind === "travel") { S.travel = true; S.screen = "travel"; S.selectedPlace = 0; draw(); return; }
  if (c.kind === "fee") { S.feePercent = c.percent; S.message = `Estimated fee ${c.percent}%`; S.screen = "fees"; draw(); return; }
  if (c.kind === "tipPercent") { S.tipPercent = c.percent; S.screen = "tip"; S.message = `Tip set to ${c.percent}%`; draw(); return; }
  if (c.kind === "tip") { S.amount = c.amount; S.people = c.people; if (c.from) S.from = c.from; S.to = S.home; S.screen = "tip"; S.message = `Bill split ${c.people} ways`; draw(); return; }
  if (c.kind === "rate") { const r = rateFor(c.from, S.to, S.rates); S.message = r === null ? `No cached ${c.from} rate` : `1 ${c.from} = ${formatNumber(r, 4)} ${S.to}`; draw(); return; }
  S.screen = "home"; S.message = c.message || (c.kind === "clarify" ? "Choose a currency from the list" : "Try another phrase");
  if (c.candidates?.length) { S.pendingSpeech = String(text); S.pendingAmbiguous = c.ambiguous || ""; S.list = ["Back", ...new Set(c.candidates)]; S.listTitle = c.message; S.selectedPlace = 0; S.screen = "currencies"; }
  draw();
}
function startVoice() {
  if (S.listening) return;
  if (!iolocal.listen || typeof iolocal.listen.start !== "function") { S.message = "Voice unavailable - use Crown or Lens text"; draw(); return; }
  S.listening = true; S.listenText = "Say a conversion"; S.wave = 0; S.message = "Listening..."; draw();
  try {
    const started = iolocal.listen.start();
    if (started?.catch) started.catch(() => { S.listening = false; stopWave(); S.message = "Voice unavailable - use Crown or Lens text"; draw(); });
  } catch { S.listening = false; stopWave(); S.message = "Voice unavailable - use Crown or Lens text"; draw(); }
  waveTimer = setInterval(() => { if (!S.listening) return stopWave(); S.wave = (S.wave + 1) % 4; draw(); }, 600);
}
function stopWave() { if (waveTimer !== null) { clearInterval(waveTimer); waveTimer = null; } }
function stopVoice() { S.listening = false; stopWave(); try { const p = iolocal.listen?.stop?.(); if (p?.catch) p.catch(() => {}); } catch {} }
function onListen(event) {
  if (!S.listening) return;
  if (event?.problem) { stopVoice(); S.message = "Speech stopped - retry or use Crown"; draw(); return; }
  if (event?.text) { S.listenText = String(event.text).slice(0, 90); S.message = event.final ? "Recognised" : "Hearing..."; draw(); }
  if (event?.final) { const text = String(event.text || "").trim(); stopVoice(); if (text) handleCommand(text); else { S.message = "No speech heard - press to retry"; draw(); } }
}
function line(c, x1, y1, x2, y2, tone = "quiet", width = 2) { c.line(x1, y1, x2, y2, { tone, width }); }
function drawHome(c) {
  c.text(S.travel ? "TRAVEL" : "CURRENCY", 14, 17, { size: 16, tone: "quiet" });
  c.text(`${S.from}  >  ${S.to}`, 526, 17, { size: 16, align: "right", tone: "text" });
  const amount = result();
  if (amount === null) {
    c.text("NO SAVED RATE", 526, 85, { size: 22, align: "right", tone: "peak" });
    c.text(`Enter an amount in ${S.from}`, 526, 114, { size: 16, align: "right", tone: "text" });
  } else {
    const value = formatNumber(amount, currencyDigits(S.to));
    c.number(value, 526, 35, { height: value.length > 11 ? 43 : 57, align: "right", tone: "peak" });
    c.text(S.to, 526, 104, { size: 19, align: "right", tone: "text" });
  }
  line(c, 14, 127, 526, 127);
  c.text(`${formatNumber(S.amount, currencyDigits(S.from))} ${S.from}`, 14, 149, { size: 19, tone: "text" });
  const rate = rateFor(S.from, S.to, S.rates);
  c.text(rate === null ? "RATE --" : `1 ${S.from} = ${formatNumber(rate, 4)} ${S.to}`, 526, 149, { size: 16, align: "right", tone: "text" });
  const pairDate = pairRateDate(), stale = pairIsStale();
  c.text(pairDate ? `REF ${pairDate}${stale ? "  STALE" : ""}` : "NO RATE SAVED", 14, 174, { size: 16, tone: stale ? "peak" : "quiet" });
  const status = S.message || (S.fetchedAt ? "CACHED" : "Waiting for rates");
  c.text(status.slice(0, 45), 526, 174, { size: 16, align: "right", tone: S.message.startsWith("Offline") || ageDays(S.rateDate) > 3 ? "peak" : "quiet" });
  c.text("Press: voice   Turn: amount   Say 'menu' for options", 14, 204, { size: 16, tone: "quiet" });
  if (S.listening) {
    c.rect(0, 0, 540, 220, { tone: "trace", width: 2 }); c.circle(24, 19, 5, { tone: "peak" });
    c.text("MIC ON", 40, 19, { size: 16, tone: "peak" });
    const heights = [5, 10, 6, 13, 7, 11, 4, 9];
    for (let i = 0; i < heights.length; i++) { const h = heights[(i + S.wave) % heights.length]; c.line(426 + i * 11, 20 - h, 426 + i * 11, 20 + h, { tone: "peak", width: 2 }); }
    c.text(S.listenText.slice(0, 52), 14, 198, { size: 16, tone: "peak" });
  }
}
function drawList(c, title, items, cursor) {
  c.text(title.slice(0, 42), 14, 18, { size: 19, tone: "peak" });
  const start = Math.max(0, Math.min(cursor - 3, items.length - 6));
  for (let i = start; i < Math.min(items.length, start + 6); i++) {
    const y = 49 + (i - start) * 27;
    if (i === cursor) c.rect(10, y - 13, 520, 25, { tone: "quiet", width: 2 });
    c.text(`${i === cursor ? ">" : " "} ${String(items[i]).slice(0, 45)}`, 18, y, { size: 16, tone: i === cursor ? "peak" : "text" });
  }
  c.text("Turn: move   Press: choose   Say 'back' to return", 14, 207, { size: 16, tone: "quiet" });
}
function drawTable(c) {
  c.text(`REFERENCE  ${S.from} > ${S.to}`, 14, 18, { size: 19, tone: "peak" });
  const start = Math.max(0, Math.min(S.tableCursor - 3, S.amounts.length - 6));
  for (let i = start; i < Math.min(S.amounts.length, start + 6); i++) {
    const amount = S.amounts[i], value = convert(amount, S.from, S.to, S.rates, currencyDigits(S.to));
    const rowY = 48 + (i - start) * 26;
    if (i === S.tableCursor) c.rect(12, rowY - 13, 516, 25, { tone: "quiet", width: 2 });
    c.text(`${formatNumber(amount, 0)} ${S.from}`, 20, rowY, { size: 16, tone: "text" });
    c.text(value === null ? "--" : `${formatNumber(value, currencyDigits(S.to))} ${S.to}`, 520, rowY, { size: 16, align: "right", tone: "peak" });
    if (i < start + 5) line(c, 20, rowY + 12, 520, rowY + 12, "trace", 2);
  }
  c.text(`Rate date ${S.rateDate || "unavailable"}   Turn: scroll all amounts  Press: back`, 14, 207, { size: 16, tone: "quiet" });
}
function drawFees(c) {
  c.text("ESTIMATED CARD COST", 14, 18, { size: 19, tone: "peak" });
  const base = result();
  if (base === null) { c.text("No saved rate for this pair", 14, 65, { size: 19, tone: "text" }); return; }
  const digits = currencyDigits(S.to), fee = base * S.feePercent / 100 + S.feeFixed;
  c.text(`Reference  ${formatNumber(base, digits)} ${S.to}`, 14, 54, { size: 19, tone: "text" });
  c.text(`Fee ~${formatNumber(fee, digits)} ${S.to}`, 14, 86, { size: 19, tone: "text" });
  c.number(formatNumber(base + fee, digits), 526, 105, { height: 48, align: "right", tone: "peak" });
  c.text(`Fee ${S.feePercent}% + ${formatNumber(S.feeFixed, digits)} fixed. Estimate only.`, 14, 180, { size: 16, tone: "quiet" });
}
function drawTip(c) {
  c.text("BILL + TIP SPLIT", 14, 18, { size: 19, tone: "peak" });
  const total = S.amount * (1 + S.tipPercent / 100), per = total / Math.max(1, S.people), converted = convert(per, S.from, S.to, S.rates, currencyDigits(S.to));
  c.text(`Bill ${formatNumber(S.amount, 2)} ${S.from}   Tip ${S.tipPercent}%`, 14, 55, { size: 16, tone: "text" });
  c.text(`${S.people} people  |  total ${formatNumber(total, 2)} ${S.from}`, 14, 84, { size: 16, tone: "text" });
  c.number(converted === null ? "--" : formatNumber(converted, S.decimals), 526, 103, { height: 49, align: "right", tone: "peak" });
  c.text(`${S.to} each  |  Crown adjusts people`, 14, 177, { size: 16, tone: "quiet" });
}
function drawHistory(c) {
  const items = S.history.map((h) => `${formatNumber(h.amount, 2)} ${h.from} > ${formatNumber(h.value, 2)} ${h.to}`);
  items.push("Clear history", "Back");
  drawList(c, "RECENT CONVERSIONS", items, S.subCursor);
}
function draw(c) {
  try { iolocal.draw((ctx) => {
    ctx.rect(0, 0, 540, 220, { tone: "trace", width: 2 });
    if (!S.home) { ctx.text("Choose home currency in Lens setup", 14, 70, { size: 19, tone: "peak" }); ctx.text("Then press to open Currency", 14, 100, { size: 16, tone: "text" }); return; }
    if (S.screen === "home") drawHome(ctx);
    else if (S.screen === "menu") drawList(ctx, "CURRENCY MENU", S.menu, S.cursor);
    else if (S.screen === "table") drawTable(ctx);
    else if (S.screen === "fees") drawFees(ctx);
    else if (S.screen === "tip") drawTip(ctx);
    else if (S.screen === "history") drawHistory(ctx);
    else if (S.screen === "currencies") drawList(ctx, S.listTitle || "SELECT CURRENCY", S.list, S.selectedPlace);
    else if (S.screen === "amounts") drawList(ctx, "QUICK AMOUNTS - choose or edit", [...S.amounts.map((a) => `${formatNumber(a, 2)} ${S.from}`), "Manual Crown amount", "Back"], S.selectedPlace);
    else if (S.screen === "travel") {
      const options = S.suggestion ? [`Use suggested ${S.suggestion} > ${S.home}`, "Keep current pair", "Find local currency again", "Back"] : [S.travel ? "Turn Travel Mode off" : "Turn Travel Mode on", `Selected pair: ${S.from} > ${S.home}`, "Find local currency (coarse fix to OSM)", "Back"];
      drawList(ctx, "TRAVEL MODE", options, S.selectedPlace);
      ctx.text(S.message.slice(0, 48), 14, 181, { size: 16, tone: "text" });
      ctx.text("Location: about 1 km to OpenStreetMap", 14, 199, { size: 16, tone: "quiet" });
    }
    else if (S.screen === "manual") {
      ctx.text("CROWN AMOUNT", 14, 18, { size: 19, tone: "peak" }); ctx.number(formatNumber(S.amount, 2), 526, 52, { height: 58, align: "right", tone: "peak" });
      ctx.text(`STEP ${formatNumber(S.inputStep, 2)}  |  ${S.from} > ${S.to}`, 14, 145, { size: 19, tone: "text" }); ctx.text("Turn: adjust  Press: digit  Double press: back", 14, 194, { size: 16, tone: "quiet" });
    }
  }); } catch { S.message = "Display error"; }
}
function enterMenu() { stopVoice(); S.screen = "menu"; S.cursor = 0; draw(); }
async function suggestLocalCurrency() {
  S.message = "Reading coarse location..."; draw();
  try {
    if (!iolocal.location?.get) throw new Error("Coarse location is unavailable");
    const fix = await iolocal.location.get();
    if (fix?.problem) throw new Error(fix.problem);
    if (!Number.isFinite(fix?.latitude) || !Number.isFinite(fix?.longitude)) throw new Error("No location fix");
    const url = `${"https://nominatim.openstreetmap.org"}/reverse?format=jsonv2&lat=${encodeURIComponent(fix.latitude)}&lon=${encodeURIComponent(fix.longitude)}&zoom=3&addressdetails=1`;
    const res = await iolocal.fetch(url, { method: "GET", headers: { Accept: "application/json", "User-Agent": "Currency/0.1.0 (hosted Lens currency converter)" } });
    if (!res.ok) throw new Error(`Country lookup unavailable (${res.status})`);
    const data = await res.json();
    const country = String(data?.address?.country_code || "").toUpperCase();
    const map = { GB: "GBP", US: "USD", CA: "CAD", AU: "AUD", NZ: "NZD", JP: "JPY", CN: "CNY", IN: "INR", CH: "CHF", MX: "MXN", BR: "BRL", ZA: "ZAR", SE: "SEK", NO: "NOK", DK: "DKK", SG: "SGD", HK: "HKD", KR: "KRW", TR: "TRY", TH: "THB", AE: "AED", EG: "EGP", PH: "PHP", ID: "IDR", MY: "MYR", PL: "PLN", CZ: "CZK", HU: "HUF", IL: "ILS", IS: "ISK", UA: "UAH", AR: "ARS", CL: "CLP", CO: "COP" };
    const suggested = map[country];
    if (!suggested) throw new Error("No supported currency suggestion for this country");
    S.suggestion = suggested; S.message = `Suggested ${suggested}. Select Use or Keep current.`;
  } catch (error) { S.message = String(error?.message || "Location unavailable").slice(0, 55); }
  S.screen = "travel"; draw();
}
function selectMenu() {
  switch (S.cursor) {
    case 0: S.screen = "home"; S.message = "Press to start voice, turn to adjust amount"; break;
    case 1: S.screen = "currencies"; S.listTitle = "SOURCE CURRENCY"; S.list = ["Back", ...new Set([S.from, S.home, ...S.favorites.flatMap((p) => p.split("/")), "Search in Lens setup"])]; S.selectedPlace = 0; break;
    case 2: S.screen = "amounts"; S.list = [...S.amounts.map((a) => `${formatNumber(a, 2)} ${S.from}`), "Manual Crown amount", "Back"]; S.selectedPlace = 0; break;
    case 3: S.screen = "table"; break;
    case 4: S.screen = "currencies"; S.listTitle = "FAVOURITE PAIRS"; S.list = ["Back", ...S.favorites, "Save current pair"]; S.selectedPlace = 0; break;
    case 5: S.screen = "fees"; break;
    case 6: S.screen = "tip"; break;
    case 7: S.screen = "history"; S.subCursor = 0; break;
    case 8: S.screen = "travel"; S.selectedPlace = 0; break;
    case 9: void refresh(true); break;
    case 10: S.screen = "manual"; break;
  }
  draw();
}
function back() { if (S.listening) { stopVoice(); S.message = "Listening cancelled"; } S.pendingSpeech = ""; S.pendingAmbiguous = ""; S.screen = "home"; S.selectedPlace = 0; draw(); }
function selectList() {
  const item = S.list[S.selectedPlace];
  if (S.screen === "currencies") {
    if (item === "Back") { back(); return; }
    if (S.pendingSpeech && /^[A-Z]{3}$/.test(item)) {
      const explicit = { USD: "US dollars", CAD: "Canadian dollars", AUD: "Australian dollars", NZD: "New Zealand dollars", SGD: "Singapore dollars", HKD: "Hong Kong dollars", MXN: "Mexican pesos", ARS: "Argentine pesos", CLP: "Chilean pesos", COP: "Colombian pesos", PHP: "Philippine pesos", UYU: "Uruguayan pesos", DOP: "Dominican pesos", GBP: "British pounds", EGP: "Egyptian pounds", LBP: "Lebanese pounds" }[item] || item;
      const pattern = S.pendingAmbiguous === "dollar" ? /\b(?:dollars?|bucks?)\b/i : S.pendingAmbiguous === "peso" ? /\bpesos?\b/i : S.pendingAmbiguous === "pound" ? /\bpounds?\b/i : null;
      const speech = pattern ? S.pendingSpeech.replace(pattern, explicit) : S.pendingSpeech.replace(/\bcurrency\b/i, item);
      S.pendingSpeech = ""; S.pendingAmbiguous = ""; handleCommand(speech); return;
    }
    if (S.listTitle === "FAVOURITE PAIRS") {
      if (item === "Save current pair") { toggleFavorite(); return; }
      const pair = item?.split("/"); if (pair?.length === 2) setPair(pair[0], pair[1]); return;
    }
    if (item === "Search in Lens setup") { S.message = "Use Lens Currency search in phone setup"; back(); return; }
    S.from = item; S.to = S.home; savePair(); S.screen = "home"; S.message = `Source ${S.from}`; draw(); return;
  }
  if (S.screen === "amounts") {
    if (item === "Back") back(); else if (item === "Manual Crown amount") { S.screen = "manual"; } else { S.amount = Number(item.split(" ")[0].replace(/,/g, "")); S.screen = "home"; S.message = "Amount selected"; addHistory(); }
    draw(); return;
  }
  if (S.screen === "travel") {
    if (S.suggestion) {
      if (S.selectedPlace === 0) { S.from = S.suggestion; S.to = S.home; S.suggestion = ""; savePair(); S.message = `Travel pair ${S.from} > ${S.to}`; if (rateFor(S.from, S.to, S.rates) === null) void refresh(false); }
      else if (S.selectedPlace === 1) { S.suggestion = ""; S.message = "Kept the current pair"; }
      else if (S.selectedPlace === 2) { void suggestLocalCurrency(); return; }
      else { back(); return; }
    } else if (S.selectedPlace === 0) { S.travel = !S.travel; safeSet("travel", S.travel); S.message = S.travel ? "Travel Mode on" : "Travel Mode off"; }
    else if (S.selectedPlace === 1) { S.to = S.home; savePair(); S.message = "Local-to-home pair selected"; }
    else if (S.selectedPlace === 2) { void suggestLocalCurrency(); return; }
    else { back(); return; }
    draw(); return;
  }
  if (S.screen === "history") {
    if (S.subCursor >= S.history.length) {
      if (S.subCursor === S.history.length) { S.history = []; safeSet("history", []); S.subCursor = 0; S.message = "History cleared"; }
      else { back(); return; }
      draw(); return;
    }
    if (S.history[S.subCursor]) { const h = S.history[S.subCursor]; submitConversion(h.amount, h.from, h.to); }
    draw(); return;
  }
}
function press() {
  if (S.listening) { stopVoice(); S.message = "Listening cancelled"; draw(); return; }
  if (S.screen === "home") { startVoice(); return; }
  if (S.screen === "menu") { selectMenu(); return; }
  if (["currencies", "amounts", "travel", "history"].includes(S.screen)) { selectList(); return; }
  if (S.screen === "manual") {
    const now = Date.now();
    if (S.lastManualPressAt && now - S.lastManualPressAt < 350) { S.lastManualPressAt = 0; S.inputStep = 1; S.screen = "home"; S.message = "Amount cancelled"; draw(); return; }
    S.lastManualPressAt = now;
    if (S.inputStep > 0.01) S.inputStep /= 10; else { S.inputStep = 1; S.screen = "home"; savePair(); addHistory(); S.message = "Amount saved"; }
    draw(); return;
  }
  back();
}
function turn(steps) {
  const d = Number(steps) || 0;
  if (S.screen === "menu") S.cursor = (S.cursor + d + S.menu.length) % S.menu.length;
  else if (["currencies", "amounts", "travel"].includes(S.screen)) S.selectedPlace = Math.max(0, Math.min(S.list.length - 1, S.selectedPlace + d));
  else if (S.screen === "history") S.subCursor = Math.max(0, Math.min(Math.max(S.history.length, 3) - 1, S.subCursor + d));
  else if (S.screen === "table") S.tableCursor = Math.max(0, Math.min(S.amounts.length - 1, S.tableCursor + d));
  else if (S.screen === "manual") S.amount = Math.max(0, Math.min(1e12, Math.round((S.amount + d * S.inputStep) * 100) / 100));
  else if (S.screen === "home") S.amount = Math.max(0, Math.min(1e12, Math.round((S.amount + d) * 100) / 100));
  else if (S.screen === "tip") S.people = Math.max(1, Math.min(20, S.people + d));
  else if (S.screen === "home") S.amount = Math.max(0, Math.min(1e12, Math.round((S.amount + d) * 100) / 100));
  draw();
}
loadState();
try { iolocal.on("press", press); iolocal.on("turn", turn); iolocal.on("listen", onListen); iolocal.on("offer", (key) => key === "homeCurrency" || key === "foreignCurrency" ? offerCurrencies() : undefined); }
catch { S.message = "Lens controls unavailable"; }
try { iolocal.on("pause", () => { stopVoice(); stopWave(); }); iolocal.on("stop", () => { stopVoice(); stopWave(); }); iolocal.on("settings", () => { loadState(); draw(); }); } catch {}
void restore();

