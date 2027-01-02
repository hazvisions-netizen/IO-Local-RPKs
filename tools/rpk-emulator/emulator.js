const screen = document.querySelector("#screen");
const context = screen.getContext("2d");
const palette = { trace: "#47e69a", quiet: "#72c99a", text: "#a1ffc8", peak: "#cbffe0" };
const fileInput = document.querySelector("#file");
const message = document.querySelector("#message");
const settingsPanel = document.querySelector("#settings");
const controls = ["prev", "press", "next", "restart", "stop", "save", "save-gallery", "gallery-screen", "run-settings", "phone-save", "phone-cancel"];
let loaded = null;
let worker = null;
let currentSettings = {};
let aviationLiveOptIn = false;
const homeControlEntities = [
  { value: "switch.kitchen", label: "Kitchen plug", group: "Switches" },
  { value: "switch.lounge", label: "Lounge lamp", group: "Switches" },
  { value: "switch.desk", label: "Desk lamp", group: "Switches" },
  { value: "switch.garden", label: "Garden lights", group: "Switches" },
  { value: "switch.hallway", label: "Hallway plug", group: "Switches" },
  { value: "light.kitchen", label: "Kitchen light", group: "Lights" },
  { value: "climate.hall", label: "Hall heating", group: "Climate" },
  { value: "climate.ac_lounge", label: "Lounge air con", group: "Climate" },
  { value: "climate.ac_bedroom", label: "Bedroom air con", group: "Climate" },
  { value: "alarm_control_panel.house", label: "House alarm", group: "Alarms" },
];
const flightAirportOptions = [
  { value: "LHR", label: "Heathrow", detail: "LHR" }, { value: "LGW", label: "Gatwick", detail: "LGW" },
  { value: "MCO", label: "Orlando", detail: "MCO" }, { value: "MIA", label: "Miami", detail: "MIA" },
  { value: "FLL", label: "Fort Lauderdale", detail: "FLL" }, { value: "TPA", label: "Tampa", detail: "TPA" },
  { value: "JFK", label: "New York JFK", detail: "JFK" }, { value: "LGA", label: "New York LaGuardia", detail: "LGA" },
  { value: "EWR", label: "Newark", detail: "EWR" },
];
const currencyOptions = [
  { value: "AUD", label: "Australian Dollar" }, { value: "CAD", label: "Canadian Dollar" }, { value: "EUR", label: "Euro" },
  { value: "GBP", label: "British Pound" }, { value: "JPY", label: "Japanese Yen" }, { value: "MXN", label: "Mexican Peso" }, { value: "USD", label: "US Dollar" },
];
const trainsStationOptions = [
  ["ABZ", "Aberdeen"], ["CBG", "Cambridge"], ["CDF", "Cardiff Central"], ["CHM", "Chelmsford"],
  ["EUS", "London Euston"], ["KGX", "London Kings Cross"], ["LST", "London Liverpool Street"],
  ["LBG", "London Bridge"], ["PAD", "London Paddington"], ["STP", "London St Pancras International"],
  ["VIC", "London Victoria"], ["WAT", "London Waterloo"], ["MAN", "Manchester Piccadilly"],
  ["BHM", "Birmingham New Street"], ["EDB", "Edinburgh"], ["GLC", "Glasgow Central"],
  ["BRI", "Bristol Temple Meads"], ["IPS", "Ipswich"], ["SRA", "Stratford (London)"],
  ["SFA", "Stratford International"], ["SAV", "Stratford-upon-Avon"],
  ["STY", "Stratford-upon-Avon Parkway"], ["NRW", "Norwich"], ["YRK", "York"],
].map(([value, label]) => ({ value, label, detail: value, group: "Stations", icon: "navigation" }));
const systemMonitorEntities = [
  ["sensor.pc_fps", "Gaming PC FPS", "PC", "144", "fps"], ["sensor.pc_cpu", "Gaming PC CPU", "PC", "42", "%"],
  ["sensor.pc_gpu", "Gaming PC GPU", "PC", "68", "%"], ["sensor.pc_ram", "Gaming PC RAM", "PC", "61", "%"],
  ["sensor.pc_app", "Current game", "PC", "Example Game", ""], ["binary_sensor.pc_online", "Gaming PC online", "PC", "on", ""],
  ["sensor.cpu_temperature", "CPU temperature", "Sensors", "58", "°C"], ["sensor.gpu_temperature", "GPU temperature", "Sensors", "64", "°C"],
  ["sensor.frametime", "Game frametime", "Sensors", "6.9", "ms"], ["sensor.gpu_clock", "GPU clock", "Sensors", "2415", "MHz"],
  ["sensor.gpu_vram", "GPU VRAM used", "Sensors", "7.2", "GB"], ["sensor.power_draw", "System power draw", "Sensors", "386", "W"],
  ["sensor.server_cpu", "Server CPU", "Server", "23", "%"], ["sensor.server_memory", "Server memory", "Server", "54", "%"],
  ["sensor.server_disk", "Server disk", "Server", "71", "%"], ["sensor.server_uptime", "Server uptime", "Server", "12d 4h", ""],
  ["sensor.docker_online", "Docker containers online", "Server", "8/8", ""], ["sensor.server_alerts", "Active server alerts", "Server", "0", ""],
  ["sensor.last_download", "Last speed test download", "Network", "925", "Mbps"], ["sensor.live_download", "Live download throughput", "Network", "16.4", "Mbps"],
  ["sensor.live_upload", "Live upload throughput", "Network", "2.1", "Mbps"], ["binary_sensor.wan_online", "WAN status", "Network", "on", ""],
  ["sensor.network_latency", "Network latency", "Network", "12", "ms"], ["binary_sensor.vpn_connected", "VPN connected", "Network", "on", ""],
  ["sensor.pihole_blocked", "Pi-hole blocked today", "Sensors", "1842", "queries"], ["sensor.packet_loss", "Packet loss", "Sensors", "0.1", "%"],
].map(([value, label, group, state, unit]) => ({ value, label, group, state, unit, detail: value, icon: "sensor" }));

function dynamicOptionsFor(packageId, field) {
  if (packageId === "local.haz.currency" && ["homeCurrency", "foreignCurrency"].includes(field.key)) return currencyOptions;
  if (packageId === "local.haz.flight-departures" && field.key === "airportPicker") return flightAirportOptions;
  if (packageId === "local.haz.trains" && (field.key === "stations" || field.list === "stations")) return trainsStationOptions;
  if (packageId === "local.haz.home-control" && field.key === "airconEntities") return homeControlEntities.filter((item) => item.group === "Climate" && item.value !== "climate.hall");
  if (packageId === "local.haz.system-monitor") return systemMonitorEntities.filter((item) => !field.group || item.group === field.group || field.key === "extras");
  return null;
}

function say(text, error = false) {
  message.textContent = String(text);
  message.classList.toggle("error", error);
}

function setControls(enabled) {
  for (const id of controls) document.getElementById(id).disabled = !enabled;
}

