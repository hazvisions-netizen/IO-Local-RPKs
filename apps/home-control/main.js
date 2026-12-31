"use strict";

// Credentials are supplied at runtime through Lens secret settings.
const S = { page: "home", index: 0, switches: [], climates: [], alarms: [], readOnly: [], folderMap: {}, message: "Connecting to Home Assistant", busy: false,
  showPower: true, confirmActions: false, lastEvent: "Starting", lastAt: 0, logs: [], confirm: null, confirmTimer: undefined,
  activeRoute: "", connectionStatus: "connecting", updatedAt: 0, dashboard: "clean-folder-view", homeName: "Home", code: "", codeChoice: 0, codeAction: null, voiceMatches: [], mainClimate: null };
let heatingTimer;
let refreshTimer;
let listening = false;
let wheelShift = 0;
let wheelDirection = 0;
let wheelTimers = [];

function stopFolderWheelAnimation() {
  for (const timer of wheelTimers) clearTimeout(timer);
  wheelTimers = [];
  wheelShift = 0;
  wheelDirection = 0;
}

function animateFolderWheel(direction) {
  stopFolderWheelAnimation();
  wheelDirection = direction;
  draw();
  [0.25, 0.5, 0.75, 1].forEach((progress, frame) => {
    const timer = setTimeout(() => {
      if (wheelDirection !== direction) return;
      wheelShift = -direction * progress;
      draw();
      if (frame === 3) {
        wheelShift = 0;
        wheelDirection = 0;
        wheelTimers = [];
        draw();
      }
    }, (frame + 1) * 40);
    wheelTimers.push(timer);
  });
}

const nameOf = (item) => String(item?.attributes?.friendly_name || item?.entity_id || "Unknown").slice(0, 48);
const shortId = (id) => String(id || "").slice(0, 64);
const stateOf = (item) => String(item?.state || "unknown");
const stateTone = (item) => {
  const state = stateOf(item).toLowerCase();
  if (["on", "playing", "open", "unlocked", "heat", "cool", "dry", "fan_only", "auto"].includes(state)) return "peak";
  if (["unavailable", "unknown", "not found", "none"].includes(state)) return "text";
  return "quiet";
};
const stateLabel = (item) => {
  const state = stateOf(item).toLowerCase();
  if (state === "unavailable") return "UNAVAILABLE";
  if (state === "unknown") return "UNKNOWN";
  if (state === "not found") return "NOT FOUND";
  return state.toUpperCase();
};
const attr = (item, key) => item?.attributes && Object.hasOwn(item.attributes, key) ? item.attributes[key] : null;
const modesOf = (item) => Array.isArray(attr(item, "hvac_modes")) ? attr(item, "hvac_modes") : [];
const targetOf = (item) => stateOf(item) === "heat_cool" ? attr(item, "target_temp_low") : attr(item, "temperature");
const tempLabel = (value) => typeof value === "number" && Number.isFinite(value) ? `${Math.round(value * 10) / 10}°` : "—";

const validEntityId = (id) => /^[a-z0-9_]+\.[a-z0-9_-]+$/.test(id);
const toggleDomains = new Set(["switch", "light", "fan", "input_boolean", "media_player"]);
const actionDomains = new Set(["scene", "script"]);
const entityGroups = {
  light: ["Lights", "light"], switch: ["Switches", "plug"], input_boolean: ["Switches", "switch"],
  fan: ["Fans", "fan"], climate: ["Climate", "thermometer"], alarm_control_panel: ["Alarms", "shield"],
  media_player: ["Players", "speaker"], scene: ["Scenes", "scene"], script: ["Scenes", "script"],
  cover: ["Covers", "blinds"], lock: ["Locks", "lock"], person: ["People", "person"],
  weather: ["Sensors", "cloud"], sensor: ["Sensors", "sensor"], binary_sensor: ["Sensors", "motion"],
};
const entityOfferLimit = 300;

function settingIds(value) {
  const values = Array.isArray(value) ? value : String(value || "").split(",");
  return values.map((id) => typeof id === "string" ? id.trim().toLowerCase() : "").filter(Boolean);
}

function folderAssignments(value) {
  const folders = {};
  if (Array.isArray(value)) {
    for (const entry of value) {
      const name = String(entry?.name || "").trim().slice(0, 40);
      if (!name || !Array.isArray(entry?.items)) continue;
      for (const rawId of entry.items) {
        const id = typeof rawId === "string" ? rawId.trim().toLowerCase() : "";
        if (validEntityId(id) && (toggleDomains.has(id.split(".")[0]) || actionDomains.has(id.split(".")[0]))) folders[id] = name.slice(0, 28);
      }
    }
    return folders;
  }
  // Read old text values so an existing 0.2.0 setup can be migrated by Lens.
  for (const pair of String(value || "").split(",").map((item) => item.trim()).filter(Boolean)) {
    const split = pair.indexOf("=");
    if (split < 1) continue;
    const id = pair.slice(0, split).trim().toLowerCase(), name = pair.slice(split + 1).trim().slice(0, 28);
    if (validEntityId(id) && (toggleDomains.has(id.split(".")[0]) || actionDomains.has(id.split(".")[0])) && name) folders[id] = name;
  }
  return folders;
}

function configuration() {
  const missing = iolocal.settings.missing || [];
  if (missing.length) return { error: `Complete Lens setup: ${missing.join(", ")}` };
  if (!iolocal.fetch) return { error: "Allow a Home Assistant address for this app in Lens" };
  const ids = settingIds(iolocal.settings.get("entities"));
  const folders = folderAssignments(iolocal.settings.get("switchFolders"));
  ids.push(...Object.keys(folders));
  const heating = String(iolocal.settings.get("heatingEntity") || "").trim().toLowerCase();
  const aircons = settingIds(iolocal.settings.get("airconEntities"));
  const alarm = String(iolocal.settings.get("alarmEntity") || "").trim().toLowerCase();
  if (heating) ids.push(heating);
  if (aircons.length > 2 || aircons.some((id) => !id.startsWith("climate."))) return { error: "Choose up to two climate entities for air conditioning" };
  ids.push(...aircons);
  if (alarm) ids.push(alarm);
  const unique = [...new Set(ids)];
  if (unique.some((id) => !validEntityId(id))) return { error: "Check the comma-separated Home Assistant entity IDs in Lens setup" };
  if (heating && !heating.startsWith("climate.")) return { error: "Heating device must be a climate entity" };
  if (alarm && !alarm.startsWith("alarm_control_panel.")) return { error: "Alarm device must be an alarm_control_panel entity" };
  if (unique.length > 32) return { error: "Choose up to 32 Home Assistant entities" };
  return { ids: unique, folders, heating, aircons, climateIds: [...new Set([heating, ...aircons].filter(Boolean))], alarm };
}

function entityOffer(item) {
  const id = String(item?.entity_id || "").toLowerCase(), domain = id.split(".")[0], group = entityGroups[domain];
  if (!validEntityId(id) || !group) return null;
  const label = String(item?.attributes?.friendly_name || id).replace(/[\r\n\t]/g, " ").trim().slice(0, 60) || id;
  return { value: id, label, detail: id, group: group[0], icon: group[1] };
}

function setupReady() {
  const missing = (iolocal.settings.missing || []).filter((label) => /Home Assistant at home|Home Assistant token/i.test(String(label)));
  if (missing.length) throw new Error(`Add ${missing.join(" and ")} in Lens setup first`);
  if (!routes().length) throw new Error("Enter a Home Assistant address in Lens setup");
  if (typeof iolocal.fetch !== "function") throw new Error("Save setup, then enable a Home Assistant address for this app in Lens");
  if (!String(iolocal.settings.get("token") || "")) throw new Error("Add a Home Assistant token in Lens setup");
}

