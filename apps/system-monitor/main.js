"use strict";

const METRICS = {
  pc: ["pcFps", "pcCpu", "pcGpu", "pcRam", "pcApp", "pcOnline"],
  server: ["serverCpu", "serverMemory", "serverDisk", "serverUptime", "serverContainers", "serverAlerts"],
  network: ["netDownload", "netLiveDown", "netLiveUp", "netWan", "netLatency", "netVpn"],
};
const LABELS = {
  pcFps: "FPS", pcCpu: "CPU", pcGpu: "GPU", pcRam: "RAM", pcApp: "ACTIVE APP", pcOnline: "PC STATUS",
  serverCpu: "CPU LOAD", serverMemory: "MEMORY", serverDisk: "DISK", serverUptime: "UPTIME", serverContainers: "DOCKER", serverAlerts: "ALERTS",
  netDownload: "LAST SPEED TEST", netLiveDown: "LIVE DOWN", netLiveUp: "LIVE UP", netWan: "WAN", netLatency: "LATENCY", netVpn: "VPN",
};
const GROUPS = { pcFps: "PC", pcCpu: "PC", pcGpu: "PC", pcRam: "PC", pcApp: "PC", pcOnline: "PC", serverCpu: "Server", serverMemory: "Server", serverDisk: "Server", serverUptime: "Server", serverContainers: "Server", serverAlerts: "Server", netDownload: "Network", netLiveDown: "Network", netLiveUp: "Network", netWan: "Network", netLatency: "Network", netVpn: "Network" };
const S = { page: 0, entities: new Map(), histories: {}, lastUpdate: 0, busy: false, error: "", route: "", extras: [] };
const PAGES = ["PC PERFORMANCE", "SERVER MONITOR", "NETWORK MONITOR"];