function drawText(value, x, y, options = {}) {
  context.fillStyle = palette[options.tone] || palette.text;
  context.font = `500 ${options.size || 19}px ${options.font === "monospace" ? "ui-monospace, monospace" : "ui-sans-serif, system-ui, sans-serif"}`;
  context.textAlign = options.align || "left";
  context.textBaseline = "middle";
  context.fillText(String(value), x, y);
}

function render(commands = []) {
  context.setTransform(2, 0, 0, 2, 0, 0);
  context.fillStyle = "#020403";
  context.fillRect(0, 0, 540, 220);
  for (const command of commands) {
    const { type, args = [] } = command;
    const options = args.at(-1) && typeof args.at(-1) === "object" && !ArrayBuffer.isView(args.at(-1)) ? args.at(-1) : {};
    context.strokeStyle = palette[options.tone] || palette.trace;
    context.fillStyle = palette[options.tone] || palette.text;
    context.lineWidth = options.width || 2;
    if (type === "text" || type === "number") {
      const [value, x, y] = args;
      drawText(value, x, type === "number" ? y + (options.height || 28) / 2 : y, { ...options, size: options.size || (type === "number" ? options.height || 28 : 19), ...(type === "number" ? { font: "monospace" } : {}) });
    } else if (type === "line") {
      context.beginPath(); context.moveTo(args[0], args[1]); context.lineTo(args[2], args[3]); context.stroke();
    } else if (type === "rect") {
      context.strokeRect(args[0], args[1], args[2], args[3]);
    } else if (type === "circle" || type === "dot") {
      context.beginPath(); context.arc(args[0], args[1], args[2], 0, Math.PI * 2);
      if (type === "dot") context.fill(); else context.stroke();
    } else if (type === "arc") {
      const start = (args[3] || 0) * Math.PI / 180, sweep = (args[4] || 0) * Math.PI / 180;
      context.beginPath(); context.arc(args[0], args[1], args[2], start, start + sweep, sweep < 0); context.stroke();
    } else if (type === "brackets") {
      const [x, y, width, height] = args, corner = 12;
      context.beginPath();
      for (const [left, top, dx, dy] of [[x, y, 1, 1], [x + width, y, -1, 1], [x, y + height, 1, -1], [x + width, y + height, -1, -1]]) {
        context.moveTo(left, top + dy * corner); context.lineTo(left, top); context.lineTo(left + dx * corner, top);
      }
      context.stroke();
    } else if (type === "icon") {
      const icons = { apps: "▦", dashboard: "▦", settings: "⚙", day: "☼", navigation: "➤", brightness: "◉", left: "←", right: "→", "roll-back": "↶", "look-around": "◎" };
      drawText(icons[args[0]] || "◇", args[1], args[2], { size: options.size || 40, tone: options.tone || "text", align: "center" });
    } else if (type === "bitmap") {
      const [pixels, x, y, width, height] = args, values = Array.from(pixels || []);
      const columns = Math.min(64, Math.max(1, Math.round(width))), rows = Math.min(64, Math.max(1, Math.round(height)));
      const cellW = width / columns, cellH = height / rows;
      for (let index = 0; index < Math.min(values.length, columns * rows); index++) if (values[index]) context.fillRect(x + (index % columns) * cellW, y + Math.floor(index / columns) * cellH, Math.max(1, cellW), Math.max(1, cellH));
    } else if (type === "clip") {
      context.save(); context.beginPath(); context.rect(args[0], args[1], args[2], args[3]); context.clip();
    } else if (type === "unclip") {
      context.restore();
    }
  }
}

function homeControlDemo(manifest) {
  if (manifest.package !== "local.haz.home-control") return {};
  return {
    homeAddress: "http://ha.example.test:8123",
    token: "preview-only-fake-token",
    entities: ["switch.kitchen", "switch.lounge", "switch.desk", "switch.garden", "switch.hallway", "light.kitchen", "climate.hall", "climate.ac_lounge", "climate.ac_bedroom", "alarm_control_panel.house"],
    switchFolders: [
      { name: "Kitchen", items: ["switch.kitchen", "light.kitchen"] },
      { name: "Living room", items: ["switch.lounge"] },
      { name: "Office", items: ["switch.desk"] },
      { name: "Outside", items: ["switch.garden"] },
      { name: "Hallway", items: ["switch.hallway"] },
    ],
    heatingEntity: "climate.hall",
    airconEntities: ["climate.ac_lounge", "climate.ac_bedroom"],
    alarmEntity: "alarm_control_panel.house",
    dashboard: "clean-folder-view",
    every: 15,
  };
}

function flightDeparturesDemo(manifest) {
  if (manifest.package !== "local.haz.flight-departures") return {};
  return {
    source: "aviationstack", airport: "", airportPicker: ["LHR"], refreshSeconds: 300,
    apiAnythingAddress: "https://home-server.example.test:8787", apiAnythingToken: "preview-only-apiAnythingToken",
    apiAnythingSite: "heathrow", apiAnythingOperation: "departures", apiAnythingAirportArg: "airport",
  };
}

function trainsDemo(manifest) {
  if (manifest.package !== "local.haz.trains") return {};
  return { search: "trains from Stratford to London Liverpool Street", darwinToken: "preview-only-fake-token", refreshSeconds: 120 };
}

function drivingHudDemo(manifest) {
  if (manifest.package !== "local.haz.driving-hud") return {};
  return { previewMode: true };
}
function skyRadarDemo(manifest) {
  if (manifest.package !== "local.haz.skyradar") return {};
  return { previewMode: true, source: "adsblol", radiusNm: "10", refreshSeconds: "180", defaultCard: "0", units: "nm", sort: "distance" };
}
function systemMonitorDemo(manifest) {
  if (manifest.package !== "local.haz.system-monitor") return {};
  const choose = (id) => id;
  return {
    primaryAddress: "https://ha.example.test:8123", token: "preview-only-fake-token", refresh: 15,
    pcFps: choose("sensor.pc_fps"), pcCpu: choose("sensor.pc_cpu"), pcGpu: choose("sensor.pc_gpu"), pcRam: choose("sensor.pc_ram"), pcApp: choose("sensor.pc_app"), pcOnline: choose("binary_sensor.pc_online"),
    serverCpu: choose("sensor.server_cpu"), serverMemory: choose("sensor.server_memory"), serverDisk: choose("sensor.server_disk"), serverUptime: choose("sensor.server_uptime"), serverContainers: choose("sensor.docker_online"), serverAlerts: choose("sensor.server_alerts"),
    netDownload: choose("sensor.last_download"), netLiveDown: choose("sensor.live_download"), netLiveUp: choose("sensor.live_upload"), netWan: choose("binary_sensor.wan_online"), netLatency: choose("sensor.network_latency"), netVpn: choose("binary_sensor.vpn_connected"),
    extras: ["sensor.cpu_temperature", "sensor.gpu_temperature", "sensor.frametime", "sensor.pihole_blocked"],
  };
}

