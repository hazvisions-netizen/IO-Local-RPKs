import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import { pack } from "../../tools/pack-rpk.mjs";

const appDir = new URL("./", import.meta.url);
const sourcePath = new URL("./main.js", import.meta.url);
const fakeToken = "test-token-not-a-credential";

function unzip(data) {
  const entries = new Map();
  for (let at = 0; data.readUInt32LE(at) === 0x04034b50;) {
    const size = data.readUInt32LE(at + 18), nameLength = data.readUInt16LE(at + 26), extraLength = data.readUInt16LE(at + 28);
    const nameAt = at + 30, bodyAt = nameAt + nameLength + extraLength;
    const name = data.toString("utf8", nameAt, nameAt + nameLength);
    entries.set(name, inflateRawSync(data.subarray(bodyAt, bodyAt + size)));
    at = bodyAt + size;
  }
  return entries;
}

function harness(dashboard = "folders", listen = { start() {}, stop() {} }) {
  const handlers = {}, frames = [], textRuns = [], requests = [], offers = [], statuses = [];
  let fetchFailure = null, apiRootStatus = 200, timerId = 0;
  const timers = new Set();
  const states = [
    { entity_id: "switch.kitchen", state: "on", attributes: { friendly_name: "Kitchen" } },
    { entity_id: "switch.office", state: "off", attributes: { friendly_name: "Office" } },
    { entity_id: "switch.garage", state: "on", attributes: { friendly_name: "Garage" } },
    { entity_id: "light.kitchen", state: "off", attributes: { friendly_name: "Kitchen ceiling" } },
    { entity_id: "climate.hall", state: "heat", attributes: { friendly_name: "Hall heating", hvac_modes: ["off", "heat"], supported_features: 1, current_temperature: 19, temperature: 20, min_temp: 10, max_temp: 30, target_temp_step: 1 } },
    { entity_id: "climate.ac_lounge", state: "off", attributes: { friendly_name: "Lounge air con", hvac_modes: ["off", "cool", "heat", "dry", "fan_only", "auto"], supported_features: 1, current_temperature: 22, temperature: 22, min_temp: 16, max_temp: 30, target_temp_step: 1 } },
    { entity_id: "climate.ac_bedroom", state: "off", attributes: { friendly_name: "Bedroom air con", hvac_modes: ["off", "cool", "heat", "dry", "fan_only", "auto"], supported_features: 1, current_temperature: 21, temperature: 21, min_temp: 16, max_temp: 30, target_temp_step: 1 } },
    { entity_id: "alarm_control_panel.house", state: "armed_home", attributes: { friendly_name: "House alarm", supported_features: 3, code_format: "number" } },
  ];
  const settingsValues = {
    homeAddress: "http://homeassistant.local:8123", awayAddress: "", token: fakeToken,
    entities: "", switchFolders: "switch.kitchen=Kitchen, switch.office=Office, switch.garage=Garage",
    heatingEntity: "climate.hall", airconEntities: ["climate.ac_lounge", "climate.ac_bedroom"], alarmEntity: "alarm_control_panel.house", alarmCode: "", every: "15", dashboard,
    homeName: "Sample Home",
  };
  const copy = (value) => JSON.parse(JSON.stringify(value));
  const reply = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => copy(body) });
  const iolocal = {
    settings: {
      missing: [], get: (key) => settingsValues[key],
      offer: (key, items) => offers.push({ key, items: copy(items) }),
      status: (section, value) => statuses.push({ section, value: copy(value) }),
    },
    on(name, work) { handlers[name] = work; },
    listen,
    draw(work) {
      const text = [], runs = [];
      const c = { text: (value, x, y, options = {}) => { text.push(String(value)); runs.push({ value: String(value), x, y, ...options }); }, line() {}, rect() {}, circle() {}, brackets() {} };
      work(c);
      frames.push(text);
      textRuns.push(runs);
    },
    async fetch(url, init = {}) {
      if (fetchFailure) throw fetchFailure;
      assert.equal(init.headers?.Authorization, `Bearer ${fakeToken}`);
      const parsed = new URL(url), method = init.method || "GET";
      requests.push({ method, path: parsed.pathname, address: parsed.origin, body: init.body ? JSON.parse(init.body) : undefined });
      if (method === "GET" && parsed.pathname === "/api/") return reply({ message: "API running." }, apiRootStatus);
      if (method === "GET" && parsed.pathname === "/api/states") return reply(states);
      const stateMatch = /^\/api\/states\/(.+)$/.exec(parsed.pathname);
      if (method === "GET" && stateMatch) {
        const item = states.find((candidate) => candidate.entity_id === decodeURIComponent(stateMatch[1]));
        return item ? reply(item) : reply({ message: "missing" }, 404);
      }
      const serviceMatch = /^\/api\/services\/([a-z_]+)\/([a-z_]+)$/.exec(parsed.pathname);
      if (method === "POST" && serviceMatch) {
        const body = JSON.parse(init.body), item = states.find((candidate) => candidate.entity_id === body.entity_id);
        assert.ok(item, `unknown fake entity ${body.entity_id}`);
        if (serviceMatch[2] === "turn_off") item.state = "off";
        if (serviceMatch[2] === "turn_on") item.state = "on";
        if (serviceMatch[1] === "alarm_control_panel" && serviceMatch[2] === "alarm_disarm") item.state = "disarmed";
        if (serviceMatch[1] === "climate" && serviceMatch[2] === "set_hvac_mode") item.state = body.hvac_mode;
        if (serviceMatch[1] === "climate" && serviceMatch[2] === "set_temperature") item.attributes.temperature = body.temperature;
        return reply([]);
      }
      return reply({ message: "not found" }, 404);
    },
  };
  const source = fs.readFileSync(sourcePath, "utf8");
  vm.runInNewContext(source, {
    iolocal,
    setTimeout: (work, delay = 0) => { const id = ++timerId; if (delay < 2000) { timers.add(id); queueMicrotask(() => { if (timers.delete(id)) work(); }); } return id; },
    clearTimeout: (id) => timers.delete(id), setInterval: () => 1, clearInterval() {},
    Date, Math, JSON, Object, String, Number, Set, Map, Array, Boolean, RegExp, Error,
  });
  return { handlers, frames, textRuns, requests, states, settingsValues, offers, statuses, setFetchFailure: (error) => { fetchFailure = error; }, setApiRootStatus: (status) => { apiRootStatus = status; } };
}