async function offerEntities() {
  try {
    setupReady();
    if (typeof iolocal.settings.status === "function") iolocal.settings.status("devices", { text: "Loading Home Assistant devices", tone: "off" });
    const states = await ha("/api/states");
    if (!Array.isArray(states)) throw new Error("Home Assistant returned an unexpected entity list");
    const seen = new Set(), offered = [];
    for (const item of states) {
      const option = entityOffer(item);
      if (!option || seen.has(option.value)) continue;
      seen.add(option.value);
      offered.push(option);
    }
    const order = Object.keys(entityGroups);
    offered.sort((a, b) => order.indexOf(a.value.split(".")[0]) - order.indexOf(b.value.split(".")[0]) || a.label.localeCompare(b.label));
    const limited = offered.slice(0, entityOfferLimit);
    if (typeof iolocal.settings.offer !== "function") throw new Error("This Lens build does not support app-filled device lists");
    iolocal.settings.offer("entities", limited);
    const message = !offered.length ? "No supported entities found" : offered.length > limited.length ? `${limited.length} of ${offered.length} devices shown` : `${limited.length} devices found`;
    if (typeof iolocal.settings.status === "function") iolocal.settings.status("devices", { text: message.slice(0, 40), tone: limited.length ? "ok" : "warn" });
    return message;
  } catch (error) {
    const setupMessage = String(error?.message || "");
    const message = error?.haAuth ? "Home Assistant rejected the token" : error?.haStatus ? `Home Assistant returned HTTP ${error.haStatus}` : /^(Add |Enter |Save setup)/.test(setupMessage) ? setupMessage : "Check address, token and network access";
    if (typeof iolocal.settings.status === "function") iolocal.settings.status("devices", { text: message.slice(0, 40), tone: "warn" });
    throw new Error(message);
  }
}

async function offerAirconEntities() {
  try {
    setupReady();
    const states = await ha("/api/states");
    if (!Array.isArray(states)) throw new Error("Home Assistant returned an unexpected entity list");
    const mainHeating = String(iolocal.settings.get("heatingEntity") || "").trim().toLowerCase();
    const offered = states.map(entityOffer).filter((item) => item?.value.startsWith("climate.") && item.value !== mainHeating).slice(0, entityOfferLimit);
    if (typeof iolocal.settings.offer !== "function") throw new Error("This Lens build does not support app-filled device lists");
    iolocal.settings.offer("airconEntities", offered);
    const message = offered.length ? `${offered.length} climate devices found` : "No climate devices found";
    if (typeof iolocal.settings.status === "function") iolocal.settings.status("devices", { text: message.slice(0, 40), tone: offered.length ? "ok" : "warn" });
    return message;
  } catch (error) {
    const detail = String(error?.message || "");
    const message = error?.haAuth ? "Home Assistant rejected the token" : error?.haStatus ? `Home Assistant returned HTTP ${error.haStatus}` : /^(Add |Enter |Save setup)/.test(detail) ? detail : "Check address, token and network access";
    if (typeof iolocal.settings.status === "function") iolocal.settings.status("devices", { text: message.slice(0, 40), tone: "warn" });
    throw new Error(message);
  }
}

async function testConnection() {
  setupReady();
  if (typeof iolocal.settings.status === "function") iolocal.settings.status("server", { text: "Checking addresses", tone: "off" });
  const results = [];
  let connected = 0;
  for (const route of routes()) {
    try {
      const response = await iolocal.fetch(`${route.address}/api/`, { method: "GET", headers: { Authorization: `Bearer ${String(iolocal.settings.get("token") || "")}`, Accept: "application/json" } });
      if (response.status === 401 || response.status === 403) { const error = new Error("token rejected"); error.haAuth = true; throw error; }
      if (!response.ok) { const error = new Error(`HTTP ${response.status}`); error.haStatus = response.status; throw error; }
      connected++;
      results.push(`${route.key === "home" ? "Home" : "Away"}: connected`);
    } catch (error) {
      results.push(`${route.key === "home" ? "Home" : "Away"}: ${error?.haAuth ? "token rejected" : error?.haStatus ? `HTTP ${error.haStatus}` : "unavailable"}`);
    }
  }
  const summary = results.join(" · ").slice(0, 240);
  if (typeof iolocal.settings.status === "function") iolocal.settings.status("server", { text: (connected ? `${connected} address${connected === 1 ? "" : "es"} connected` : "Connection failed").slice(0, 40), tone: connected ? "ok" : "warn" });
  if (!connected) throw new Error(summary || "No Home Assistant address answered");
  return summary;
}

function routes() {
  const values = [
    ["home", iolocal.settings.get("homeAddress")],
    ["away", iolocal.settings.get("awayAddress")],
  ].map(([key, address]) => [key, String(address || "").trim().replace(/\/+$/, "")]).filter(([, address]) => address);
  return [...new Map(values.map(([key, address]) => [address, { key, address }])).values()];
}

async function ha(path, method = "GET", data) {
  const token = String(iolocal.settings.get("token") || "");
  if (!token) throw new Error("Enter a Home Assistant token in Lens setup");
  const isRead = method === "GET", available = routes();
  if (!available.length) throw new Error("Enter a Home Assistant address in Lens setup");
  const candidates = isRead ? available : [available.find((route) => route.key === S.activeRoute) || available[0]];
  let lastError;
  for (const route of candidates) {
    let response;
    try {
      response = await iolocal.fetch(route.address + path, {
        method,
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...(data ? { "Content-Type": "application/json" } : {}) },
        ...(data ? { body: JSON.stringify(data) } : {}),
      });
    } catch {
      if (!isRead) throw new Error("Command result may be unknown; refresh state before trying again");
      lastError = new Error("Home Assistant route did not answer");
      continue;
    }
    if (response.status === 401 || response.status === 403) {
      const error = new Error("Home Assistant rejected the token; check the Lens setup form");
      error.haAuth = true;
      throw error;
    }
    if (!response.ok) {
      const error = new Error(response.status === 404 ? "Home Assistant entity was not found" : `Home Assistant HTTP ${response.status}`);
      error.haStatus = response.status;
      if (isRead && candidates.length > 1 && (response.status === 404 || response.status === 408 || response.status === 425 || response.status >= 500)) {
        lastError = error;
        continue;
      }
      if (!isRead) throw new Error("Command result may be unknown; refresh state before trying again");
      throw error;
    }
    if (isRead) S.activeRoute = route.key;
    try { return await response.json(); } catch {
      if (!isRead) throw new Error("Command result may be unknown; refresh state before trying again");
      lastError = new Error("Home Assistant returned an unreadable response");
    }
  }
  if (lastError?.haStatus === 404) throw lastError;
  throw new Error("Home Assistant is unavailable on the home and away routes; check Lens address access");
}

function record(text) {
  S.message = String(text).slice(0, 64);
  S.logs.unshift(`${new Date().toLocaleTimeString()} · ${S.message}`);
  S.logs.length = Math.min(S.logs.length, 8);
  draw();
}