function settingDefault(field) {
  if (field.kind === "secret") return `preview-only-${field.key}`;
  if (field.default !== undefined) return field.default;
  if (field.kind === "switch") return false;
  return "";
}

function addDynamicSetting(field, value, wrap) {
  const note = document.createElement("div"); note.className = "help";
  note.textContent = "Synthetic preview choices only. Lens loads the live list through the app when you use Set up.";
  if (field.kind === "action") {
    const button = document.createElement("button"); button.type = "button"; button.disabled = true;
    button.textContent = `${field.label || field.key} · Lens only`;
    note.textContent = "Setup actions run in Lens. The emulator does not call app action callbacks.";
    wrap.append(button, note);
    return true;
  }
  if (field.kind === "pick") {
    const options = dynamicOptionsFor(loaded?.manifest.package, field);
    if (options) {
      const input = document.createElement("select");
      const isTrains = loaded?.manifest.package === "local.haz.trains";
      const isHomeAircon = loaded?.manifest.package === "local.haz.home-control" && field.key === "airconEntities";
      const isSystemMonitor = loaded?.manifest.package === "local.haz.system-monitor";
      if (isTrains || isHomeAircon || isSystemMonitor) { input.multiple = true; input.size = 4; }
      const empty = document.createElement("option"); empty.value = ""; empty.textContent = isTrains ? "Choose stations for preview" : isHomeAircon ? "Choose synthetic air conditioners" : isSystemMonitor ? "Choose synthetic sensor entities" : "Select a synthetic preview airport"; input.append(empty);
      for (const item of options) {
        const option = document.createElement("option"); option.value = item.value; option.textContent = `${item.label} · ${item.value}`; input.append(option);
      }
      const selected = new Set(Array.isArray(value) ? value : value ? [value] : []);
      for (const option of input.options) option.selected = selected.has(option.value);
      currentSettings[field.key] = [...selected];
      input.addEventListener("change", () => { currentSettings[field.key] = [...input.selectedOptions].map((option) => option.value).filter(Boolean); });
      note.textContent = isSystemMonitor
        ? "Synthetic Home Assistant sensors only. Lens loads the real entity choices when its app offer handler runs during setup."
        : loaded?.manifest.package === "local.haz.trains"
        ? "Synthetic preview station list only. Lens populates the live list through the Trains app offer handler."
        : isHomeAircon
          ? "Synthetic preview air conditioners only. Lens fills this list from Home Assistant when the app's offer handler runs in setup."
          : "Synthetic preview list matching the app's common airports. Lens runs the app's offer handler in setup.";
      wrap.append(input, note);
      return true;
    }
    const selected = new Set(Array.isArray(value) ? value : []);
    currentSettings[field.key] = [...selected];
    let group = "";
    for (const item of homeControlEntities) {
      if (item.group !== group) {
        group = item.group;
        const heading = document.createElement("div"); heading.className = "help"; heading.textContent = group;
        wrap.append(heading);
      }
      const row = document.createElement("label"); row.className = "setting";
      const checkbox = document.createElement("input"); checkbox.type = "checkbox"; checkbox.checked = selected.has(item.value);
      checkbox.addEventListener("change", () => {
        const values = new Set(currentSettings[field.key]);
        if (checkbox.checked) values.add(item.value); else values.delete(item.value);
        currentSettings[field.key] = [...values];
      });
      const title = document.createElement("span"); title.textContent = ` ${item.label} · ${item.value}`;
      row.append(checkbox, title); wrap.append(row);
    }
    wrap.append(note);
    return true;
  }
  if (field.kind === "groups") {
    const groups = Array.isArray(value) ? value : [];
    currentSettings[field.key] = groups;
    if (!groups.length) note.textContent = "No synthetic folders configured for this preview.";
    for (const folder of groups) {
      const row = document.createElement("div"); row.className = "help";
      const ids = Array.isArray(folder.items) ? folder.items.join(", ") : "";
      row.textContent = `${String(folder.name || "Folder")} · ${ids || "empty"}`; wrap.append(row);
    }
    wrap.append(note);
    return true;
  }
  if (field.kind === "choice") {
    const input = document.createElement("select");
    const options = dynamicOptionsFor(loaded?.manifest.package, field) || homeControlEntities.filter((item) => !field.group || item.group === field.group);
    for (const option of options) {
      const item = document.createElement("option"); item.value = option.value; item.textContent = `${option.label} · ${option.value}`; input.append(item);
    }
    input.value = String(value || options[0]?.value || "");
    currentSettings[field.key] = input.value;
    input.addEventListener("change", () => { currentSettings[field.key] = input.value; });
    wrap.append(input, note);
    return true;
  }
  return false;
}

function addSetting(field, presets, parent = settingsPanel) {
  const wrap = document.createElement("div");
  wrap.className = "setting";
  const liveAviationSecret = field.kind === "secret" && field.key === "apiKey" && loaded?.manifest.package === "local.haz.flight-departures";
  const label = document.createElement("label");
  label.htmlFor = `setting-${field.key}`;
  label.textContent = `${field.label || field.key}${field.required ? " · required" : ""}`;
  wrap.append(label);
  const value = Object.hasOwn(presets, field.key) ? presets[field.key] : settingDefault(field);
  if ((field.from === "app" || field.kind === "action") && addDynamicSetting(field, value, wrap)) {
    parent.append(wrap);
    if (field.help) { const help = document.createElement("div"); help.className = "help"; help.textContent = field.help; wrap.append(help); }
    return;
  }
  currentSettings[field.key] = value;
  if (field.kind === "secret") {
    const input = document.createElement("input");
    input.type = "password";
    input.value = liveAviationSecret ? "" : "preview-only";
    input.readOnly = !liveAviationSecret;
    input.disabled = liveAviationSecret && !aviationLiveOptIn;
    input.placeholder = liveAviationSecret ? "Only used for this browser session" : "";
    input.setAttribute("aria-label", `${field.label || field.key}${liveAviationSecret ? " for session-only live requests" : ": fake preview value"}`);
    if (liveAviationSecret) input.addEventListener("input", () => { currentSettings[field.key] = input.value; });
    wrap.append(input);
    const fake = document.createElement("div");
    fake.className = "fake-secret";
    fake.textContent = liveAviationSecret ? "The key stays in page memory and is cleared when you reload or close this page." : "Fake preview value only. Real secrets cannot be entered here.";
    wrap.append(fake);
  } else {
    let input;
    if (field.kind === "choice") {
      input = document.createElement("select");
      for (const option of field.options || []) {
        const item = document.createElement("option");
        item.value = String(option.value); item.textContent = String(option.label || option.value);
        input.append(item);
      }
      input.value = String(value);
    } else {
      input = document.createElement("input");
      input.type = field.kind === "number" ? "number" : field.kind === "switch" ? "checkbox" : "text";
      if (field.kind === "number") for (const key of ["min", "max", "step"]) if (field[key] !== undefined) input[key] = field[key];
      if (field.kind === "switch") input.checked = Boolean(value); else if (field.kind === "number") input.value = value === "" ? "" : String(value); else input.value = String(value ?? "");
    }
    input.id = `setting-${field.key}`;
      if (field.kind === "address") input.placeholder = field.key === "apiAnythingAddress" ? "https://home-server.example:8787" : "http://homeassistant.local:8123";
    input.addEventListener("input", () => {
      currentSettings[field.key] = input.type === "checkbox" ? input.checked : input.type === "number" ? (input.value === "" ? "" : Number(input.value)) : input.value;
      if (field.key === "source" && currentSettings.source !== "aviationstack") {
        aviationLiveOptIn = false;
        const toggle = document.querySelector("#aviation-live-opt-in");
        if (toggle) toggle.checked = false;
        const key = document.querySelector("#setting-apiKey");
        if (key) { key.disabled = true; key.value = ""; }
        currentSettings.apiKey = "";
        const note = document.querySelector("#aviation-live-note");
        if (note) note.textContent = "API Anything always uses synthetic fixture data in this emulator. It does not contact your home server.";
      } else if (field.key === "source" && currentSettings.source === "aviationstack") {
        const key = document.querySelector("#setting-apiKey");
        if (key) key.disabled = !aviationLiveOptIn;
        const note = document.querySelector("#aviation-live-note");
        if (note) note.textContent = aviationLiveOptIn ? "Live mode sends your airport query and API key to api.aviationstack.com over HTTPS. The emulator allows only this host and clears the key when this page reloads or closes." : "Synthetic preview only. No key or request leaves this computer.";
      }
    });
    input.addEventListener("change", () => {
      currentSettings[field.key] = input.type === "checkbox" ? input.checked : input.type === "number" ? (input.value === "" ? "" : Number(input.value)) : input.value;
    });
    wrap.append(input);
  }
  if (field.help) {
    const help = document.createElement("div"); help.className = "help"; help.textContent = field.help; wrap.append(help);
  }
  if (field.kind === "address") {
    const note = document.createElement("div"); note.className = "system-help";
    note.textContent = "After saving in Lens, switch this address on for the app.";
    wrap.append(note);
  }
  if (field.kind === "secret") {
    const note = document.createElement("div"); note.className = "system-help";
    note.textContent = liveAviationSecret ? "Emulator only: held in page memory for this session and never included in the RPK." : "Kept in this iPhone's keychain. It is not included in the RPK.";
    wrap.append(note);
  }
  parent.append(wrap);
}