async function waitFor(condition) {
  const deadline = Date.now() + 2000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error("Hosted Home Control smoke check timed out");
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

test("folder dashboard opens folders and keeps more than two folders navigable", async () => {
  const app = harness("folders");
  await waitFor(() => app.frames.some((frame) => frame.some((text) => (text.includes("Updated via home") || text.includes("ONLINE")))));
  assert.ok(app.frames.some((frame) => frame.some((text) => text.includes("Garage"))), JSON.stringify(app.frames));
  assert.ok(app.frames.at(-1).some((text) => text.includes("HOME CONTROL · Sample Home")), JSON.stringify(app.frames.at(-1)));
  assert.ok(app.frames.at(-1).some((text) => text.includes("FOLDERS")));
  app.handlers.press();
  assert.ok(app.frames.at(-1).some((text) => text.includes("Garage")), JSON.stringify(app.frames.at(-1)));
  assert.ok(app.frames.at(-1).some((text) => text.includes("Back to dashboard")));
  assert.ok(app.frames.at(-1).some((text) => text.includes("CROWN: SELECT / PRESS: TOGGLE")));
  assert.ok(app.frames.at(-1).some((text) => text.includes("ON")));
  assert.ok(app.textRuns.at(-1).some((run) => run.value === "→" && run.x === 26 && run.y === 70));
});

test("pressing a folder device toggles immediately, stays in the folder and keeps the selected arrow", async () => {
  const app = harness("clean-folder-view");
  await waitFor(() => app.frames.at(-1)?.some((text) => text.includes("ONLINE")));
  app.handlers.press();
  assert.ok(app.frames.at(-1).some((text) => text.includes("GARAGE")));
  assert.ok(app.textRuns.at(-1).some((run) => run.value === "→" && run.x === 26 && run.y === 70));
  await waitFor(() => app.frames.at(-1)?.includes("CONNECTED"));
  app.handlers.press();
  await waitFor(() => app.requests.some((request) => request.method === "POST" && request.path === "/api/services/switch/turn_off"));
  assert.equal(app.states.find((item) => item.entity_id === "switch.garage").state, "off");
  await waitFor(() => app.frames.at(-1)?.includes("OFF"));
  assert.ok(app.frames.at(-1).some((text) => text.includes("GARAGE")));
  assert.ok(app.frames.at(-1).some((text) => text === "OFF"));
  assert.ok(app.textRuns.at(-1).some((run) => run.value === "→" && run.x === 26 && run.y === 70));
});

test("voice search starts on explicit press, presents navigation matches, and sends no command", async () => {
  let starts = 0, stops = 0;
  const app = harness("folders", { start() { starts++; }, stop() { stops++; } });
  await waitFor(() => app.frames.some((frame) => frame.some((text) => (text.includes("Updated via home") || text.includes("ONLINE")))));
  assert.equal(starts, 0);
  app.handlers.turn(5);
  assert.ok(app.frames.at(-1).some((text) => text.includes("Voice search")));
  app.handlers.press();
  assert.equal(starts, 1);
  app.handlers.listen({ text: "Kitchen", final: false });
  assert.equal(app.frames.at(-1).some((text) => text.includes("Choose a match to open")), false);
  app.handlers.listen({ text: "Kitchen", final: true });
  assert.equal(stops, 1);
  assert.ok(app.frames.at(-1).some((text) => text.includes("Choose a match to open")));
  assert.equal(app.requests.filter((request) => request.method === "POST").length, 0);
  app.handlers.press();
  assert.ok(app.frames.at(-1).some((text) => text.includes("Back to dashboard")));
  assert.equal(app.requests.filter((request) => request.method === "POST").length, 0);
});

test("voice search reports denied, problem and unavailable access", async () => {
  const denied = harness("folders", { start() { throw new Error("denied"); }, stop() {} });
  await waitFor(() => denied.frames.some((frame) => frame.some((text) => (text.includes("Updated via home") || text.includes("ONLINE")))));
  denied.handlers.turn(5); denied.handlers.press();
  assert.ok(denied.frames.at(-1).some((text) => text.includes("Speech unavailable or permission denied")));

  const problem = harness("folders", { start() {}, stop() {} });
  await waitFor(() => problem.frames.some((frame) => frame.some((text) => (text.includes("Updated via home") || text.includes("ONLINE")))));
  problem.handlers.turn(5); problem.handlers.press();
  problem.handlers.listen({ problem: "permission denied" });
  assert.ok(problem.frames.at(-1).some((text) => text.includes("Speech unavailable or permission denied")));

  const unavailable = harness("folders", {});
  await waitFor(() => unavailable.frames.some((frame) => frame.some((text) => (text.includes("Updated via home") || text.includes("ONLINE")))));
  unavailable.handlers.turn(5); unavailable.handlers.press();
  assert.ok(unavailable.frames.at(-1).some((text) => text.includes("Speech search unavailable")));
});

test("Clean Folder View is the default and scrolls through Heating, Alarm, folders, voice and settings", async () => {
  const app = harness("clean-folder-view");
  await waitFor(() => app.frames.some((frame) => frame.some((text) => (text.includes("ONLINE") || text.includes("Updated via home")))));
  assert.equal(JSON.parse(fs.readFileSync(new URL("./manifest.json", import.meta.url), "utf8")).settings.find((field) => field.key === "dashboard").default, "clean-folder-view");
  assert.equal(app.frames.at(-1).some((text) => text.includes("CLEAN FOLDER VIEW")), false);
  assert.ok(app.frames.at(-1).some((text) => (text.includes("Updated via home") || text.includes("ONLINE"))));
  assert.ok(app.frames.at(-1).some((text) => text.includes("19°")));
  assert.equal(app.frames.at(-1).includes("FOLDER"), false);
  assert.ok(app.frames.at(-1).some((text) => text.includes("Garage")));
  assert.ok(app.frames.at(-1).some((text) => text.includes("1 device")));
  assert.equal(app.frames.at(-1).filter((text) => text === "→").length, 1);
  app.handlers.turn(3);
  assert.equal(app.frames.at(-1).filter((text) => text === "→").length, 1);
  assert.ok(app.frames.at(-1).some((text) => text.includes("Heating + AC")));
  assert.ok(app.frames.at(-1).some((text) => text.includes("Hall heating")));
  app.handlers.turn(1);
  assert.ok(app.frames.at(-1).some((text) => text.includes("House alarm")));
  app.handlers.turn(20);
  assert.ok(app.frames.at(-1).some((text) => text.includes("More settings")));
});

test("Folder Wheel centres a larger selection and wraps Crown scrolling", async () => {
  const app = harness("folder-wheel");
  await waitFor(() => app.frames.some((frame) => frame.some((text) => text.includes("ONLINE"))));
  const manifest = JSON.parse(fs.readFileSync(new URL("./manifest.json", import.meta.url), "utf8"));
  const dashboard = manifest.settings.find((field) => field.key === "dashboard");
  assert.ok(dashboard.options.some((option) => option.value === "folder-wheel" && option.label === "Folder Wheel"));
  assert.ok(app.frames.at(-1).includes("FOLDER WHEEL"));
  assert.ok(app.frames.at(-1).includes("CROWN: TURN WHEEL · PRESS: OPEN · ONLINE"));
  assert.ok(app.frames.at(-1).includes("→"));
  assert.equal(app.frames.at(-1).includes("←"), false);
  const centerItem = () => app.textRuns.at(-1).find((run) => run.y === 108 && run.size === 21)?.value;
  const initialCenter = centerItem();
  assert.ok(initialCenter);
  assert.ok(app.textRuns.at(-1).some((run) => run.size < 21 && run.tone === "quiet"));
  const animationStart = app.textRuns.length;
  app.handlers.turn(-1);
  const nextDetail = app.textRuns.at(-1).find((run) => run.x === 266 && run.y === 58)?.value;
  assert.ok(nextDetail);
  assert.equal(centerItem(), initialCenter);
  await waitFor(() => centerItem() === "More settings");
  const animatedLabels = app.textRuns.slice(animationStart).flat().filter((run) => run.size >= 19).map((run) => run.value);
  assert.ok(animatedLabels.includes(initialCenter) && animatedLabels.includes("More settings"));
  const detailFrames = app.textRuns.slice(animationStart).map((runs) => runs.find((run) => run.x === 266 && run.y === 58)?.value).filter(Boolean);
  assert.ok(detailFrames.every((value) => value === nextDetail));
  app.handlers.turn(1);
  await waitFor(() => centerItem() === initialCenter);
  app.handlers.press();
  assert.ok(app.frames.at(-1).some((text) => text.includes("Back to dashboard")));
});

test("Disarm does not ask for a missing app PIN and sends no blank code", async () => {
  const app = harness("quick");
  await waitFor(() => app.frames.some((frame) => frame.some((text) => (text.includes("ONLINE") || text.includes("Updated via home")))));
  app.handlers.turn(1);
  app.handlers.press();
  assert.ok(app.frames.at(-1).some((text) => text.includes("Disarm")));
  app.handlers.press();
  assert.ok(app.frames.at(-1).some((text) => text.includes("CONFIRM ACTION")));
  assert.equal(app.frames.at(-1).some((text) => text.includes("Enter alarm code")), false);
  app.handlers.turn(-1);
  app.handlers.press();
  await waitFor(() => app.requests.some((request) => request.path === "/api/services/alarm_control_panel/alarm_disarm"));
  const request = app.requests.find((item) => item.path === "/api/services/alarm_control_panel/alarm_disarm");
  assert.deepEqual(request.body, { entity_id: "alarm_control_panel.house" });
});

test("Heating hub includes the main boiler and two air conditioners; selecting an HVAC mode stays on that unit", async () => {
  const app = harness("clean-folder-view");
  await waitFor(() => app.frames.some((frame) => frame.some((text) => (text.includes("Updated via home") || text.includes("ONLINE")))));
  await app.handlers.offer("airconEntities");
  assert.equal(app.offers.at(-1).key, "airconEntities");
  assert.deepEqual(app.offers.at(-1).items.map((item) => item.value), ["climate.ac_lounge", "climate.ac_bedroom"]);
  app.handlers.turn(3);
  app.handlers.press();
  assert.ok(app.frames.at(-1).some((text) => text.includes("HEATING + AIR CON")));
  assert.ok(app.frames.at(-1).some((text) => text.includes("Hall heating")));
  assert.ok(app.frames.at(-1).some((text) => text.includes("Lounge air con")));
  assert.ok(app.frames.at(-1).some((text) => text.includes("Bedroom air con")));
  app.handlers.turn(1);
  app.handlers.press();
  assert.ok(app.frames.at(-1).some((text) => text.includes("Set cool")));
  app.handlers.press();
  await waitFor(() => app.states.find((item) => item.entity_id === "climate.ac_lounge").state === "cool");
  assert.ok(app.frames.at(-1).some((text) => text.includes("Set cool")));
  assert.equal(app.frames.at(-1).some((text) => text.includes("CONFIRM ACTION")), false);
  assert.equal(app.states.find((item) => item.entity_id === "climate.ac_lounge").state, "cool");
  assert.ok(app.frames.at(-1).some((text) => text.includes("HOME CONTROL · Sample Home")));
});

test("light assignments keep the user folder instead of falling into Controls", async () => {
  const app = harness("clean-folder-view");
  await waitFor(() => app.frames.some((frame) => frame.some((text) => (text.includes("Updated via home") || text.includes("ONLINE")))));
  app.settingsValues.switchFolders = [{ name: "Lights", items: ["light.kitchen"] }];
  app.handlers.settings();
  await waitFor(() => app.frames.at(-1).some((text) => text.includes("Lights")));
  assert.ok(app.frames.at(-1).some((text) => text.includes("Lights")));
  assert.equal(app.frames.at(-1).some((text) => text.includes("Controls")), false);
});

test("quick dashboard requires confirmation before sending All off", async () => {
  const app = harness("quick");
  await waitFor(() => app.frames.some((frame) => frame.some((text) => (text.includes("Updated via home") || text.includes("ONLINE")))));
  app.handlers.turn(5);
  assert.ok(app.frames.at(-1).some((text) => text.includes("All off")));
  app.handlers.press();
  assert.ok(app.frames.at(-1).some((text) => text.includes("CONFIRM ACTION")));
  assert.equal(app.requests.filter((request) => request.method === "POST").length, 0);
  app.handlers.turn(-1);
  app.handlers.press();
  await waitFor(() => app.requests.filter((request) => request.method === "POST").length === 2);
  assert.deepEqual(app.requests.filter((request) => request.method === "POST").map((request) => request.body.entity_id).sort(), ["switch.garage", "switch.kitchen"]);
});

test("tiles dashboard renders two columns and scrolls beyond the first pair", async () => {
  const app = harness("tiles");
  await waitFor(() => app.frames.some((frame) => frame.some((text) => (text.includes("Updated via home") || text.includes("ONLINE")))));
  assert.ok(app.frames.at(-1).some((text) => text.includes("Garage")));
  assert.ok(app.frames.at(-1).some((text) => text.includes("TILES")));
  app.handlers.turn(2);
  assert.ok(app.frames.at(-1).some((text) => text.includes("House alarm")));
});

test("new dashboard concepts render the custom home name and selectable controls", async () => {
  for (const [mode, marker] of [["clean-folder-view", "HOME CONTROL"], ["at-a-glance", "AT A GLANCE"], ["clean-list", "CLEAN-LIST"]]) {
    const app = harness(mode);
    await waitFor(() => app.frames.some((frame) => frame.some((text) => (text.includes("Updated via home") || text.includes("ONLINE")))));
    if (mode === "clean-folder-view") app.handlers.turn(3);
    const frame = app.frames.at(-1);
    assert.ok(frame.some((text) => text.includes("Sample Home")), JSON.stringify(frame));
    assert.ok(frame.some((text) => text.includes(marker)), JSON.stringify(frame));
    assert.ok(frame.some((text) => text.includes("Heating + AC")), JSON.stringify(frame));
  }
});

test("nested settings and device menus provide working back navigation", async () => {
  const app = harness();
  await waitFor(() => app.frames.some((frame) => frame.some((text) => (text.includes("Updated via home") || text.includes("ONLINE")))));
  app.handlers.turn(7);
  app.handlers.press();
  app.handlers.turn(5);
  assert.ok(app.frames.at(-1).some((text) => text.includes("Back to Home")));
  app.handlers.turn(-3);
  app.handlers.press();
  app.handlers.turn(4);
  assert.ok(app.frames.at(-1).some((text) => text.includes("Back to Settings")));
  app.handlers.press();
  app.handlers.turn(5);
  app.handlers.press();
  assert.ok(app.frames.at(-1).some((text) => text.includes("FOLDERS")));
});

test("Lens offer supplies grouped Home Assistant entities and reports status", async () => {
  const app = harness();
  const message = await app.handlers.offer("entities");
  assert.equal(message, "8 devices found");
  assert.equal(app.offers.length, 1);
  assert.equal(app.offers[0].key, "entities");
  assert.deepEqual(app.offers[0].items.map(({ value, group }) => [value, group]), [
    ["light.kitchen", "Lights"], ["switch.garage", "Switches"], ["switch.kitchen", "Switches"], ["switch.office", "Switches"],
    ["climate.ac_bedroom", "Climate"], ["climate.hall", "Climate"], ["climate.ac_lounge", "Climate"],
    ["alarm_control_panel.house", "Alarms"],
  ]);
  assert.deepEqual(app.statuses.at(-1), { section: "devices", value: { text: "8 devices found", tone: "ok" } });
  assert.ok(app.requests.some((request) => request.path === "/api/states"));
});

test("Lens action tests configured Home Assistant addresses without revealing the token", async () => {
  const app = harness();
  assert.equal(await app.handlers.action("testConnection"), "Home: connected");
  assert.deepEqual(app.statuses.at(-1), { section: "server", value: { text: "1 address connected", tone: "ok" } });
  assert.equal(JSON.stringify(app.statuses).includes(fakeToken), false);
  const rejected = harness();
  rejected.setApiRootStatus(401);
  await assert.rejects(rejected.handlers.action("testConnection"), /Home: token rejected/);
  assert.deepEqual(rejected.statuses.at(-1), { section: "server", value: { text: "Connection failed", tone: "warn" } });
});

test("Lens offer reports missing or unavailable setup clearly", async () => {
  const missing = harness();
  missing.settingsValues.homeAddress = "";
  await assert.rejects(missing.handlers.offer("entities"), /Enter a Home Assistant address/);
  assert.equal(missing.statuses.at(-1).value.tone, "warn");
  const empty = harness();
  empty.states.splice(0);
  assert.equal(await empty.handlers.offer("entities"), "No supported entities found");
  assert.deepEqual(empty.offers[0].items, []);
  assert.deepEqual(empty.statuses.at(-1).value, { text: "No supported entities found", tone: "warn" });
  const denied = harness();
  denied.setFetchFailure(new Error("private address denied"));
  await assert.rejects(denied.handlers.offer("entities"), /Check address, token and network access/);
  assert.equal(denied.statuses.at(-1).value.text, "Check address, token and network access");
  assert.equal(JSON.stringify(denied.statuses).includes("private address"), false);
});

test("RPK contains the secret setting and no credential values", () => {
  const entries = unzip(pack(fileURLToPath(appDir)));
  const manifest = JSON.parse(entries.get("manifest.json").toString("utf8"));
  const source = entries.get("main.js").toString("utf8");
  assert.equal(manifest.package, "local.haz.home-control");
  assert.equal(manifest.version, "0.6.6");
  assert.deepEqual(manifest.permissions, ["iolocal.listen"]);
  assert.ok(manifest.settings.some((field) => field.key === "homeName" && field.kind === "text"));
  assert.deepEqual(manifest.settings.find((field) => field.key === "dashboard").options.map(({ value }) => value), ["folders", "tiles", "quick", "clean-folder-view", "folder-wheel", "at-a-glance", "clean-list"]);
  assert.equal(manifest.settings.find((field) => field.key === "dashboard").default, "clean-folder-view");
  assert.deepEqual(manifest.permissions, ["iolocal.listen"]);
  assert.equal(manifest.settings.find((field) => field.key === "token")?.kind, "secret");
  assert.equal(source.includes(fakeToken), false);
  assert.equal(source.includes("__HOME_CONTROL_TOKEN__"), false);
  assert.ok(source.includes('iolocal.settings.get("token")'));
});