async function refresh(quiet = false) {
  if (S.busy) { S.refreshAgain = true; return; }
  const config = configuration();
  const savedDashboard = String(iolocal.settings.get("dashboard") || "clean-folder-view");
  S.dashboard = savedDashboard === "room-first" ? "clean-folder-view" : savedDashboard;
  S.homeName = String(iolocal.settings.get("homeName") || "Home").trim().slice(0, 24) || "Home";
  if (config.error) {
    S.switches = []; S.climates = []; S.mainClimate = null; S.alarms = []; S.readOnly = [];
    S.connectionStatus = "setup"; S.message = config.error; draw(); return;
  }
  S.busy = true;
  S.folderMap = config.folders;
  S.message = "Refreshing states…";
  draw();
  try {
    const values = [];
    let failed = 0, authProblem = false;
    for (const id of config.ids) {
      try {
        const item = await ha(`/api/states/${encodeURIComponent(id)}`);
        if (item && item.entity_id === id) values.push(item); else failed++;
      } catch (error) {
        if (error?.haAuth) { authProblem = true; break; }
        failed++;
        values.push({ entity_id: id, state: error?.haStatus === 404 ? "not found" : "unavailable", attributes: { friendly_name: id } });
      }
    }
    if (authProblem) throw new Error("Home Assistant rejected the token; check the Lens setup form");
    S.switches = values.filter((x) => toggleDomains.has(String(x?.entity_id || "").split(".")[0]) || actionDomains.has(String(x?.entity_id || "").split(".")[0])).sort((a, b) => {
      const folder = (item) => S.folderMap[item.entity_id] || (item.entity_id.startsWith("switch.") ? "Switches" : "Controls");
      return folder(a).localeCompare(folder(b)) || nameOf(a).localeCompare(nameOf(b));
    });
    S.climates = values.filter((x) => config.climateIds.includes(x?.entity_id));
    S.mainClimate = S.climates.find((x) => x.entity_id === config.heating) || null;
    S.alarms = values.filter((x) => x?.entity_id === config.alarm);
    S.readOnly = values.filter((x) => !S.switches.includes(x) && !S.climates.includes(x) && !S.alarms.includes(x));
    if (S.selectedFolder) {
      const name = S.selectedFolder.name;
      const currentFolder = deviceFolders().find((folder) => folder.name === name);
      if (currentFolder) S.selectedFolder = currentFolder;
      else if (S.page === "folder") { S.selectedFolder = null; S.page = "home"; S.index = 0; }
    }
    S.updatedAt = Date.now();
    S.connectionStatus = failed ? "partial" : "online";
    if (S.selectedClimate) S.selectedClimate = S.climates.find((x) => x.entity_id === S.selectedClimate.entity_id) || S.selectedClimate;
    if (S.selectedAlarm) S.selectedAlarm = S.alarms.find((x) => x.entity_id === S.selectedAlarm.entity_id) || S.selectedAlarm;
    S.message = failed ? `Updated with ${failed} unavailable item${failed === 1 ? "" : "s"}` : `Updated via ${S.activeRoute || "home"}`;
  } catch (error) {
    S.connectionStatus = "offline";
    S.message = String(error?.message || "Home Assistant unavailable").slice(0, 72);
  } finally {
    S.busy = false;
    draw();
    if (S.refreshAgain) { S.refreshAgain = false; void refresh(true); }
  }
}

function climateActions(item) {
  const a = item?.attributes || {}, mode = stateOf(item), modes = modesOf(item);
  const items = [];
  for (const hvacMode of modes) {
    const normalized = String(hvacMode).toLowerCase();
    if (normalized !== "off" && /^[a-z_]{2,16}$/.test(normalized)) items.push({ kind: "climate", action: `mode:${normalized}`, label: `Set ${normalized.replaceAll("_", " ")}` });
  }
  if (a.preset_mode === "eco" && Array.isArray(a.preset_modes) && a.preset_modes.includes("none")) items.push({ kind: "climate", action: "resume", label: "Resume heating" });
  if (mode !== "off") items.push({ kind: "climate", action: "up", label: "Increase target by 1°" }, { kind: "climate", action: "down", label: "Decrease target by 1°" }, { kind: "climate", action: "power", label: "Turn climate off" });
  items.push({ kind: "refresh", label: "Refresh reading" }, { kind: "back", label: "Back to dashboard" });
  return items;
}

function alarmActions(item) {
  const features = Number(attr(item, "supported_features")) || 0;
  const items = [{ kind: "alarm", action: "alarm_disarm", label: "Disarm" }];
  const modes = [[1, "alarm_arm_home", "Arm home"], [2, "alarm_arm_away", "Arm away"], [4, "alarm_arm_night", "Arm night"], [8, "alarm_arm_vacation", "Arm vacation"]];
  for (const [bit, action, label] of modes) if (features & bit) items.push({ kind: "alarm", action, label });
  if (features & 64) items.push({ kind: "alarm", action: "alarm_trigger", label: "Trigger alarm" });
  items.push({ kind: "back", label: "Back to alarms" });
  return items;
}

function deviceFolders() {
  const groups = new Map();
  for (const item of [...S.switches, ...S.readOnly]) {
    const domain = String(item.entity_id || "").split(".")[0];
    const name = S.folderMap[item.entity_id] || (item.entity_id.startsWith("switch.") ? "Switches" : toggleDomains.has(domain) || actionDomains.has(domain) ? "Controls" : "Status");
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(item);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, devices]) => ({
    name,
    devices: devices.slice().sort((a, b) => nameOf(a).localeCompare(nameOf(b))),
    active: devices.filter((item) => stateOf(item) === "on" || stateOf(item) === "playing").length,
  }));
}

function folderItems(folder) {
  const devices = folder?.devices || [];
  return [...devices.map((item) => ({
    kind: toggleDomains.has(String(item.entity_id).split(".")[0]) || actionDomains.has(String(item.entity_id).split(".")[0]) ? "switch" : "entity",
    item, label: nameOf(item), status: stateOf(item).toUpperCase(), folder: folder.name,
  })), { kind: "back", label: "Back to dashboard" }];
}

async function turnEverythingOff() {
  const controllable = S.switches.filter((item) => toggleDomains.has(String(item.entity_id || "").split(".")[0]));
  let turnedOff = 0;
  for (const item of controllable) {
    const id = shortId(item.entity_id), domain = id.split(".")[0];
    const latest = await ha(`/api/states/${encodeURIComponent(id)}`);
    if (stateOf(latest) !== "on") continue;
    await ha(`/api/services/${domain}/turn_off`, "POST", { entity_id: id });
    turnedOff++;
  }
  return `All off sent · ${turnedOff} device${turnedOff === 1 ? "" : "s"}`;
}

function dashboardItems() {
  const alarm = S.alarms[0];
  const pins = [
    S.climates.length ? { kind: "climates-open", label: "Heating + AC", status: `${S.climates.length} unit${S.climates.length === 1 ? "" : "s"}`, folder: "HEATING" } : { kind: "setup", label: "Choose heating", status: "SETUP", folder: "HEATING" },
    alarm ? { kind: "alarm-open", item: alarm, label: nameOf(alarm), status: stateOf(alarm).toUpperCase(), folder: "ALARM" } : { kind: "setup", label: "Choose in Lens", status: "SETUP", folder: "ALARM" },
  ];
  const folders = deviceFolders().map((folder) => ({
    kind: "folder-open", group: folder,
    label: folder.name,
    status: `${folder.devices.length} device${folder.devices.length === 1 ? "" : "s"} · ${folder.active} on`,
    folder: "FOLDER",
  }));
  const mode = S.dashboard;
  const voice = { kind: "voice-search", label: "Voice search", status: "press to speak", folder: "APP" };
  const help = { kind: "refresh", label: "Refresh", status: "↻", folder: "APP" };
  const settings = { kind: "page", page: "settings", label: "More settings", status: "›", folder: "APP" };
  if (["quick", "at-a-glance", "clean-list"].includes(mode)) return [...pins, ...folders, { kind: "all-off", label: "All off", status: "!", folder: "QUICK" }, voice, help, settings];
  const selectedPins = [S.climates.length && pins[0], alarm && pins[1]].filter(Boolean);
  return [...folders, ...selectedPins, voice, help, settings];
}