function showManifest(manifest) {
  document.querySelector("#screen-title").textContent = manifest.name || "Hosted RPK";
  document.querySelector("#phone-name").textContent = manifest.name || "App setup";
  document.querySelector("#app-version").textContent = `${manifest.package} · ${manifest.version || "unversioned"}`;
  document.querySelector("#metadata").textContent = `App ID: ${manifest.package}. Settings below are generated from manifest.json. Secret controls receive fake values only.`;
  settingsPanel.replaceChildren();
  currentSettings = {};
  aviationLiveOptIn = false;
  if (manifest.package === "local.haz.flight-departures") {
    const consent = document.createElement("div"); consent.className = "setting";
    const label = document.createElement("label"); label.htmlFor = "aviation-live-opt-in"; label.textContent = "Enable live Aviationstack requests for this session";
    const toggle = document.createElement("input"); toggle.type = "checkbox"; toggle.id = "aviation-live-opt-in";
    toggle.addEventListener("change", () => {
      if (currentSettings.source !== "aviationstack") {
        toggle.checked = false;
        aviationLiveOptIn = false;
        const key = document.querySelector("#setting-apiKey");
        if (key) { key.disabled = true; key.value = ""; }
        currentSettings.apiKey = "";
        note.textContent = "API Anything always uses synthetic fixture data in this emulator. It does not contact your home server.";
        return;
      }
      aviationLiveOptIn = toggle.checked;
      const key = document.querySelector("#setting-apiKey");
      if (key) { key.disabled = !aviationLiveOptIn; if (!aviationLiveOptIn) key.value = ""; }
      currentSettings.apiKey = "";
      const note = document.querySelector("#aviation-live-note");
      if (note) note.textContent = aviationLiveOptIn ? "Live mode sends your airport query and API key to api.aviationstack.com over HTTPS. The emulator allows only this host and clears the key when this page reloads or closes." : "Synthetic preview only. No key or request leaves this computer.";
    });
    consent.append(label, toggle);
    const note = document.createElement("div"); note.className = "help"; note.id = "aviation-live-note"; note.textContent = "Synthetic preview only. No key or request leaves this computer.";
    consent.append(note); settingsPanel.append(consent);
  }
  const presets = { ...homeControlDemo(manifest), ...flightDeparturesDemo(manifest), ...trainsDemo(manifest), ...drivingHudDemo(manifest), ...skyRadarDemo(manifest), ...systemMonitorDemo(manifest) };
  const fields = Array.isArray(manifest.settings) ? manifest.settings : [];
  const fieldsByKey = new Map(fields.map((field) => [field.key, field]));
  const rendered = new Set();
  for (const section of Array.isArray(manifest.sections) ? manifest.sections : []) {
    const card = document.createElement("section"); card.className = "setup-section";
    const title = document.createElement("h3"); title.textContent = section.title || section.key || "Settings";
    card.append(title);
    if (section.subtitle) { const subtitle = document.createElement("div"); subtitle.className = "help"; subtitle.textContent = section.subtitle; card.append(subtitle); }
    for (const key of Array.isArray(section.fields) ? section.fields : []) {
      const field = fieldsByKey.get(key);
      if (!field || rendered.has(key)) continue;
      addSetting(field, presets, card); rendered.add(key);
    }
    if (card.children.length > 1) settingsPanel.append(card);
  }
  for (const field of fields) if (!rendered.has(field.key)) addSetting(field, presets);
  if (!manifest.settings?.length) settingsPanel.innerHTML = '<div class="subtle">This RPK declares no phone settings.</div>';
  document.querySelector("#run-state").textContent = "RPK loaded";
  setControls(true);
}

async function receiveRpk(response) {
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "RPK load failed");
  if (!result.manifest || typeof result.source !== "string") throw new Error("RPK did not contain an app manifest and main.js");
  stopApp();
  loaded = result;
  showManifest(result.manifest);
  render([{ type: "text", args: [`${result.manifest.name || "RPK"} ready`, 270, 100, { size: 22, align: "center", tone: "peak" }] }, { type: "text", args: ["Set preview values, then run the app", 270, 132, { size: 16, align: "center", tone: "quiet" }] }]);
  say(`Loaded ${result.manifest.name || result.manifest.package}. No package files were saved.`);
}

async function loadSelected() {
  const file = fileInput.files?.[0];
  if (!file) { say("Choose an .rpk file first.", true); return; }
  if (file.size > 8 * 1024 * 1024) { say("RPK exceeds the 8 MB preview limit.", true); return; }
  say(`Reading ${file.name} locally…`);
  try { await receiveRpk(await fetch("/load-rpk", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: file })); }
  catch (error) { say(error.message, true); }
}