function value(key) { return iolocal.settings.get(key); }
function ids(value) { return Array.isArray(value) ? value : []; }
function routes() {
  const all = [["PRIMARY", value("primaryAddress")], ["SECONDARY", value("secondaryAddress")]]
    .map(([name, address]) => [name, String(address || "").trim().replace(/\/+$/, "")]).filter(([, address]) => address);
  return [...new Map(all.map(([name, address]) => [address, { name, address }])).values()];
}
async function ha(path) {
  const token = String(value("token") || "");
  if (!token) throw new Error("Add a Home Assistant token in Lens setup");
  const available = routes();
  if (!available.length) throw new Error("Enter a Home Assistant address in Lens setup");
  let last;
  for (const route of available) {
    let response;
    try {
      response = await iolocal.fetch(route.address + path, { method: "GET", headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
    } catch { last = new Error("Home Assistant route unavailable"); continue; }
    if (response.status === 401 || response.status === 403) throw new Error("Home Assistant rejected the token");
    if (!response.ok) {
      last = new Error(`Home Assistant HTTP ${response.status}`);
      if (available.length > 1 && (response.status === 404 || response.status === 408 || response.status === 425 || response.status >= 500)) continue;
      throw last;
    }
    S.route = route.name;
    return response.json();
  }
  throw new Error(last?.message || "Home Assistant is unavailable on both routes");
}
function friendly(item) { return String(item?.attributes?.friendly_name || item?.entity_id || "Unknown").replace(/[\r\n\t]/g, " ").slice(0, 60); }
function offered(item) {
  const entity = String(item?.entity_id || "").toLowerCase();
  if (!/^[a-z0-9_]+\.[a-z0-9_-]+$/.test(entity)) return null;
  const domain = entity.split(".")[0];
  return { value: entity, label: friendly(item), detail: entity, group: domain === "sensor" || domain === "binary_sensor" ? "Sensors" : domain.slice(0, 40), icon: domain === "binary_sensor" ? "motion" : "sensor" };
}
async function entityOptions() {
  const states = await ha("/api/states");
  if (!Array.isArray(states)) throw new Error("Home Assistant returned an invalid entity list");
  return states.map(offered).filter(Boolean).sort((a, b) => a.label.localeCompare(b.label)).slice(0, 300);
}
async function offer(key) {
  const options = await entityOptions();
  if (key === "extras") iolocal.settings.offer(key, options);
  else if (GROUPS[key]) iolocal.settings.offer(key, options.filter((item) => {
    const id = item.value.toLowerCase();
    if (GROUPS[key] === "PC") return /pc|computer|gaming|game|fps|gpu|cpu|memory|ram/.test(`${id} ${item.label.toLowerCase()}`);
    if (GROUPS[key] === "Server") return /server|nas|docker|container|disk|uptime|cpu|memory|alert/.test(`${id} ${item.label.toLowerCase()}`);
    return /wan|internet|speed|bandwidth|latency|ping|vpn|network|download|upload/.test(`${id} ${item.label.toLowerCase()}`);
  }).map((item) => ({ ...item, group: GROUPS[key] })));
  else throw new Error("Unknown entity list");
  return `${options.length} Home Assistant entities loaded`;
}
async function testConnection() {
  const states = await entityOptions();
  if (typeof iolocal.settings.status === "function") iolocal.settings.status("connection", { text: `${states.length} entities found`, tone: "ok" });
  return `Connected. ${states.length} entities found.`;
}
function selectedIds() {
  const selected = [...Object.values(METRICS).flatMap((keys) => keys.map((key) => value(key))), ...ids(value("extras"))];
  return [...new Set(selected.filter((id) => typeof id === "string" && /^[a-z0-9_]+\.[a-z0-9_-]+$/.test(id)))];
}
async function refresh() {
  if (S.busy) return;
  const wanted = selectedIds();
  if (!wanted.length) { S.error = "Choose sensors in Lens app setup"; draw(); return; }
  S.busy = true; S.error = ""; draw();
  try {
    const states = await Promise.all(wanted.map(async (id) => {
      try { return await ha(`/api/states/${encodeURIComponent(id)}`); }
      catch (error) { return { entity_id: id, state: "unavailable", attributes: { friendly_name: id }, _error: error.message }; }
    }));
    S.entities = new Map(states.map((item) => [item.entity_id, item]));
    const now = Date.now();
    for (const item of states) {
      const number = numeric(item);
      if (!Number.isFinite(number)) continue;
      const history = S.histories[item.entity_id] || [];
      if (!history.length || now - history[history.length - 1].t >= 4000) history.push({ t: now, v: number });
      S.histories[item.entity_id] = history.slice(-24);
    }
    S.lastUpdate = now;
    if (iolocal.storage) await iolocal.storage.set("history", S.histories);
  } catch (error) { S.error = String(error?.message || "Home Assistant request failed").slice(0, 60); }
  finally { S.busy = false; draw(); }
}
function numeric(item) {
  const raw = item?.state;
  if (raw === undefined || raw === null || ["unknown", "unavailable", "none"].includes(String(raw).toLowerCase())) return NaN;
  const n = Number(raw); return Number.isFinite(n) ? n : NaN;
}
function display(item, key) {
  if (!item) return "NOT SET";
  const state = String(item.state ?? "unavailable");
  if (["unknown", "unavailable", "none"].includes(state.toLowerCase())) return "UNAVAILABLE";
  const unit = String(item.attributes?.unit_of_measurement || "");
  const isBinary = item.entity_id?.startsWith("binary_sensor.") || item.entity_id?.startsWith("device_tracker.");
  if (isBinary || ["on", "off", "home", "not_home", "connected", "disconnected"].includes(state.toLowerCase())) return state.toUpperCase();
  const n = Number(state);
  if (Number.isFinite(n)) return `${Math.round(n * 10) / 10}${unit}`.slice(0, 18);
  return state.slice(0, 18).toUpperCase();
}
function mapped(key) { return S.entities.get(value(key)); }
function rowsForPage() {
  const keys = METRICS[["pc", "server", "network"][S.page]];
  const rows = keys.map((key) => ({ label: LABELS[key], item: mapped(key), key }));
  const extras = ids(value("extras")).map((id) => S.entities.get(id)).filter(Boolean);
  const relevant = extras.filter((item) => {
    const text = `${item.entity_id} ${friendly(item)}`.toLowerCase();
    return S.page === 0 ? /frame|temp|clock|vram|power|game|pc|gpu|cpu/.test(text)
      : S.page === 1 ? /server|temp|service|container|docker|uptime|disk|alert|host|throughput/.test(text)
        : /pihole|pi-hole|packet|loss|latency|speed|network|wan|vpn|device|throughput|uptime/.test(text);
  }).slice(0, 2);
  for (const item of relevant) rows.push({ label: friendly(item).toUpperCase().slice(0, 16), item, key: item.entity_id });
  return rows;
}
function drawGraph(c, item, x, y, w, h) {
  const history = S.histories[item?.entity_id] || [];
  if (history.length < 2) return;
  c.rect(x, y, w, h, { width: 2, tone: "quiet" });
  const values = history.map((p) => p.v), min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  for (let i = 1; i < history.length; i++) {
    const x0 = x + 2 + ((i - 1) / (history.length - 1)) * (w - 4), x1 = x + 2 + (i / (history.length - 1)) * (w - 4);
    const y0 = y + h - 3 - ((history[i - 1].v - min) / span) * (h - 6), y1 = y + h - 3 - ((history[i].v - min) / span) * (h - 6);
    c.line(x0, y0, x1, y1, { width: 2, tone: "peak" });
  }
}
function draw() {
  iolocal.draw((c) => {
    c.rect(0, 0, 540, 220, { width: 2, tone: "quiet" });
    c.text("SYSTEM MONITOR", 14, 16, { size: 16, tone: "text" });
    c.text(PAGES[S.page], 14, 43, { size: 19, tone: "peak" });
    c.text(S.error ? "!" : S.busy ? "SYNC" : S.route || "HA", 526, 16, { size: 16, align: "right", tone: S.error ? "text" : "peak" });
    c.line(14, 58, 526, 58, { width: 2, tone: "quiet" });
    const rows = rowsForPage();
    rows.slice(0, 8).forEach((row, i) => {
      const col = i < 4 ? 0 : 1, r = i < 4 ? i : i - 4, x = col ? 278 : 14, y = 68 + r * 28;
      c.text(row.label, x, y, { size: 16, tone: "quiet" });
      c.text(display(row.item, row.key), x + 248, y, { size: 16, align: "right", tone: row.item ? "text" : "quiet" });
      if (String(row.item?.attributes?.unit_of_measurement || "") === "%") {
        const v = Math.max(0, Math.min(100, numeric(row.item)));
        c.rect(x, y + 16, 220, 3, { width: 2, tone: "quiet" });
        c.rect(x + 2, y + 17, Math.max(2, 216 * v / 100), 1, { width: 2, tone: "peak" });
      }
    });
    const graphRow = rows.find((row) => row.item && Number.isFinite(numeric(row.item)));
    if (graphRow) drawGraph(c, graphRow.item, 427, 178, 97, 17);
    c.text("< TURN: CATEGORY    PRESS: REFRESH", 14, 202, { size: 16, tone: "quiet" });
    if (S.error) c.text(S.error.slice(0, 40), 14, 178, { size: 16, tone: "text" });
    if (S.lastUpdate) c.text(`${Math.max(0, Math.round((Date.now() - S.lastUpdate) / 1000))}S`, 526, 202, { size: 16, align: "right", tone: "quiet" });
  });
}

iolocal.on("offer", async (key) => offer(key));
iolocal.on("action", async (key) => {
  if (key !== "testConnection") throw new Error("Unknown setup action");
  return await testConnection();
});
iolocal.on("turn", (steps) => { S.page = (S.page + steps % 3 + 3) % 3; draw(); });
iolocal.on("press", () => { void refresh(); });
iolocal.on("settings", () => { S.entities.clear(); S.error = "Settings changed"; void refresh(); });
iolocal.on("resume", () => { void refresh(); });
iolocal.on("pause", () => clearInterval(S.timer));
iolocal.on("stop", () => clearInterval(S.timer));

async function start() {
  try { const saved = iolocal.storage ? await iolocal.storage.get("history") : null; if (saved && typeof saved === "object") S.histories = saved; }
  catch { S.histories = {}; }
  draw();
  const seconds = Math.max(5, Math.min(120, Number(value("refresh") || 15)));
  S.timer = setInterval(() => { void refresh(); }, seconds * 1000);
  void refresh();
}
void start();
