const screen = document.querySelector("#screen");
const context = screen.getContext("2d");
const tone = { trace: "#53685a", quiet: "#9eaea2", text: "#edf6ef", peak: "#70f2a0" };
const handlers = new Map();
const values = {
  homeAddress: "http://homeassistant.local:8123",
  awayAddress: "",
  token: "preview-fake-token",
  entities: "light.kitchen",
  switchFolders: "switch.kitchen=Kitchen, switch.lounge=Lounge, switch.desk=Office, switch.garden=Outside, switch.hallway=Hallway",
  heatingEntity: "climate.hall",
  alarmEntity: "alarm_control_panel.house",
  alarmCode: "",
  dashboard: "folders",
  every: "15",
};
const states = [
  { entity_id: "switch.kitchen", state: "on", attributes: { friendly_name: "Kitchen plug" } },
  { entity_id: "switch.lounge", state: "off", attributes: { friendly_name: "Lounge lamp" } },
  { entity_id: "switch.desk", state: "on", attributes: { friendly_name: "Desk lamp" } },
  { entity_id: "switch.garden", state: "off", attributes: { friendly_name: "Garden lights" } },
  { entity_id: "switch.hallway", state: "on", attributes: { friendly_name: "Hallway plug" } },
  { entity_id: "light.kitchen", state: "on", attributes: { friendly_name: "Kitchen light" } },
  { entity_id: "climate.hall", state: "heat", attributes: { friendly_name: "Hall heating", hvac_modes: ["off", "heat"], supported_features: 1, current_temperature: 20, temperature: 21, min_temp: 10, max_temp: 30, target_temp_step: 1 } },
  { entity_id: "alarm_control_panel.house", state: "armed_home", attributes: { friendly_name: "House alarm", supported_features: 15 } },
];
const copy = (value) => JSON.parse(JSON.stringify(value));
const reply = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => copy(body) });
const message = document.querySelector("#activity");

function drawText(value, x, y, options = {}) {
  context.fillStyle = tone[options.tone] || tone.text;
  context.font = `500 ${options.size || 19}px ui-sans-serif, system-ui, sans-serif`;
  context.textAlign = options.align || "left";
  context.textBaseline = "middle";
  context.fillText(String(value), x, y);
}

const drawApi = {
  text: drawText,
  line(x1, y1, x2, y2, options = {}) {
    context.strokeStyle = tone[options.tone] || tone.trace;
    context.lineWidth = options.width || 2;
    context.beginPath(); context.moveTo(x1, y1); context.lineTo(x2, y2); context.stroke();
  },
  rect(x, y, width, height, options = {}) {
    context.strokeStyle = tone[options.tone] || tone.trace;
    context.lineWidth = options.width || 2;
    context.strokeRect(x, y, width, height);
  },
  brackets(x, y, width, height, options = {}) {
    context.strokeStyle = tone[options.tone] || tone.peak;
    context.lineWidth = 2;
    const corner = 12;
    context.beginPath();
    for (const [left, top, dx, dy] of [[x, y, 1, 1], [x + width, y, -1, 1], [x, y + height, 1, -1], [x + width, y + height, -1, -1]]) {
      context.moveTo(left, top + dy * corner); context.lineTo(left, top); context.lineTo(left + dx * corner, top);
    }
    context.stroke();
  },
};

window.iolocal = {
  settings: { missing: [], get: (key) => values[key] },
  on(name, handler) { handlers.set(name, handler); },
  draw(work) {
    context.setTransform(2, 0, 0, 2, 0, 0);
    context.fillStyle = "#020403";
    context.fillRect(0, 0, 540, 220);
    work(drawApi);
  },
  async fetch(url, init = {}) {
    const parsed = new URL(url);
    const method = init.method || "GET";
    document.querySelector("#connection").textContent = "DEMO · FAKE HA";
    const stateMatch = /^\/api\/states\/(.+)$/.exec(parsed.pathname);
    if (method === "GET" && stateMatch) {
      const id = decodeURIComponent(stateMatch[1]);
      const item = states.find((entry) => entry.entity_id === id);
      return item ? reply(item) : reply({ message: "missing" }, 404);
    }
    const service = /^\/api\/services\/([^/]+)\/([^/]+)$/.exec(parsed.pathname);
    if (method === "POST" && service) {
      const body = JSON.parse(init.body || "{}");
      const item = states.find((entry) => entry.entity_id === body.entity_id);
      if (!item) return reply({ message: "missing" }, 404);
      const [, domain, action] = service;
      if (action === "turn_on") item.state = "on";
      else if (action === "turn_off") item.state = "off";
      else if (domain === "alarm_control_panel") item.state = action === "alarm_disarm" ? "disarmed" : `armed_${action.slice("alarm_arm_".length)}`;
      else if (domain === "climate" && action === "set_temperature") item.attributes.temperature = body.temperature;
      else if (domain === "climate" && action === "set_hvac_mode") item.state = body.hvac_mode;
      message.textContent = `Fake HA received ${domain}.${action} for ${body.entity_id}.`;
      return reply([]);
    }
    return reply({ message: "not found" }, 404);
  },
};

const modeHelp = {
  folders: "Scrollable folder list. Press a folder to see its controls; Heating and Alarm stay as dedicated items.",
  tiles: "Two-column tiles. Turn the Crown to scroll through folders and pinned controls.",
  quick: "Heating and Alarm stay pinned on the left. Folders and confirmed All off are on the right.",
};
const mode = document.querySelector("#mode");
function updateModeHelp() { document.querySelector("#mode-help").textContent = modeHelp[mode.value]; }
mode.addEventListener("change", () => {
  values.dashboard = mode.value;
  updateModeHelp();
  handlers.get("settings")?.();
});
updateModeHelp();

document.querySelector("#prev").addEventListener("click", () => handlers.get("turn")?.(-1));
document.querySelector("#next").addEventListener("click", () => handlers.get("turn")?.(1));
document.querySelector("#press").addEventListener("click", () => handlers.get("press")?.());
document.querySelector("#reset").addEventListener("click", () => location.reload());
document.querySelector("#save").addEventListener("click", () => {
  const anchor = document.createElement("a");
  anchor.download = `home-control-${values.dashboard}-preview.png`;
  anchor.href = screen.toDataURL("image/png");
  anchor.click();
});
document.addEventListener("keydown", (event) => {
  if (event.target instanceof HTMLSelectElement) return;
  if (event.key === "ArrowDown" || event.key === "ArrowRight") { event.preventDefault(); handlers.get("turn")?.(1); }
  if (event.key === "ArrowUp" || event.key === "ArrowLeft") { event.preventDefault(); handlers.get("turn")?.(-1); }
  if (event.key === "Enter" || event.key === " ") { event.preventDefault(); handlers.get("press")?.(); }
});