async function loadCompassExample() {
  say("Loading Compass with a synthetic 37° heading.");
  try {
    const response = await fetch("/compass-example.rpk");
    if (!response.ok) throw new Error("Compass example package not found");
    await receiveRpk(await fetch("/load-rpk", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: await response.arrayBuffer() }));
  } catch (error) { say(error.message, true); }
}
async function loadCurrencyExample() {
  say("Loading Currency with a synthetic EUR-base rate fixture.");
  try {
    const response = await fetch("/currency-example.rpk");
    if (!response.ok) throw new Error("Currency example package not found");
    await receiveRpk(await fetch("/load-rpk", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: await response.arrayBuffer() }));
  } catch (error) { say(error.message, true); }
}
async function loadMeasureKitExample() {
  say("Loading MeasureKit with synthetic sensor preview.");
  try {
    const response = await fetch("/measurekit-example.rpk");
    if (!response.ok) throw new Error("MeasureKit example package not found");
    await receiveRpk(await fetch("/load-rpk", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: await response.arrayBuffer() }));
  } catch (error) { say(error.message, true); }
}
async function loadExample() {
  say("Loading the included Home Control RPK…");
  try {
    const response = await fetch("/home-control-example.rpk");
    if (!response.ok) throw new Error("Home Control example package not found");
    const archive = await response.arrayBuffer();
    await receiveRpk(await fetch("/load-rpk", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: archive }));
  }
  catch (error) { say(error.message, true); }
}

async function loadFlightExample() {
  say("Loading the latest Flight Departures RPK.");
  try {
    const response = await fetch("/flight-departures-example.rpk");
    if (!response.ok) throw new Error("Flight Departures example package not found");
    const archive = await response.arrayBuffer();
    await receiveRpk(await fetch("/load-rpk", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: archive }));
  }
  catch (error) { say(error.message, true); }
}

async function loadTrainsExample() {
  say("Loading the latest Trains RPK with synthetic Darwin board data.");
  try {
    const response = await fetch("/trains-example.rpk");
    if (!response.ok) throw new Error("Trains example RPK is not available");
    const archive = await response.arrayBuffer();
    await receiveRpk(await fetch("/load-rpk", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: archive }));
  } catch (error) { say(error.message, true); }
}

async function loadDrivingHudExample() {
  say("Loading Driving HUD with synthetic GPS and road data.");
  try {
    const response = await fetch("/driving-hud-example.rpk");
    if (!response.ok) throw new Error("Driving HUD example package not found");
    const archive = await response.arrayBuffer();
    await receiveRpk(await fetch("/load-rpk", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: archive }));
  } catch (error) { say(error.message, true); }
}

async function loadSystemMonitorExample() {
  say("Loading System Monitor with synthetic Home Assistant telemetry.");
  try {
    const response = await fetch("/system-monitor-example.rpk");
    if (!response.ok) throw new Error("System Monitor example package not found");
    const archive = await response.arrayBuffer();
    await receiveRpk(await fetch("/load-rpk", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: archive }));
  } catch (error) { say(error.message, true); }
}

async function loadSkyRadarExample() {
  say("Loading SkyRadar with fictional aircraft only.");
  try {
    const response = await fetch("/skyradar-example.rpk");
    if (!response.ok) throw new Error("SkyRadar example package not found");
    const archive = await response.arrayBuffer();
    await receiveRpk(await fetch("/load-rpk", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: archive }));
  } catch (error) { say(error.message, true); }
}