function items() {
  if (S.page === "home") return dashboardItems();
  if (S.page === "folder") return folderItems(S.selectedFolder);
  if (S.page === "climates") return [...S.climates.map((item) => ({ kind: "climate-open", item, label: nameOf(item), status: `${stateOf(item).toUpperCase()} / ${tempLabel(attr(item, "current_temperature"))}` })), { kind: "back", label: "Back to Home" }];
  if (S.page === "climate-detail") return climateActions(S.selectedClimate);
  if (S.page === "alarms") return [...S.alarms.map((item) => ({ kind: "alarm-open", item, label: nameOf(item), status: stateOf(item).toUpperCase() })),
    { kind: "refresh", label: "Refresh alarms" }, { kind: "back", label: "Back to Home" }];
  if (S.page === "alarm-detail") return alarmActions(S.selectedAlarm);
  if (S.page === "confirm") return [
    { kind: "confirm", label: `Confirm ${S.confirm?.label || "action"}` },
    { kind: "cancel", label: "Cancel" },
  ];
  if (S.page === "settings") return [
    { kind: "show-power", label: `Show power state: ${S.showPower ? "on" : "off"}` },
    { kind: "confirm-actions", label: `Confirm every action: ${S.confirmActions ? "on" : "off"}` },
    { kind: "diagnostics", label: "Input diagnostics" },
    { kind: "activity", label: "Recent activity" },
    { kind: "refresh", label: "Connect / refresh" },
    { kind: "back", label: "Back to Home" },
  ];
  if (S.page === "diagnostics") return [
    { kind: "info", label: `Last input: ${S.lastEvent}` },
    { kind: "info", label: `Switches: ${S.switches.length}` },
    { kind: "info", label: `Climate: ${S.climates.length}` },
    { kind: "info", label: `Alarms: ${S.alarms.length}` },
    { kind: "back", label: "Back to Settings" },
  ];
  if (S.page === "activity") return [...S.logs.map((label) => ({ kind: "info", label })), { kind: "back", label: "Back to Settings" }];
  if (S.page === "voice-results") return [...S.voiceMatches, { kind: "back", label: "Back to Home" }];
  return [];
}

function title() {
  if (S.page === "home") return S.activeRoute ? "HOME · CONNECTED" : "HOME CONTROL";
  if (S.page === "folder") return String(S.selectedFolder?.name || "FOLDER").toUpperCase();
  return ({ home: "HOME CONTROL", switches: "SWITCHES", climates: "HEATING + AIR CON", "climate-detail": nameOf(S.selectedClimate).toUpperCase(),
    alarms: "ALARMS", "alarm-detail": "ALARM CONTROL", confirm: "CONFIRM ACTION", settings: "SETTINGS",
    diagnostics: "INPUT DIAGNOSTICS", activity: "RECENT ACTIVITY", "alarm-code": "ALARM CODE" })[S.page] || "HOME CONTROL";
}

function startVoiceSearch() {
  if (typeof iolocal.listen?.start !== "function") { S.message = "Speech search unavailable in this Lens session"; draw(); return; }
  if (listening) return;
  listening = true;
  S.message = "Listening: say a folder or control";
  draw();
  try {
    const result = iolocal.listen.start();
    if (result && typeof result.catch === "function") result.catch(() => {
      listening = false; S.message = "Speech unavailable or permission denied"; draw();
    });
  } catch {
    listening = false; S.message = "Speech unavailable or permission denied"; draw();
  }
}

function findVoiceMatches(text) {
  const query = String(text || "").toLowerCase().replace(/^(please\s+)?(open|find|show)\s+/, "").replace(/[^a-z0-9]+/g, " ").trim();
  if (!query) return [];
  const results = [];
  for (const group of deviceFolders()) {
    if (group.name.toLowerCase().includes(query) || query.includes(group.name.toLowerCase())) {
      results.push({ kind: "voice-result", label: group.name, status: "Open folder", target: { kind: "folder", group } });
    }
    for (const item of group.devices) {
      const label = nameOf(item);
      if (label.toLowerCase().includes(query) || query.includes(label.toLowerCase())) {
        results.push({ kind: "voice-result", label, status: `Open ${group.name}`, target: { kind: "folder-item", group, label } });
      }
    }
  }
  for (const item of S.climates) if (nameOf(item).toLowerCase().includes(query) || query.includes(nameOf(item).toLowerCase()) || /heating|heat/.test(query)) {
    results.push({ kind: "voice-result", label: nameOf(item), status: "Open Heating", target: { kind: "climate", item } });
  }
  for (const item of S.alarms) if (nameOf(item).toLowerCase().includes(query) || query.includes(nameOf(item).toLowerCase()) || /alarm/.test(query)) {
    results.push({ kind: "voice-result", label: nameOf(item), status: "Open Alarm", target: { kind: "alarm", item } });
  }
  return results.filter((item, index, all) => all.findIndex((candidate) => candidate.label === item.label && candidate.status === item.status) === index).slice(0, 12);
}

iolocal.on("listen", (event) => {
  if (!listening) return;
  if (event?.problem) {
    listening = false;
    try { iolocal.listen?.stop?.(); } catch {}
    S.message = "Speech unavailable or permission denied"; draw(); return;
  }
  if (!event?.final) return;
  listening = false;
  try { iolocal.listen?.stop?.(); } catch {}
  S.voiceMatches = findVoiceMatches(event?.text);
  S.page = "voice-results"; S.index = 0;
  S.message = S.voiceMatches.length ? "Choose a match to open" : "No matching folder or control";
  draw();
});

function homeTemperature() {
  const temperature = attr(S.mainClimate, "current_temperature");
  return typeof temperature === "number" && Number.isFinite(temperature) ? `${Math.round(temperature * 10) / 10}°` : "TEMP --";
}

function drawNamedHeader(c, modeLabel) {
  c.text(`HOME CONTROL · ${S.homeName}`.slice(0, 31), 20, 19, { size: 14, tone: "quiet" });
  c.text(homeTemperature(), 518, 19, { size: 15, align: "right", tone: "peak" });
  if (modeLabel) {
    c.text(String(modeLabel).slice(0, 30), 20, 38, { size: 12, tone: "text" });
    c.line(20, 46, 520, 46, { tone: "trace" });
  } else c.line(20, 30, 520, 30, { tone: "trace" });
}

