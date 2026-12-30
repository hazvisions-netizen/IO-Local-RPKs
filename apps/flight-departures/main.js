"use strict";

const S = { airport: "", flights: [], selected: 0, message: "Setting up departures", busy: false, updatedAt: "" };
let refreshTimer;

function config() {
  const missing = iolocal.settings.missing || [];
  if (missing.length) return { error: `Complete Lens setup: ${missing.join(", ")}` };
  const airport = String(iolocal.settings.get("airport") || "").trim().toUpperCase();
  const apiKey = String(iolocal.settings.get("apiKey") || "").trim();
  const seconds = Number(iolocal.settings.get("refreshSeconds") || 300);
  if (!/^[A-Z]{3}$/.test(airport)) return { error: "Enter a three-letter IATA airport code in Lens setup" };
  if (!apiKey) return { error: "Add an Aviationstack API key in Lens setup" };
  if (!Number.isFinite(seconds) || seconds < 60 || seconds > 600) return { error: "Set refresh between 60 and 600 seconds" };
  if (!iolocal.fetch) return { error: "Allow api.aviationstack.com for this app in Lens" };
  return { airport, apiKey, seconds };
}

function formatTime(value) {
  const raw = String(value || "");
  const match = raw.match(/(?:T| )(\d{2}:\d{2})/);
  return match ? match[1] : /^\d{2}:\d{2}/.test(raw) ? raw.slice(0, 5) : "--:--";
}

function clean(value, fallback = "—") {
  const result = String(value || "").replace(/[\r\n\t]/g, " ").trim();
  return result ? result.slice(0, 30) : fallback;
}

function flightRows(data) {
  if (!Array.isArray(data)) return [];
  return data.filter((flight) => flight && flight.type !== "arrival").map((flight) => {
    const departure = flight.departure || {};
    const arrival = flight.arrival || {};
    const flightNo = flight.flight?.iataNumber || flight.flight?.icaoNumber || flight.flight?.number;
    const destination = arrival.iataCode || arrival.icaoCode || arrival.airport;
    const status = flight.status || flight.flight_status || "Status unavailable";
    const details = [departure.terminal ? `T${departure.terminal}` : "", departure.gate ? `G ${departure.gate}` : ""].filter(Boolean).join("  ");
    return { flight: clean(flightNo, "Flight —"), destination: clean(destination, "Destination —"), time: formatTime(departure.scheduledTime || departure.scheduled), status: clean(status), details };
  }).sort((a, b) => a.time.localeCompare(b.time));
}

function endpoint(settings) {
  const query = new URLSearchParams({ access_key: settings.apiKey, iataCode: settings.airport, type: "departure" });
  return `https://api.aviationstack.com/v1/timetable?${query}`;
}

async function refresh() {
  if (S.busy) return;
  const settings = config();
  if (settings.error) { S.message = settings.error; draw(); return; }
  S.busy = true;
  S.message = `Loading ${settings.airport} departures`;
  draw();
  try {
    const response = await iolocal.fetch(endpoint(settings), { method: "GET", headers: { Accept: "application/json" } });
    let body;
    try { body = await response.json(); } catch { throw new Error("Aviationstack returned unreadable data"); }
    if (!response.ok) {
      const providerMessage = body?.error?.message;
      throw new Error(response.status === 401 || response.status === 403 ? "API key rejected; check Lens setup" : clean(providerMessage, `Aviationstack HTTP ${response.status}`));
    }
    if (body?.error) throw new Error(clean(body.error.message, "Aviationstack request failed"));
    S.flights = flightRows(body?.data);
    S.selected = Math.min(S.selected, Math.max(0, S.flights.length - 1));
    S.updatedAt = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    S.message = S.flights.length ? `${S.flights.length} departures · Updated ${S.updatedAt}` : `No departures returned · Updated ${S.updatedAt}`;
  } catch (error) {
    S.message = String(error?.message || "Could not load departures").slice(0, 58);
  } finally {
    S.busy = false;
    draw();
  }
}

function draw() {
  iolocal.draw((c) => {
    c.text(`${S.airport || "AIRPORT"}  DEPARTURES`, 18, 18, { size: 22, tone: "peak" });
    c.text("FLIGHT", 22, 43, { size: 14, tone: "quiet" });
    c.text("DESTINATION", 146, 43, { size: 14, tone: "quiet" });
    c.text("TIME", 396, 43, { size: 14, tone: "quiet" });
    c.line(18, 55, 522, 55, { tone: "trace" });
    if (!S.flights.length) {
      c.text(S.message.slice(0, 48), 270, 104, { size: 18, align: "center", tone: "text" });
      c.text("Press Crown to refresh", 270, 139, { size: 15, align: "center", tone: "quiet" });
    } else {
      const first = Math.max(0, Math.min(S.selected - 2, S.flights.length - 4));
      const visible = S.flights.slice(first, first + 4);
      visible.forEach((flight, index) => {
        const y = 75 + index * 31;
        const selected = first + index === S.selected;
        if (selected) c.brackets(14, y - 11, 512, 29, { tone: "trace" });
        c.text(flight.flight.slice(0, 13), 24, y, { size: 17, tone: selected ? "text" : "quiet" });
        c.text(flight.destination.slice(0, 23), 146, y, { size: 17, tone: selected ? "text" : "quiet" });
        c.text(flight.time, 406, y, { size: 17, tone: "peak" });
        const status = `${flight.status}${flight.details ? ` · ${flight.details}` : ""}`;
        c.text(status.slice(0, 58), 146, y + 15, { size: 13, tone: selected ? "peak" : "quiet" });
      });
      c.text(`${S.selected + 1}/${S.flights.length} · turn to scroll · press to refresh`, 270, 207, { size: 14, align: "center", tone: "quiet" });
    }
    if (!S.flights.length) c.text(S.message.slice(0, 56), 270, 190, { size: 13, align: "center", tone: "quiet" });
  });
}

function schedule() {
  clearInterval(refreshTimer);
  const settings = config();
  if (!settings.error) refreshTimer = setInterval(refresh, settings.seconds * 1000);
}

iolocal.on("turn", (steps) => {
  if (!S.flights.length) return;
  S.selected = (S.selected + Number(steps || 0) + S.flights.length) % S.flights.length;
  draw();
});
iolocal.on("press", refresh);
iolocal.on("settings", () => { S.flights = []; S.selected = 0; schedule(); refresh(); });
iolocal.on("resume", () => { schedule(); refresh(); });
iolocal.on("stop", () => clearInterval(refreshTimer));

const initial = config();
if (!initial.error) S.airport = initial.airport;
schedule();
refresh();