function workerBootstrap(manifest, settings) {
  const systemMonitorStates = [
    ["sensor.pc_fps", "Gaming PC FPS", "144", "fps"], ["sensor.pc_cpu", "Gaming PC CPU", "42", "%"], ["sensor.pc_gpu", "Gaming PC GPU", "68", "%"], ["sensor.pc_ram", "Gaming PC RAM", "61", "%"],
    ["sensor.pc_app", "Current game", "Example Game", ""], ["binary_sensor.pc_online", "Gaming PC online", "on", ""], ["sensor.cpu_temperature", "CPU temperature", "58", "°C"], ["sensor.gpu_temperature", "GPU temperature", "64", "°C"],
    ["sensor.frametime", "Game frametime", "6.9", "ms"], ["sensor.gpu_clock", "GPU clock", "2415", "MHz"], ["sensor.gpu_vram", "GPU VRAM used", "7.2", "GB"], ["sensor.power_draw", "System power draw", "386", "W"],
    ["sensor.server_cpu", "Server CPU", "23", "%"], ["sensor.server_memory", "Server memory", "54", "%"], ["sensor.server_disk", "Server disk", "71", "%"], ["sensor.server_uptime", "Server uptime", "12d 4h", ""],
    ["sensor.docker_online", "Docker containers online", "8/8", ""], ["sensor.server_alerts", "Active server alerts", "0", ""], ["sensor.last_download", "Last speed test download", "925", "Mbps"], ["sensor.live_download", "Live download throughput", "16.4", "Mbps"],
    ["sensor.live_upload", "Live upload throughput", "2.1", "Mbps"], ["binary_sensor.wan_online", "WAN status", "on", ""], ["sensor.network_latency", "Network latency", "12", "ms"], ["binary_sensor.vpn_connected", "VPN connected", "on", ""],
    ["sensor.pihole_blocked", "Pi-hole blocked today", "1842", "queries"], ["sensor.packet_loss", "Packet loss", "0.1", "%"],
  ].map(([entity_id, friendly_name, state, unit_of_measurement]) => ({ entity_id, state, attributes: { friendly_name, ...(unit_of_measurement ? { unit_of_measurement } : {}) } }));
  const config = JSON.stringify({ manifest, settings, aviationLiveOptIn, systemMonitorStates });
  return `
const preview = ${config};
const handlers = new Map();
const storage = new Map();
const pending = new Map();
const sampleStates = [
  {entity_id:"switch.kitchen",state:"on",attributes:{friendly_name:"Kitchen plug"}},
  {entity_id:"switch.lounge",state:"off",attributes:{friendly_name:"Lounge lamp"}},
  {entity_id:"switch.desk",state:"on",attributes:{friendly_name:"Desk lamp"}},
  {entity_id:"switch.garden",state:"off",attributes:{friendly_name:"Garden lights"}},
  {entity_id:"switch.hallway",state:"on",attributes:{friendly_name:"Hallway plug"}},
  {entity_id:"light.kitchen",state:"on",attributes:{friendly_name:"Kitchen light"}},
  {entity_id:"climate.hall",state:"heat",attributes:{friendly_name:"Hall heating",hvac_modes:["off","heat"],supported_features:1,current_temperature:20,temperature:21,min_temp:10,max_temp:30,target_temp_step:1}},
  {entity_id:"climate.ac_lounge",state:"off",attributes:{friendly_name:"Lounge air con",hvac_modes:["off","cool","heat","dry","fan_only","auto"],supported_features:1,current_temperature:22,temperature:22,min_temp:16,max_temp:30,target_temp_step:1}},
  {entity_id:"climate.ac_bedroom",state:"off",attributes:{friendly_name:"Bedroom air con",hvac_modes:["off","cool","heat","dry","fan_only","auto"],supported_features:1,current_temperature:21,temperature:21,min_temp:16,max_temp:30,target_temp_step:1}},
  {entity_id:"alarm_control_panel.house",state:"armed_home",attributes:{friendly_name:"House alarm",supported_features:15}},
  ...preview.systemMonitorStates
];
const aviationLive = preview.manifest.package === "local.haz.flight-departures" && preview.settings.source === "aviationstack" && preview.aviationLiveOptIn;
const flightDemo = preview.manifest.package === "local.haz.flight-departures" && !aviationLive;
const trainsPreview = preview.manifest.package === "local.haz.trains";
  const currencyPreview = preview.manifest.package === "local.haz.currency";
globalThis.fetch = () => Promise.reject(new Error("Live network is blocked in the RPK preview"));
globalThis.importScripts = () => { throw new Error("External scripts are blocked in the RPK preview"); };
globalThis.XMLHttpRequest = class { constructor(){ throw new Error("Live network is blocked in the RPK preview"); } };
globalThis.WebSocket = class { constructor(){ throw new Error("Live network is blocked in the RPK preview"); } };
globalThis.EventSource = class { constructor(){ throw new Error("Live network is blocked in the RPK preview"); } };
const fakeReply=(body,status=200)=>({ok:status>=200&&status<300,status,json:async()=>JSON.parse(JSON.stringify(body)),text:async()=>JSON.stringify(body),headers:{get:()=>null}});
const fakeFetch=async(url,init={})=>{
  let parsed; try { parsed=new URL(String(url),String(preview.settings.homeAddress||"http://ha.example.test")); } catch { throw new Error("Preview blocked an unsupported network address"); }
  const method=init.method||"GET";
  if(currencyPreview&&method==="GET"&&parsed.hostname==="api.frankfurter.dev"&&parsed.pathname==="/v2/rates"&&parsed.searchParams.get("base")==="EUR")return fakeReply([
    {date:"2027-01-02",base:"EUR",quote:"USD",rate:1.08},{date:"2027-01-02",base:"EUR",quote:"GBP",rate:0.84},
    {date:"2027-01-02",base:"EUR",quote:"JPY",rate:160.2},{date:"2027-01-02",base:"EUR",quote:"CAD",rate:1.48},
    {date:"2027-01-02",base:"EUR",quote:"AUD",rate:1.67},{date:"2027-01-02",base:"EUR",quote:"MXN",rate:21.1}
  ]);
  if(currencyPreview&&method==="GET"&&parsed.hostname==="api.frankfurter.dev"&&parsed.pathname==="/v2/currencies")return fakeReply([
    {iso_code:"AUD",name:"Australian Dollar",symbol:"$",subunit_to_unit:100,type:"currency"},{iso_code:"CAD",name:"Canadian Dollar",symbol:"$",subunit_to_unit:100,type:"currency"},
    {iso_code:"EUR",name:"Euro",symbol:"EUR",subunit_to_unit:100,type:"currency"},{iso_code:"GBP",name:"British Pound",symbol:"£",subunit_to_unit:100,type:"currency"},
    {iso_code:"JPY",name:"Japanese Yen",symbol:"¥",subunit_to_unit:1,type:"currency"},{iso_code:"MXN",name:"Mexican Peso",symbol:"$",subunit_to_unit:100,type:"currency"},
    {iso_code:"USD",name:"US Dollar",symbol:"$",subunit_to_unit:100,type:"currency"}
  ]);
  if(aviationLive){
    if(method!=="GET"||parsed.protocol!=="https:"||parsed.hostname!=="api.aviationstack.com"||!new Set(["/v1/airports","/v1/timetable"]).has(parsed.pathname))throw new Error("Live preview only allows Aviationstack airport and timetable GET requests over HTTPS");
    const id=crypto.randomUUID();
    const reply=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(new Error("Aviationstack request timed out"));},20000);pending.set(id,(data)=>{clearTimeout(timer);if(data.error)reject(new Error(data.error));else resolve(data);});postMessage({type:"live-request",id,url:parsed.href,method});});
    return {ok:reply.status>=200&&reply.status<300,status:reply.status,json:async()=>JSON.parse(reply.body),text:async()=>reply.body,headers:{get:()=>null}};
  }
  if(flightDemo&&method==="GET"&&parsed.hostname==="api.aviationstack.com"&&parsed.pathname==="/v1/airports")return fakeReply({previewOnly:true,data:[{airport_name:"London Heathrow Airport",city_name:"London",country_name:"United Kingdom",iata_code:"LHR"}]});
  if(flightDemo&&method==="GET"&&parsed.hostname==="api.aviationstack.com"&&parsed.pathname==="/v1/timetable")return fakeReply({previewOnly:true,data:[
    {type:"departure",status:"scheduled",departure:{scheduledTime:"2026-12-31T08:15:00",terminal:"5",gate:"B32"},arrival:{iataCode:"JFK"},flight:{iataNumber:"BA117"}},
    {type:"departure",status:"boarding",departure:{scheduledTime:"2026-12-31T08:40:00",terminal:"2",gate:"A18"},arrival:{iataCode:"AMS"},flight:{iataNumber:"KL1008"}},
    {type:"departure",status:"delayed",departure:{scheduledTime:"2026-12-31T09:05:00",terminal:"4"},arrival:{iataCode:"CDG"},flight:{iataNumber:"AF1681"}},
    {type:"departure",status:"scheduled",departure:{scheduledTime:"2026-12-31T09:25:00",gate:"C14"},arrival:{iataCode:"FRA"},flight:{iataNumber:"LH901"}},
    {type:"departure",status:"gate closed",departure:{scheduledTime:"2026-12-31T09:50:00",terminal:"3",gate:"24"},arrival:{iataCode:"JFK"},flight:{iataNumber:"VS26"}}
  ]});
  if(trainsPreview&&method==="GET"&&parsed.hostname==="realtime.nationalrail.co.uk"&&parsed.pathname.startsWith("/LDBWS/api/20220120/GetDepBoardWithDetails/")&&parsed.pathname.split("/").length===6&&/^[A-Z]{3}$/.test(parsed.pathname.split("/").pop())) {
    const route = parsed.searchParams.get("filterCrs") === "LST";
    return fakeReply({previewOnly:true,locationName:route?"Stratford":"Stratford",trainServices:[
      {std:"08:12",etd:"On time",destination:[{locationName:"London Liverpool Street"}],platform:"3"},
      {std:"08:27",etd:"08:31",destination:[{locationName:"London Liverpool Street"}],platform:"2",delayReason:"Signal fault"},
      {std:"08:42",etd:"On time",destination:[{locationName:"Bishops Stortford"}],platform:"5"},
      {std:"08:57",isCancelled:true,destination:[{locationName:"London Liverpool Street"}],platform:"—"}
    ]});
  }
  if(trainsPreview&&method==="GET"&&parsed.hostname==="realtime.nationalrail.co.uk"&&parsed.pathname.startsWith("/LDBWS/api/20220120/GetArrBoardWithDetails/")&&parsed.pathname.split("/").length===6&&/^[A-Z]{3}$/.test(parsed.pathname.split("/").pop())) {
    return fakeReply({previewOnly:true,locationName:"London Liverpool Street",trainServices:[
      {sta:"08:11",eta:"On time",origin:[{locationName:"Stratford"}],platform:"6"},
      {sta:"08:26",eta:"08:29",origin:[{locationName:"Shenfield"}],platform:"4"},
      {sta:"08:41",ata:"08:40",origin:[{locationName:"Norwich"}],platform:"10"},
      {sta:"08:56",isCancelled:true,origin:[{locationName:"Southend Victoria"}],platform:"—"}
    ]});
  }
  if(flightDemo&&preview.settings.source==="api-anything"&&method==="POST"&&parsed.pathname.startsWith("/v1/call/")&&parsed.pathname.split("/").length===5&&parsed.pathname.split("/").slice(3).every((part)=>/^[a-zA-Z0-9_-]+$/.test(part)))return fakeReply({ok:true,class:"ok",previewOnly:true,data:[
    {flightNumber:"BA117",destination:"New York JFK",scheduledTime:"2026-12-31T08:15:00",status:"Boarding",terminal:"5",gate:"B32"},
    {flightNumber:"KL1008",destination:"Amsterdam",scheduledTime:"2026-12-31T08:40:00",status:"Scheduled",terminal:"2",gate:"A18"},
    {flightNumber:"AF1681",destination:"Paris CDG",scheduledTime:"2026-12-31T09:05:00",status:"Delayed",terminal:"4"},
    {flightNumber:"LH901",destination:"Frankfurt",scheduledTime:"2026-12-31T09:25:00",status:"Scheduled",gate:"C14"},
    {flightNumber:"VS26",destination:"New York JFK",scheduledTime:"2026-12-31T09:50:00",status:"Gate closed",terminal:"3",gate:"24"}
  ]});
  const stateMatch=parsed.pathname.startsWith("/api/states/")?parsed.pathname.slice("/api/states/".length):null;
  if(method==="GET"&&stateMatch){const id=decodeURIComponent(stateMatch);const item=sampleStates.find((x)=>x.entity_id===id);return item?fakeReply(item):fakeReply({message:"missing"},404);}
  if(method==="GET"&&parsed.pathname==="/api/states")return fakeReply(sampleStates);
  const serviceParts=parsed.pathname.startsWith("/api/services/")?parsed.pathname.slice("/api/services/".length).split("/"):[];
  const service=serviceParts.length===2?serviceParts:null;
  if(method==="POST"&&service){const body=JSON.parse(init.body||"{}");const item=sampleStates.find((x)=>x.entity_id===body.entity_id);if(!item)return fakeReply({message:"missing"},404);const [domain,action]=service;if(action==="turn_on")item.state="on";else if(action==="turn_off")item.state="off";else if(domain==="alarm_control_panel")item.state=action==="alarm_disarm"?"disarmed":"armed_"+action.slice("alarm_arm_".length);else if(domain==="climate"&&action==="set_temperature")item.attributes.temperature=body.temperature;else if(domain==="climate"&&action==="set_hvac_mode")item.state=body.hvac_mode;return fakeReply([]);}
  throw new Error("This emulator has no fixture for that request. Live network access is blocked.");
};
const headingDemo=preview.manifest.package==="local.haz.compass";
const headingHandler=()=>{const handler=handlers.get("heading");if(handler)handler({degrees:37,calibrated:true,trueNorth:false});};
const api={
 version:1,width:540,height:220,app:{id:preview.manifest.package,name:preview.manifest.name,version:preview.manifest.version},
 motion:{start:async()=>{},stop:async()=>{}},
 listen:preview.manifest.permissions?.includes("iolocal.listen")?{start:async()=>{},stop:async()=>{}}:undefined,
 settings:{get:(key)=>preview.settings[key],missing:(preview.manifest.settings||[]).filter((x)=>x.required&&(preview.settings[x.key]===undefined||preview.settings[x.key]===null||preview.settings[x.key]==="")).map((x)=>x.key)},
 on:(name,handler)=>{handlers.set(name,handler);if(name==="heading"&&headingDemo)setTimeout(headingHandler,0);},
 draw:(work)=>{const commands=[];const c={};for(const name of ["text","number","line","rect","circle","arc","dot","icon","bitmap","clip","unclip","brackets"])c[name]=(...args)=>commands.push({type:name,args});try{work(c);if(commands.length>96)throw new Error("Drawing is over the 96-command preview limit");postMessage({type:"draw",commands});}catch(error){postMessage({type:"error",message:String(error.message||error)});}},
 fetch:fakeFetch,
  storage:{get:async(key)=>storage.has(key)?storage.get(key):null,set:async(key,value)=>{storage.set(key,value);},remove:async(key)=>{storage.delete(key);},keys:async()=>Array.from(storage.keys())},
 calendar:{next:async()=>[]},
 measure:(text,size=19)=>String(text).length*size*.56,
 wrap:(text,width,{size=19,lines=3}={})=>{const words=String(text).trim().split(" "),result=[];let row="";for(const word of words){const next=row?row+" "+word:word;if(api.measure(next,size)>width&&row){result.push(row);row=word;if(result.length>=lines)break;}else row=next;}if(row&&result.length<lines)result.push(row);return result;},
 close:()=>postMessage({type:"closed"})
};
globalThis.iolocal=api;
self.onmessage=(event)=>{const data=event.data||{};if(data.type==="live-reply"){const resolve=pending.get(data.id);if(resolve){pending.delete(data.id);resolve(data);}return;}if(data.type!=="event")return;if(data.name==="motion"&&preview.manifest.permissions?.includes("iolocal.motion")){const handler=handlers.get("motion");if(handler){try{handler(...(data.args||[]));}catch(error){postMessage({type:"error",message:String(error.message||error)});}}return;}const handler=handlers.get(data.name);if(handler){try{handler(...(data.args||[]));}catch(error){postMessage({type:"error",message:String(error.message||error)});}}};
postMessage({type:"ready",name:preview.manifest.name||preview.manifest.package,version:preview.manifest.version||""});
`;
}