function drawCleanFolderView(c, list) {
  drawNamedHeader(c, "");
  const start = Math.max(0, Math.min(S.index - 1, list.length - 4));
  for (let row = 0; row < 4; row++) {
    const at = start + row, item = list[at];
    if (!item) continue;
    const y = 58 + row * 31, selected = at === S.index;
    if (selected) c.brackets(18, y - 14, 202, 28, { width: 2, tone: "peak" });
    c.text(String(item.label || "").slice(0, 18), 31, y, { size: 17, tone: "text" });
    if (selected) c.text("→", 185, y, { size: 21, tone: "peak" });
  }
  c.line(231, 39, 231, 181, { tone: "trace" });
  const selected = list[S.index];
  const kind = selected?.kind;
  const rightX = 250;
  c.text(kind === "folder-open" ? selected.label.toUpperCase() : String(selected?.folder || "HOME OPTIONS"), rightX, 52, { size: 15, tone: "peak" });
  if (kind === "folder-open") {
    c.text(`${selected.group.devices.length} device${selected.group.devices.length === 1 ? "" : "s"} · ${selected.group.active} on`, rightX, 70, { size: 13, tone: "text" });
    selected.group.devices.slice(0, 3).forEach((device, row) => {
      const y = 94 + row * 22;
      c.text(nameOf(device).slice(0, 22), rightX, y, { size: 14, tone: "text" });
      c.text(stateLabel(device).slice(0, 10), 515, y, { size: 12, align: "right", tone: stateTone(device) });
    });
    if (selected.group.devices.length > 3) c.text(`+${selected.group.devices.length - 3} more`, rightX, 164, { size: 12, tone: "text" });
    c.text("PRESS: OPEN FOLDER", rightX, 177, { size: 11, tone: "quiet" });
  } else if (kind === "climates-open") {
    c.text("Main heating and air con", rightX, 70, { size: 13, tone: "text" });
    S.climates.slice(0, 3).forEach((climate, row) => {
      const y = 94 + row * 22;
      c.text(nameOf(climate).slice(0, 22), rightX, y, { size: 14, tone: "text" });
      c.text(tempLabel(attr(climate, "current_temperature")), 515, y, { size: 13, align: "right", tone: "peak" });
    });
    c.text("PRESS: OPEN HEATING", rightX, 174, { size: 11, tone: "quiet" });
  } else if (kind === "alarm-open") {
    c.text("Alarm panel", rightX, 75, { size: 13, tone: "text" });
    c.text(String(selected.status || "Not selected").slice(0, 20), rightX, 102, { size: 16, tone: "text" });
    c.text("PRESS: OPEN ALARM", rightX, 130, { size: 12, tone: "quiet" });
  } else {
    c.text(String(selected?.label || "Select a folder").slice(0, 24), rightX, 82, { size: 16, tone: "text" });
    c.text(String(selected?.status || "Crown to browse options").slice(0, 30), rightX, 107, { size: 13, tone: "text" });
    c.text("PRESS: OPEN", rightX, 134, { size: 12, tone: "quiet" });
  }
  c.line(20, 190, 520, 190, { tone: "trace" });
  const route = String(S.activeRoute || "home").toUpperCase();
  const updated = S.updatedAt ? new Date(S.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "--:--";
  const status = S.busy ? `SYNCING · ${route}` : S.connectionStatus === "online" ? `ONLINE · ${route} · ${updated}` : S.connectionStatus === "partial" ? `PARTIAL · ${route} · ${updated}` : S.connectionStatus === "setup" ? "SETUP REQUIRED" : "OFFLINE";
  c.text(`${S.index + 1}/${list.length} · ${status}`, 270, 205, { size: 12, align: "center", tone: S.busy || S.connectionStatus === "online" ? "peak" : "text" });
}

function drawFolderWheel(c, list) {
  drawNamedHeader(c, "FOLDER WHEEL");
  const cx = 62, cy = 108, radius = 66;
  const selected = list[S.index];
  for (let offset = -2; offset <= 2; offset++) {
    const index = (S.index + offset - wheelDirection + list.length * 2) % list.length;
    const item = list[index], slot = offset + wheelShift, angle = slot * 26 * Math.PI / 180;
    const distance = Math.abs(slot), x = cx + radius * Math.cos(angle), y = cy + radius * Math.sin(angle);
    const size = Math.max(12, Math.round(21 - distance * 6));
    c.text(String(item.label || "").slice(0, 16), x, y, { size, align: "center", tone: distance < 0.5 ? "text" : "quiet" });
  }
  const focusText = String(selected?.label || "").slice(0, 16), focusWidth = Math.min(150, focusText.length * 10.5);
  c.text("→", Math.max(20, cx + radius - focusWidth / 2 - 12), cy, { size: 14, tone: "peak" });
  c.line(246, 50, 246, 180, { tone: "trace" });
  const kind = selected?.kind, rightX = 266;
  c.text(kind === "folder-open" ? selected.label.toUpperCase() : String(selected?.folder || "HOME OPTIONS"), rightX, 58, { size: 15, tone: "peak" });
  if (kind === "folder-open") {
    c.text(`${selected.group.devices.length} device${selected.group.devices.length === 1 ? "" : "s"} · ${selected.group.active} on`, rightX, 78, { size: 13, tone: "text" });
    selected.group.devices.slice(0, 3).forEach((device, row) => {
      const y = 103 + row * 22;
      c.text(nameOf(device).slice(0, 20), rightX, y, { size: 14, tone: "text" });
      c.text(stateLabel(device).slice(0, 10), 515, y, { size: 12, align: "right", tone: stateTone(device) });
    });
  } else {
    c.text(String(selected?.label || "Select an option").slice(0, 24), rightX, 91, { size: 16, tone: "text" });
    c.text(String(selected?.status || "Crown to turn the wheel").slice(0, 30), rightX, 116, { size: 13, tone: "text" });
    c.text("PRESS: OPEN", rightX, 143, { size: 12, tone: "quiet" });
  }
  c.line(20, 190, 520, 190, { tone: "trace" });
  const connection = S.busy ? "SYNCING" : S.connectionStatus === "online" ? "ONLINE" : S.connectionStatus === "partial" ? "PARTIAL" : S.connectionStatus === "setup" ? "SETUP REQUIRED" : "OFFLINE";
  c.text(`CROWN: TURN WHEEL · PRESS: OPEN · ${connection}`, 270, 205, { size: 12, align: "center", tone: S.busy || S.connectionStatus === "online" ? "peak" : "text" });
}

function drawAtAGlance(c, list) {
  drawNamedHeader(c, "AT A GLANCE");
  for (let at = 0; at < 2; at++) {
    const item = list[at], x = at === 0 ? 20 : 273, selected = S.index === at;
    if (!item) continue;
    c.rect(x, 50, 247, 74, { width: 2, tone: selected ? "peak" : "trace" });
    c.text(item.folder, x + 12, 67, { size: 13, tone: "quiet" });
    c.text(item.label.slice(0, 20), x + 12, 88, { size: 17, tone: selected ? "text" : "quiet" });
    c.text(item.status.slice(0, 24), x + 12, 110, { size: 14, tone: selected ? "peak" : "quiet" });
  }
  c.text("FOLDERS", 22, 149, { size: 13, tone: "quiet" });
  list.filter((item) => item.kind === "folder-open").slice(0, 3).forEach((item, at) => {
    const x = 83 + at * 145, selected = list[S.index] === item;
    c.rect(x, 135, 137, 35, { width: 2, tone: selected ? "peak" : "trace" });
    c.text(item.label.slice(0, 10), x + 7, 151, { size: 13, tone: selected ? "text" : "quiet" });
    c.text(`${item.group.active}/${item.group.devices.length}`, x + 129, 163, { size: 11, align: "right", tone: selected ? "peak" : "quiet" });
  });
  c.line(20, 190, 520, 190, { tone: "trace" });
  c.text(String(S.busy ? "Contacting Home Assistant." : S.message).slice(0, 58), 270, 205, { size: 13, align: "center", tone: "quiet" });
}

function drawHome(c, list) {
  if (S.dashboard === "clean-folder-view" || S.dashboard === "room-first") { drawCleanFolderView(c, list); return; }
  if (S.dashboard === "folder-wheel") { drawFolderWheel(c, list); return; }
  if (S.dashboard === "at-a-glance") { drawAtAGlance(c, list); return; }
  drawNamedHeader(c, S.dashboard.toUpperCase());
  if (S.dashboard === "clean-list") {
    const start = Math.max(0, Math.min(S.index - 1, list.length - 3));
    for (let row = 0; row < 3; row++) {
      const at = start + row, item = list[at];
      if (!item) continue;
      const y = 65 + row * 39, selected = at === S.index;
      c.rect(20, y - 15, 500, 34, { width: 2, tone: selected ? "peak" : "trace" });
      c.text(String(item.folder || "CONTROL").slice(0, 10), 30, y - 2, { size: 12, tone: "quiet" });
      c.text(String(item.label || "").slice(0, 22), 126, y - 2, { size: 15, tone: selected ? "text" : "quiet" });
      c.text(String(item.status || "").slice(0, 18), 508, y - 2, { size: 13, align: "right", tone: selected ? "peak" : "quiet" });
    }
    c.line(20, 190, 520, 190, { tone: "trace" });
    c.text(String(S.busy ? "Contacting Home Assistant." : S.message).slice(0, 58), 270, 205, { size: 13, align: "center", tone: "quiet" });
    return;
  }
  if (S.dashboard === "tiles") {
    const lastFullStart = Math.max(0, Math.ceil(list.length / 2) * 2 - 4);
    const start = Math.min(Math.floor(S.index / 2) * 2, lastFullStart);
    for (let row = 0; row < 2; row++) for (let column = 0; column < 2; column++) {
      const at = start + row * 2 + column, item = list[at];
      if (!item) continue;
      const x = column === 0 ? 18 : 278, y = row === 0 ? 51 : 119, selected = at === S.index;
      c.rect(x, y, 244, 60, { width: 2, tone: selected ? "peak" : "trace" });
      c.circle(x + 15, y + 15, 4, { tone: selected ? "peak" : "trace" });
      c.text(String(item.kind === "folder-open" ? "FOLDER" : item.folder || "CONTROL").slice(0, 18), x + 28, y + 15, { size: 14, tone: "quiet" });
      c.text(String(item.label || "").slice(0, 20), x + 12, y + 36, { size: 18, tone: selected ? "text" : "quiet" });
      if (item.status) c.text(String(item.status).slice(0, 25), x + 12, y + 52, { size: 14, tone: selected ? "peak" : "quiet" });
    }
  } else if (S.dashboard === "quick") {
    for (let at = 0; at < 2; at++) {
      const item = list[at], x = 18, y = at === 0 ? 51 : 119, selected = at === S.index;
      if (!item) continue;
      c.rect(x, y, 246, 60, { width: 2, tone: selected ? "peak" : "trace" });
      c.text(String(item.folder || "").slice(0, 18), x + 12, y + 15, { size: 14, tone: "quiet" });
      c.text(String(item.label || "").slice(0, 21), x + 12, y + 36, { size: 17, tone: selected ? "text" : "quiet" });
      if (item.status) c.text(String(item.status).slice(0, 20), x + 12, y + 52, { size: 14, tone: selected ? "peak" : "quiet" });
    }
    c.text("YOUR FOLDERS", 404, 60, { size: 14, align: "center", tone: "quiet" });
    const start = Math.max(2, Math.min(S.index - 1, Math.max(2, list.length - 4)));
    for (let row = 0; row < 4; row++) {
      const at = start + row, item = list[at];
      if (!item) continue;
      const y = 75 + row * 29, selected = at === S.index;
      if (selected) c.rect(280, y - 13, 240, 27, { width: 2, tone: "peak" });
      c.text(String(item.label || "").slice(0, 16), 291, y, { size: 17, tone: selected ? "text" : "quiet" });
      if (item.status) c.text(String(item.status).slice(0, 11), 511, y, { size: 14, align: "right", tone: selected ? "peak" : "quiet" });
    }
  } else {
    const start = Math.max(0, Math.min(S.index - 1, list.length - 4));
    for (let row = 0; row < 4; row++) {
      const at = start + row, item = list[at];
      if (!item) continue;
      const y = 53 + row * 33, selected = at === S.index;
      if (selected) c.rect(18, y - 13, 504, 28, { width: 2, tone: "peak" });
      c.circle(31, y, 3, { tone: selected ? "peak" : "trace" });
      c.text(item.kind === "folder-open" ? "FOLDER" : String(item.folder || "").slice(0, 14), 44, y - 7, { size: 13, tone: "quiet" });
      c.text(selected ? "›" : " ", 25, y + 10, { size: 22, tone: selected ? "peak" : "quiet" });
      c.text(String(item.label || "").slice(0, 26), 44, y + 7, { size: 17, tone: selected ? "text" : "quiet" });
      if (item.status) c.text(String(item.status).slice(0, 23), 510, y + 2, { size: 14, align: "right", tone: selected ? "peak" : "quiet" });
    }
  }
  const footer = S.busy ? "Contacting Home Assistant…" : S.message;
  c.line(20, 190, 520, 190, { tone: "trace" });
  c.text(String(footer).slice(0, 62), 270, 205, { size: 14, align: "center", tone: "quiet" });
}

function draw() {
  const list = items();
  iolocal.draw((c) => {
    if (S.page !== "home") {
      drawNamedHeader(c, title());
    }
    if (S.page === "alarm-code") {
      const choice = S.codeChoice;
      const shown = choice < 10 ? String(choice) : choice === 10 ? "SEND" : choice === 11 ? "DELETE" : "BACK";
      c.text("Code " + "•".repeat(Math.min(S.code.length, 10)), 270, 76, { size: 22, align: "center", tone: "text" });
      c.text("Choice: " + shown, 270, 120, { size: 22, align: "center", tone: "peak" });
      c.text("Turn to choose · press to enter", 270, 170, { size: 16, align: "center", tone: "quiet" });
      c.text("SEND submits · DELETE removes a digit", 270, 199, { size: 16, align: "center", tone: "quiet" });
      return;
    }
    if (S.page === "home") { drawHome(c, list); return; }
    if (S.page === "climate-detail" && S.selectedClimate) {
      const mode = stateOf(S.selectedClimate).toUpperCase();
      c.text(`${mode} · ROOM ${tempLabel(attr(S.selectedClimate, "current_temperature"))} · TARGET ${tempLabel(targetOf(S.selectedClimate))}`.slice(0, 60), 270, 56, { size: 16, align: "center", tone: "quiet" });
    } else if (S.page === "alarm-detail" && S.selectedAlarm) {
      c.text(`${stateOf(S.selectedAlarm).toUpperCase()} · ${nameOf(S.selectedAlarm)}`.slice(0, 60), 270, 56, { size: 16, align: "center", tone: "quiet" });
    }
    if (!list.length) c.text("No matching Home Assistant devices", 270, 112, { size: 19, align: "center", tone: "quiet" });
    const start = Math.max(0, Math.min(S.index - 1, list.length - 3));
    for (let row = 0; row < 3; row++) {
      const at = start + row, item = list[at];
      if (!item) continue;
      const y = 70 + row * 39, selected = at === S.index;
      c.text(selected ? "→" : " ", 26, y, { size: 20, tone: selected ? "peak" : "quiet" });
      c.text(String(item.label).slice(0, 36), 52, y, { size: 19, tone: selected ? "text" : "quiet" });
      if (item.status) c.text(S.page === "folder" && item.item ? stateLabel(item.item).slice(0, 14) : String(item.status).slice(0, 14), 512, y, { size: 16, align: "right", tone: item.item ? stateTone(item.item) : selected ? "peak" : "text" });
    }
    if (S.page === "folder") c.text("CROWN: SELECT / PRESS: TOGGLE / BACK ITEM", 270, 178, { size: 11, align: "center", tone: "text" });
  const footer = S.page === "folder" ? (S.busy ? "SYNCING" : S.connectionStatus === "online" ? "CONNECTED" : S.connectionStatus === "partial" ? "PARTIAL DATA" : S.connectionStatus === "setup" ? "SETUP REQUIRED" : "OFFLINE") : (S.busy ? "Contacting Home Assistant." : S.message);
  c.line(20, 190, 520, 190, { tone: "trace" });
  c.text(String(footer).slice(0, 62), 270, 205, { size: 14, align: "center", tone: S.busy || S.connectionStatus === "online" ? "peak" : "text" });
  });
}

function switchSignature(item) { return `${stateOf(item)}|${attr(item, "friendly_name") || ""}`; }
function climateSignature(item) {
  const a = item?.attributes || {};
  return JSON.stringify([stateOf(item), a.temperature, a.target_temp_low, a.target_temp_high, a.min_temp, a.max_temp, a.target_temp_step, a.preset_mode]);
}

function queueConfirm(label, action, page) {
  clearTimeout(S.confirmTimer);
  S.confirm = { label, action, page, index: S.index };
  S.page = "confirm";
  S.index = 1;
  S.confirmTimer = setTimeout(() => {
    if (S.page !== "confirm") return;
    S.page = page; S.index = S.confirm?.index || 0; S.confirm = null; S.message = "Confirmation expired · no action sent"; draw();
  }, 15000);
  draw();
}

function submitAction(label, action, page, forceConfirm = false) {
  if (S.confirmActions || forceConfirm) { queueConfirm(label, action, page); return; }
  S.confirm = { label, action, page, index: S.index };
  void runConfirmed();
}

function syncPolling() {
  clearInterval(refreshTimer);
  refreshTimer = undefined;
  const seconds = Number(iolocal.settings.get("every")) || 15;
  refreshTimer = setInterval(() => { if (!S.busy) void refresh(true); }, Math.max(5, Math.min(120, seconds)) * 1000);
}

function syncHeatingRefresh() {
  clearTimeout(heatingTimer);
  heatingTimer = undefined;
  if (S.page === "climate-detail") heatingTimer = setTimeout(() => {
    heatingTimer = undefined;
    if (S.page === "climate-detail") { void refresh(true); syncHeatingRefresh(); }
  }, 30000);
}

async function switchAction(item, expected) {
  const id = shortId(item.entity_id);
  const current = await ha(`/api/states/${encodeURIComponent(id)}`);
  if (switchSignature(current) !== expected) throw new Error("State changed; refresh before switching");
  const domain = id.split(".")[0];
  if (actionDomains.has(domain)) {
    await ha(`/api/services/${domain}/turn_on`, "POST", { entity_id: id });
    return current;
  }
  if (!toggleDomains.has(domain)) throw new Error("This entity is read only");
  const before = stateOf(current);
  if (before !== "on" && before !== "off") throw new Error("Switch is unavailable");
  const wanted = before === "on" ? "off" : "on";
  await ha(`/api/services/${domain}/turn_${wanted}`, "POST", { entity_id: id });
  for (const wait of [250, 400, 700, 1000]) {
    await new Promise((resolve) => setTimeout(resolve, wait));
    const observed = await ha(`/api/states/${encodeURIComponent(id)}`);
    if (stateOf(observed) === wanted) return observed;
  }
  throw new Error("Result not confirmed; refresh before trying again");
}

function climatePlan(item, action) {
  const a = item?.attributes || {}, mode = stateOf(item), modes = modesOf(item), features = Number(a.supported_features) || 0;
  if (action.startsWith("mode:")) {
    const wanted = action.slice(5);
    return modes.includes(wanted) ? { service: "set_hvac_mode", data: { hvac_mode: wanted }, check: (x) => stateOf(x) === wanted } : null;
  }
  if (action === "power") {
    if (["unknown", "unavailable"].includes(mode)) return null;
    if (mode === "off") {
      if (modes.includes("cool")) return { service: "set_hvac_mode", data: { hvac_mode: "cool" }, check: (x) => stateOf(x) === "cool" };
      if (modes.includes("heat")) return { service: "set_hvac_mode", data: { hvac_mode: "heat" }, check: (x) => stateOf(x) === "heat" };
      if (features & 256) return { service: "turn_on", data: {}, check: (x) => !["off", "unknown", "unavailable"].includes(stateOf(x)) };
      return null;
    }
    if (modes.includes("off")) return { service: "set_hvac_mode", data: { hvac_mode: "off" }, check: (x) => stateOf(x) === "off" };
    if (features & 128) return { service: "turn_off", data: {}, check: (x) => stateOf(x) === "off" };
    return null;
  }
  if (action === "enable-heat") return mode === "off" && modes.includes("heat")
    ? { service: "set_hvac_mode", data: { hvac_mode: "heat" }, check: (x) => stateOf(x) === "heat" } : null;
  if (action === "resume") return a.preset_mode === "eco" && Array.isArray(a.preset_modes) && a.preset_modes.includes("none")
    ? { service: "set_preset_mode", data: { preset_mode: "none" }, check: (x) => x?.attributes?.preset_mode === "none" || x?.attributes?.preset_mode === "" } : null;
  if (action === "up" || action === "down") {
    if (["off", "unknown", "unavailable"].includes(mode)) return null;
    const target = targetOf(item), min = a.min_temp, max = a.max_temp, step = a.target_temp_step;
    if (typeof target !== "number" || typeof min !== "number" || typeof max !== "number" || min > max) return null;
    if (typeof step === "number" && (step <= 0 || Math.abs(1 / step - Math.round(1 / step)) > 0.000001)) return null;
    const next = Math.round((target + (action === "up" ? 1 : -1)) * 1000) / 1000;
    if (next < min || next > max) return null;
    let data;
    if (mode === "heat_cool") {
      if (typeof a.target_temp_high !== "number" || next >= a.target_temp_high) return null;
      data = { target_temp_low: next, target_temp_high: a.target_temp_high };
    } else data = { temperature: next };
    return { service: "set_temperature", data, check: (x) => Math.abs(Number(targetOf(x)) - next) < 0.01 };
  }
  return null;
}

async function climateAction(item, action, expected) {
  const id = shortId(item.entity_id), latest = await ha(`/api/states/${encodeURIComponent(id)}`);
  if (climateSignature(latest) !== expected) throw new Error("Climate state changed; refresh before acting");
  const plan = climatePlan(latest, action);
  if (!plan) throw new Error("Action unavailable or device limit reached");
  await ha(`/api/services/climate/${plan.service}`, "POST", { entity_id: id, ...plan.data });
  for (const wait of [250, 400, 700, 1000]) {
    await new Promise((resolve) => setTimeout(resolve, wait));
    const observed = await ha(`/api/states/${encodeURIComponent(id)}`);
    if (plan.check(observed)) return observed;
  }
  throw new Error("Result not confirmed; refresh before trying again");
}

function alarmNeedsCode(item, action) {
  return Boolean(attr(item, "code_format") || attr(item, "code_arm_required")) && action !== "alarm_trigger" && action !== "alarm_disarm";
}

async function alarmAction(item, action, code) {
  const id = shortId(item.entity_id), latest = await ha(`/api/states/${encodeURIComponent(id)}`);
  if (stateOf(latest) !== stateOf(item)) throw new Error("Alarm state changed; refresh before acting");
  const services = new Set(["alarm_disarm", "alarm_arm_home", "alarm_arm_away", "alarm_arm_night", "alarm_arm_vacation", "alarm_trigger"]);
  if (!services.has(action)) throw new Error("Unsupported alarm action");
  if (alarmNeedsCode(latest, action) && !code) throw new Error("This panel needs an alarm code");
  await ha(`/api/services/alarm_control_panel/${action}`, "POST", { entity_id: id, ...(code ? { code } : {}) });
  const wanted = action === "alarm_disarm" ? "disarmed" : action === "alarm_trigger" ? "triggered" : `armed_${action.slice("alarm_arm_".length)}`;
  for (const wait of [250, 500, 800, 1200]) {
    await new Promise((resolve) => setTimeout(resolve, wait));
    const observed = await ha(`/api/states/${encodeURIComponent(id)}`);
    if (stateOf(observed) === wanted || (action.startsWith("alarm_arm_") && stateOf(observed) === "arming")) return observed;
  }
  throw new Error("Alarm result not confirmed; check the panel before retrying");
}

async function runConfirmed() {
  const pending = S.confirm;
  if (!pending || S.busy) return;
  clearTimeout(S.confirmTimer);
  S.confirmTimer = undefined;
  S.busy = true;
  S.message = "Checking current state…";
  draw();
  try {
    const result = await pending.action();
    const actionMessage = result || "Action confirmed";
    S.busy = false;
    await refresh(true);
    S.page = pending.page;
    S.index = pending.index || 0;
    S.message = actionMessage;
    S.logs.unshift(`${new Date().toLocaleTimeString()} · ${actionMessage}`);
    S.logs.length = Math.min(S.logs.length, 8);
  } catch (error) {
    S.page = pending.page;
    S.index = pending.index || 0;
    S.message = String(error?.message || "Home Assistant action failed").slice(0, 64);
    S.code = "";
    S.codeAction = null;
    S.logs.unshift(`${new Date().toLocaleTimeString()} · Action failed`);
    S.logs.length = Math.min(S.logs.length, 8);
  } finally {
    S.busy = false;
    S.confirm = null;
    draw();
  }
}

function openCode(item, action) {
  S.code = "";
  S.codeChoice = 0;
  S.codeAction = { item, action };
  S.page = "alarm-code";
  draw();
}

function pressCode() {
  if (S.codeChoice === 12) { S.code = ""; S.codeAction = null; S.page = "alarm-detail"; S.index = 0; draw(); return; }
  if (S.codeChoice < 10) {
    if (S.code.length < 12) S.code += String(S.codeChoice);
    S.message = `Code entered · ${S.code.length} digits`;
    draw();
    return;
  }
  if (S.codeChoice === 11) {
    S.code = S.code.slice(0, -1);
    S.message = `Code entered · ${S.code.length} digits`;
    draw();
    return;
  }
  if (!S.code || !S.codeAction) { S.message = "Enter the alarm code first"; draw(); return; }
  const { item, action } = S.codeAction;
  const code = S.code;
  submitAction("alarm action", async () => {
    const result = await alarmAction(item, action, code);
    S.code = "";
    S.codeAction = null;
    return `Alarm ${stateOf(result)}`;
  }, "alarm-detail");
}

function activate(item) {
  if (!item) return;
  if (item.kind === "voice-search") { startVoiceSearch(); return; }
  if (item.kind === "voice-result") {
    const target = item.target;
    if (target.kind === "folder" || target.kind === "folder-item") {
      S.selectedFolder = target.group; S.page = "folder"; S.index = 0;
      if (target.kind === "folder-item") {
        const matchIndex = folderItems(target.group).findIndex((entry) => entry.label === target.label);
        if (matchIndex >= 0) S.index = matchIndex;
      }
    } else if (target.kind === "climate") { S.selectedClimate = target.item; S.page = "climate-detail"; S.index = 0; syncHeatingRefresh(); }
    else if (target.kind === "alarm") { S.selectedAlarm = target.item; S.page = "alarm-detail"; S.index = 0; }
    draw(); return;
  }
  if (item.kind === "page") { S.page = item.page; S.index = 0; draw(); return; }
  if (item.kind === "setup") { S.message = `Set ${item.folder.toLowerCase()} device in Lens → Apps → Home Control`; draw(); return; }
  if (item.kind === "entity") { S.message = `${nameOf(item.item)} is shown as read only`; draw(); return; }
  if (item.kind === "folder-open") { S.selectedFolder = item.group; S.page = "folder"; S.index = 0; draw(); return; }
  if (item.kind === "climates-open") { S.page = "climates"; S.index = 0; draw(); return; }
  if (item.kind === "all-off") {
    submitAction("turn off all supported devices", turnEverythingOff, "home", true);
    return;
  }
  if (item.kind === "back") {
    S.page = S.page === "diagnostics" || S.page === "activity" ? "settings" : "home";
    S.index = 0; draw(); return;
  }
  if (item.kind === "refresh") { void refresh(); return; }
  if (item.kind === "show-power") { S.showPower = !S.showPower; S.message = "Power display changed for this run"; draw(); return; }
  if (item.kind === "confirm-actions") { S.confirmActions = !S.confirmActions; S.message = "Confirmation setting applies for this run"; draw(); return; }
  if (item.kind === "diagnostics") { S.page = "diagnostics"; S.index = 0; draw(); return; }
  if (item.kind === "activity") { S.page = "activity"; S.index = 0; draw(); return; }
  if (item.kind === "switch") {
    const expected = switchSignature(item.item);
    submitAction(`control ${nameOf(item.item)}`, async () => { await switchAction(item.item, expected); return `${nameOf(item.item)} confirmed`; }, S.page);
    return;
  }
  if (item.kind === "climate-open") { S.selectedClimate = item.item; S.page = "climate-detail"; S.index = 0; S.message = `${stateOf(item.item).toUpperCase()} · room ${tempLabel(attr(item.item, "current_temperature"))}`; syncHeatingRefresh(); draw(); return; }
  if (item.kind === "alarm-open") { S.selectedAlarm = item.item; S.page = "alarm-detail"; S.index = 0; draw(); return; }
  if (item.kind === "climate") {
    const selected = S.selectedClimate, expected = climateSignature(selected);
    submitAction(`${item.label} · ${nameOf(selected)}`, async () => { await climateAction(selected, item.action, expected); return `${nameOf(selected)} updated`; }, S.page);
    return;
  }
  if (item.kind === "alarm") {
    const selected = S.selectedAlarm;
    const savedCode = String(iolocal.settings.get("alarmCode") || "");
    if (alarmNeedsCode(selected, item.action) && !savedCode) { openCode(selected, item.action); return; }
    submitAction(`${item.label} · ${nameOf(selected)}`, async () => { const result = await alarmAction(selected, item.action, savedCode); return `Alarm ${stateOf(result)}`; }, S.page, true);
  }
}

iolocal.on("turn", (steps) => {
  const now = Date.now();
  const gap = S.lastAt ? Math.max(0, now - S.lastAt) : 0;
  S.lastAt = now;
  S.lastEvent = `turn ${steps > 0 ? "+" : ""}${steps}${gap ? ` · ${gap} ms` : ""}`;
  const wheelPage = S.page === "home" && S.dashboard === "folder-wheel";
  if (S.page === "alarm-code") S.codeChoice = (S.codeChoice + Math.trunc(steps) % 13 + 13) % 13;
  else {
    const list = items(), direction = Math.sign(Math.trunc(steps));
    let left = Math.min(32, Math.abs(Math.trunc(steps)));
    while (left-- > 0) {
      if (S.page === "home" && S.dashboard === "folder-wheel" && list.length) {
        S.index = (S.index + direction + list.length) % list.length;
        continue;
      }
      const next = Math.max(0, Math.min(list.length - 1, S.index + direction));
      if (next === S.index) break;
      S.index = next;
    }
  }
  if (wheelPage && Math.abs(Math.trunc(steps)) === 1) animateFolderWheel(Math.sign(Math.trunc(steps)));
  else draw();
});

iolocal.on("press", () => {
  S.lastEvent = "press";
  if (S.busy) return;
  if (wheelDirection) stopFolderWheelAnimation();
  if (S.page === "alarm-code") { pressCode(); return; }
  const selected = items()[S.index];
  if (S.page === "confirm") {
    if (S.index === 0) { void runConfirmed(); return; }
    clearTimeout(S.confirmTimer); S.confirmTimer = undefined;
    S.page = S.confirm?.page || "home"; S.index = S.confirm?.index || 0; S.confirm = null; S.message = "Action cancelled"; draw(); return;
  }
  activate(selected);
});

iolocal.on("settings", () => { stopFolderWheelAnimation(); S.activeRoute = ""; S.index = 0; S.message = "Settings changed · refreshing"; syncPolling(); void refresh(true); });
iolocal.on("offer", async (key) => {
  if (key === "entities") return await offerEntities();
  if (key === "airconEntities") return await offerAirconEntities();
  throw new Error("Unknown Home Control device list");
});
iolocal.on("action", async (key) => {
  if (key !== "testConnection") throw new Error("Unknown Home Control setup action");
  return await testConnection();
});
iolocal.on("resume", () => { draw(); syncPolling(); if (!S.busy) void refresh(true); });
iolocal.on("pause", () => { stopFolderWheelAnimation(); clearInterval(refreshTimer); clearTimeout(S.confirmTimer); S.confirmTimer = undefined; S.code = ""; S.codeAction = null; if (listening) { listening = false; try { iolocal.listen?.stop?.(); } catch {} } });
iolocal.on("stop", () => { stopFolderWheelAnimation(); clearInterval(refreshTimer); clearTimeout(heatingTimer); clearTimeout(S.confirmTimer); S.code = ""; S.codeAction = null; if (listening) { listening = false; try { iolocal.listen?.stop?.(); } catch {} } });

draw();
syncPolling();
void refresh(true);