function runApp() {
  if (!loaded) return;
  stopApp();
  const settings = { ...currentSettings };
  try {
    const code = workerBootstrap(loaded.manifest, settings) + "\n;(()=>{\n" + loaded.source + "\n})();";
    worker = new Worker(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
    worker.onmessage = (event) => {
      const data = event.data || {};
      if (data.type === "draw") render(data.commands);
      else if (data.type === "live-request") {
        fetch("/aviationstack", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: data.url, method: data.method }) })
          .then(async (response) => ({ status: response.status, body: await response.text() }))
          .then((reply) => worker?.postMessage({ type: "live-reply", id: data.id, ...reply }))
          .catch((error) => worker?.postMessage({ type: "live-reply", id: data.id, error: String(error.message || "Live request failed") }));
      }
      else if (data.type === "ready") { document.querySelector("#run-state").textContent = `Running ${data.version}`; say(`${data.name} is running with preview settings and fake services.`); }
      else if (data.type === "error") say(`App error: ${data.message}`, true);
      else if (data.type === "closed") stopApp();
    };
    worker.onerror = (event) => say(`App error: ${event.message || "script failed"}`, true);
    setControls(true);
    document.querySelector("#run-state").textContent = "Starting app…";
  } catch (error) { say(error.message, true); }
}

function stopApp() {
  if (worker) { worker.terminate(); worker = null; }
  document.querySelector("#run-state").textContent = loaded ? "RPK loaded" : "No app loaded";
}

function send(name, ...args) {
  if (worker) worker.postMessage({ type: "event", name, args });
}

const gyroJoystick = document.querySelector("#gyro-joystick");
const gyroKnob = document.querySelector("#gyro-knob");
const gyroRoll = document.querySelector("#gyro-roll");
const gyroValues = document.querySelector("#gyro-values");
const gyro = { pitch: 0, yaw: 0, roll: 0 };
let gyroPointer = null;

function updateGyro({ emit = true } = {}) {
  gyroKnob.style.left = `${50 + gyro.yaw / 90 * 42}%`;
  gyroKnob.style.top = `${50 + gyro.pitch / 90 * 42}%`;
  gyroRoll.value = String(gyro.roll);
  gyroValues.textContent = `Pitch ${gyro.pitch}° · Yaw ${gyro.yaw}° · Roll ${gyro.roll}°`;
  if (emit) send("motion", { pitch: gyro.pitch, yaw: gyro.yaw, roll: gyro.roll });
}

function setGyroFromPointer(event) {
  const rect = gyroJoystick.getBoundingClientRect();
  const radius = Math.min(rect.width, rect.height) / 2 - 18;
  const dx = event.clientX - (rect.left + rect.width / 2);
  const dy = event.clientY - (rect.top + rect.height / 2);
  const length = Math.hypot(dx, dy);
  const scale = length > radius ? radius / length : 1;
  gyro.yaw = Math.round(Math.max(-90, Math.min(90, dx * scale / radius * 90)));
  gyro.pitch = Math.round(Math.max(-90, Math.min(90, dy * scale / radius * 90)));
  updateGyro();
}

gyroJoystick.addEventListener("pointerdown", (event) => {
  gyroPointer = event.pointerId;
  gyroJoystick.setPointerCapture(event.pointerId);
  setGyroFromPointer(event);
});
gyroJoystick.addEventListener("pointermove", (event) => { if (event.pointerId === gyroPointer) setGyroFromPointer(event); });
function endGyroPointer(event) {
  if (event.pointerId !== gyroPointer) return;
  gyroPointer = null;
  gyro.pitch = 0;
  gyro.yaw = 0;
  updateGyro();
}
gyroJoystick.addEventListener("pointerup", endGyroPointer);
gyroJoystick.addEventListener("pointercancel", endGyroPointer);
gyroJoystick.addEventListener("keydown", (event) => {
  const step = event.shiftKey ? 15 : 5;
  const keys = { ArrowUp: ["pitch", -step], ArrowDown: ["pitch", step], ArrowLeft: ["yaw", -step], ArrowRight: ["yaw", step] };
  const change = keys[event.key];
  if (!change) return;
  event.preventDefault();
  gyro[change[0]] = Math.max(-90, Math.min(90, gyro[change[0]] + change[1]));
  updateGyro();
});
gyroRoll.addEventListener("input", () => { gyro.roll = Number(gyroRoll.value); updateGyro(); });
document.querySelector("#gyro-reset").addEventListener("click", () => { gyro.pitch = 0; gyro.yaw = 0; gyro.roll = 0; updateGyro(); });
updateGyro({ emit: false });

document.querySelector("#load-file").addEventListener("click", loadSelected);
document.querySelector("#load-example").addEventListener("click", loadExample);
document.querySelector("#load-flight-example").addEventListener("click", loadFlightExample);
document.querySelector("#load-trains-example").addEventListener("click", loadTrainsExample);
document.querySelector("#load-driving-hud-example")?.addEventListener("click", loadDrivingHudExample);
document.querySelector("#load-system-monitor-example")?.addEventListener("click", loadSystemMonitorExample);
document.querySelector("#load-skyradar-example")?.addEventListener("click", loadSkyRadarExample);
document.querySelector("#load-compass-example")?.addEventListener("click", loadCompassExample);
document.querySelector("#load-currency-example")?.addEventListener("click", loadCurrencyExample);
document.querySelector("#load-measurekit-example")?.addEventListener("click", loadMeasureKitExample);
document.querySelector("#restart").addEventListener("click", runApp);
document.querySelector("#run-settings").addEventListener("click", runApp);
document.querySelector("#phone-save").addEventListener("click", runApp);
document.querySelector("#phone-cancel").addEventListener("click", () => { if (loaded) showManifest(loaded.manifest); });
document.querySelector("#stop").addEventListener("click", stopApp);
document.querySelector("#prev").addEventListener("click", () => send("turn", -1));
document.querySelector("#next").addEventListener("click", () => send("turn", 1));
document.querySelector("#press").addEventListener("click", () => send("press"));
document.querySelector("#save").addEventListener("click", () => {
  const anchor = document.createElement("a");
  anchor.download = `${loaded?.manifest.package || "rpk"}-preview.png`.replace(/[^a-z0-9._-]/gi, "-");
  anchor.href = screen.toDataURL("image/png");
  anchor.click();
});
document.querySelector("#save-gallery").addEventListener("click", async () => {
  if (!loaded) return;
  try {
    const target = document.querySelector("#gallery-screen").value;
    const response = await fetch(`/save-gallery-preview?app=${encodeURIComponent(loaded.manifest.package)}&screen=${encodeURIComponent(target)}`, {
      method: "POST", headers: { "Content-Type": "image/png" }, body: await new Promise((resolve, reject) => screen.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not capture the screen")), "image/png")),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not save screenshot");
    say(`Saved synthetic screenshot to ${result.path}`);
  } catch (error) { say(error.message || "Could not save screenshot", true); }
});
document.addEventListener("keydown", (event) => {
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
  if (event.key === "ArrowDown" || event.key === "ArrowRight") { event.preventDefault(); send("turn", 1); }
  if (event.key === "ArrowUp" || event.key === "ArrowLeft") { event.preventDefault(); send("turn", -1); }
  if (event.key === "Enter" || event.key === " ") { event.preventDefault(); send("press"); }
});

context.setTransform(2, 0, 0, 2, 0, 0);
context.fillStyle = "#020403"; context.fillRect(0, 0, 540, 220);
drawText("Load an RPK to preview", 270, 105, { size: 22, align: "center", tone: "quiet" });
setControls(false);
