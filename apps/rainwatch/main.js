"use strict";

const S = { page: 0, cursor: 0, hourly: [], minutely: [], current: null, place: "RainWatch", updated: 0, message: "Finding your location", busy: false, location: null, locationOverride: false, preview: false, voiceDone: null };
const PAGE_NAMES = ["NOW", "NEXT 60 MIN", "HOURLY"];
let refreshTimer;

function config() {
  return { place: String(iolocal.settings.get("location") || "").trim(), coordinates: String(iolocal.settings.get("coordinates") || "").trim(), minutes: Math.max(10, Math.min(60, Number(iolocal.settings.get("refreshMinutes") || 15))), preview: iolocal.settings.get("previewMode") === true, notice: iolocal.settings.get("rainNotice") === true, lead: Math.max(0, Math.min(30, Number(iolocal.settings.get("noticeLeadMinutes") ?? 10))) };
}
function parseCoordinates(value) {
  const match = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(value);
  if (!match) return null;
  const latitude = Number(match[1]), longitude = Number(match[2]);
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}
async function request(url) {
  const response = await iolocal.fetch(url);
  if (!response.ok) throw new Error(`Weather service ${response.status}`);
  return response.json();
}
async function resolveLocation() {
  const cfg = config(), manual = parseCoordinates(cfg.coordinates);
  if (cfg.preview) return { latitude: 51.507, longitude: -0.128, label: "Synthetic London" };
  if (S.locationOverride && S.location) return S.location;
  if (cfg.coordinates && !manual) throw new Error("Coordinates need latitude,longitude");
  if (manual) return { ...manual, label: "Manual location" };
  if (cfg.place) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cfg.place)}&count=1&language=en&format=json`;
    const data = await request(url), found = data?.results?.[0];
    if (!found) throw new Error("Location not found");
    return { latitude: found.latitude, longitude: found.longitude, label: [found.name, found.admin1, found.country_code].filter(Boolean).join(", ") };
  }
  if (typeof iolocal.location?.get !== "function") throw new Error("Location unavailable; set a place in Lens setup");
  const fix = await iolocal.location.get();
  if (!Number.isFinite(fix?.latitude) || !Number.isFinite(fix?.longitude)) throw new Error("Location fix unavailable");
  return { latitude: fix.latitude, longitude: fix.longitude, label: "Current location" };
}
function rainClass(rate) { return rate >= 4 ? "HEAVY" : rate >= 0.5 ? "MODERATE" : rate > 0 ? "LIGHT" : ""; }
function timeLabel(value) { return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); }
function rainWindow() {
  const now = Date.now(), next = S.minutely.filter(x => new Date(x.time).getTime() >= now - 60000), threshold = 0.1;
  const active = next.findIndex(x => x.rain >= threshold);
  if (active < 0) return { title: "NO RAIN SIGNAL", detail: "Next hour · model estimate" };
  if (active === 0) {
    const stop = next.slice(1).findIndex(x => x.rain < threshold);
    return { title: "RAINING · " + rainClass(next[0].rain * 4), detail: stop < 0 ? "Rain may continue beyond 60 min" : `May ease by ${timeLabel(next[stop + 1].time)}` };
  }
  return { title: `RAIN LIKELY IN ~${active * 15} MIN`, detail: `${rainClass(next[active].rain * 4)} · estimated from forecast` };
}
function schedule() { clearInterval(refreshTimer); refreshTimer = setInterval(() => void loadForecast(), config().minutes * 60000); }
async function loadForecast() {
  if (S.busy) return;
  S.busy = true; S.message = "Updating forecast"; draw();
  try {
    const loc = await resolveLocation();
    if (config().preview) {
      setForecast(loc, { current: { temperature_2m: 14, weather_code: 61, precipitation: 0.2, rain: 0.2 }, minutely_15: { time: [0, 1, 2, 3].map(n => new Date(Date.now() + n * 15 * 60000).toISOString()), precipitation: [0, 0.4, 1.2, 0.3] }, hourly: { time: Array.from({ length: 8 }, (_, n) => new Date(Date.now() + n * 3600000).toISOString()), temperature_2m: [14, 13, 12, 12, 11, 11, 10, 10], precipitation_probability: [40, 70, 85, 45, 20, 10, 5, 5], precipitation: [0.2, 1.2, 2.4, 0.5, 0, 0, 0, 0], weather_code: [61, 63, 63, 61, 3, 3, 1, 0] } });
      return;
    }
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,weather_code,precipitation,rain&hourly=temperature_2m,precipitation_probability,precipitation,rain,weather_code&minutely_15=precipitation&forecast_minutely_15=4&forecast_days=2&timezone=auto`;
    const data = await request(url);
    if (!data?.current || !Array.isArray(data?.hourly?.time)) throw new Error("Weather response incomplete");
    setForecast(loc, data);
  } catch (error) { S.message = String(error?.message || "Forecast unavailable").slice(0, 54); }
  finally { S.busy = false; draw(); }
}
function setForecast(loc, data) {
  S.current = data.current; S.location = loc; S.place = loc.label;
  S.minutely = (data.minutely_15?.time || []).map((time, i) => ({ time, rain: Number(data.minutely_15.precipitation?.[i] || 0) }));
  S.hourly = data.hourly.time.map((time, i) => ({ time, temp: data.hourly.temperature_2m?.[i], probability: data.hourly.precipitation_probability?.[i], rain: data.hourly.precipitation?.[i], code: data.hourly.weather_code?.[i] }));
  S.updated = Date.now(); S.message = "Forecast updated";
  scheduleRainNotice();
}
function cancelRainNotice() {
  if (typeof iolocal.notice?.cancel !== "function") return;
  try { Promise.resolve(iolocal.notice.cancel()).catch(() => {}); } catch {}
}
function scheduleRainNotice() {
  const cfg = config();
  if (!cfg.notice) { cancelRainNotice(); return; }
  if (typeof iolocal.notice?.at !== "function") { S.message = "Rain notices unavailable in this Lens build"; return; }
  const now = Date.now();
  let near;
  if (Number(S.current?.rain ?? S.current?.precipitation) >= 0.1) {
    const dryIndex = S.minutely.findIndex(item => new Date(item.time).getTime() > now && item.rain < 0.1);
    near = dryIndex >= 0 ? S.minutely.slice(dryIndex + 1).find(item => item.rain >= 0.1) : null;
  } else {
    near = S.minutely.find(item => new Date(item.time).getTime() > now && item.rain >= 0.1);
  }
  const later = S.hourly.find(item => new Date(item.time).getTime() > now + 60 * 60000 && Number(item.rain) >= 0.1 && (Number(item.probability) || 0) >= 40);
  const rainAt = near ? new Date(near.time).getTime() : later ? new Date(later.time).getTime() : 0;
  if (!rainAt) { cancelRainNotice(); return; }
  const leadAt = rainAt - cfg.lead * 60000;
  const when = Math.max(now + 60000, leadAt);
  const eta = Math.max(1, Math.round((rainAt - now) / 60000));
  const message = `RainWatch: forecast rain in ~${eta} min. Estimate.`;
  try {
    Promise.resolve(iolocal.notice.at(when, message)).catch(() => { S.message = "Could not schedule rain notice"; draw(); });
  } catch { S.message = "Could not schedule rain notice"; }
}
function weatherName(code) {
  if ([95, 96, 99].includes(code)) return "Thunderstorms";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Snow / wintry";
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "Rain showers";
  if ([45, 48].includes(code)) return "Fog";
  if (code === 0) return "Clear";
  if ([1, 2].includes(code)) return "Partly cloudy";
  if (code === 3) return "Overcast";
  return "Conditions variable";
}
function drawNow(c) {
  c.text(S.place.toUpperCase().slice(0, 32), 18, 52, { size: 18, tone: "peak" });
  if (S.current) {
    c.text(`${Math.round(S.current.temperature_2m)}°`, 20, 111, { size: 58, tone: "peak" });
    c.text(weatherName(S.current.weather_code).toUpperCase(), 165, 67, { size: 18, tone: "text" });
    const rain = rainWindow();
    c.line(165, 79, 522, 79, { tone: "quiet" });
    c.text(rain.title, 165, 108, { size: 22, tone: "peak" });
    c.text(rain.detail.slice(0, 44), 165, 132, { size: 14, tone: "quiet" });
    c.text(`NOW ${rainClass(Number(S.current.rain || S.current.precipitation)) || "DRY"}`, 20, 141, { size: 14, tone: "quiet" });
    c.text("Forecast estimate · not a rain observation", 270, 181, { size: 13, align: "center", tone: "quiet" });
    c.text(S.updated ? `UPDATED ${timeLabel(S.updated)}` : "", 270, 206, { size: 12, align: "center", tone: "quiet" });
  } else {
    c.text(S.message, 270, 104, { size: 18, align: "center", tone: "text" });
    c.text("Set a place in Lens setup or allow location", 270, 134, { size: 14, align: "center", tone: "quiet" });
  }
}
function drawGraph(c) {
  c.text("PRECIPITATION · NEXT 60 MIN", 18, 52, { size: 18, tone: "peak" });
  c.text("MM / 15 MIN", 522, 52, { size: 11, align: "right", tone: "quiet" });
  const values = S.minutely.slice(0, 4), left = 42, top = 68, width = 456, height = 82, max = Math.max(2, ...values.map(x => x.rain));
  c.line(left, top + height, left + width, top + height, { tone: "quiet" });
  c.line(left, top + height / 2, left + width, top + height / 2, { tone: "quiet" });
  values.forEach((item, i) => {
    const x = left + 18 + i * 136, bar = Math.max(item.rain > 0 ? 3 : 1, item.rain / max * height);
    c.line(x, top + height, x, top + height - bar, { tone: item.rain > 0 ? "peak" : "trace" });
    c.text(`${Math.round(item.rain * 10) / 10}`, x, 169, { size: 13, align: "center", tone: "text" });
    c.text(i === 0 ? "NOW" : `+${i * 15}M`, x, 191, { size: 13, align: "center", tone: "quiet" });
  });
  c.text("TURN BACK TO HOME · PRESS CROWN FOR VOICE", 270, 213, { size: 11, align: "center", tone: "quiet" });
}
function drawHourly(c) {
  c.text("HOURLY OUTLOOK", 18, 52, { size: 18, tone: "peak" });
  c.text("TIME       TEMP      RAIN CHANCE     INTENSITY", 18, 72, { size: 13, tone: "quiet" });
  const rows = S.hourly.slice(0, 8), first = Math.max(0, Math.min(S.cursor, rows.length - 4));
  rows.slice(first, first + 5).forEach((item, n) => {
    const index = first + n, y = 96 + n * 21;
    if (index === S.cursor) c.line(16, y + 5, 524, y + 5, { tone: "trace" });
    c.text(timeLabel(item.time), 20, y, { size: 15, tone: index === S.cursor ? "peak" : "text" });
    c.text(`${Math.round(item.temp)}°`, 145, y, { size: 15, tone: "text" });
    c.text(`${Number.isFinite(item.probability) ? `${item.probability}%` : "—"}`, 259, y, { size: 15, tone: "text" });
    c.text(rainClass(Number(item.rain)) || "DRY", 422, y, { size: 14, tone: "quiet" });
  });
  c.text("PRESS CROWN TO GO BACK · TURN TO SCROLL", 270, 211, { size: 11, align: "center", tone: "quiet" });
}
function draw() {
  iolocal.draw(c => {
    c.text("RAINWATCH", 18, 17, { size: 12, tone: "quiet" });
    c.text(PAGE_NAMES[S.page], 522, 17, { size: 12, align: "right", tone: "quiet" });
    if (config().preview) c.text("SYNTHETIC", 270, 17, { size: 11, align: "center", tone: "quiet" });
    c.line(18, 31, 522, 31, { tone: "trace" });
    if (S.page === 0) drawNow(c); else if (S.page === 1) drawGraph(c); else drawHourly(c);
    if (S.message !== "Forecast updated" && S.current) c.text(S.message, 270, 196, { size: 12, align: "center", tone: "quiet" });
  });
}
async function voiceLocation() {
  if (typeof iolocal.listen?.start !== "function" || typeof iolocal.listen?.stop !== "function") { S.message = "Voice search unavailable"; draw(); return; }
  S.message = "Listening for a place"; draw();
  let timer;
  try {
    const transcript = await new Promise((resolve, reject) => {
      S.voiceDone = (error, text) => { S.voiceDone = null; clearTimeout(timer); error ? reject(error) : resolve(text); };
      timer = setTimeout(() => S.voiceDone?.(new Error("Voice search timed out")), 18000);
      Promise.resolve(iolocal.listen.start()).catch(error => S.voiceDone?.(error));
    });
    const text = String(transcript || "").trim();
    if (!text) throw new Error("No place heard");
    S.message = `Searching ${text.slice(0, 24)}`;
    const data = await request(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(text)}&count=1&language=en&format=json`), found = data?.results?.[0];
    if (!found) throw new Error("Location not found");
    S.location = { latitude: found.latitude, longitude: found.longitude, label: [found.name, found.admin1, found.country_code].filter(Boolean).join(", ") };
    S.locationOverride = true;
    await loadForecastAt(S.location);
  } catch (error) { S.message = String(error?.message || "Voice search failed").slice(0, 48); draw(); }
  finally { S.voiceDone = null; try { await iolocal.listen.stop(); } catch {} }
}
async function loadForecastAt(loc) {
  S.busy = false;
  // Reuse settings resolution by storing the chosen coordinates only in memory for this session.
  S.location = loc; S.place = loc.label;
  try {
    S.busy = true;
    const data = await request(`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,weather_code,precipitation,rain&hourly=temperature_2m,precipitation_probability,precipitation,rain,weather_code&minutely_15=precipitation&forecast_minutely_15=4&forecast_days=2&timezone=auto`);
    setForecast(loc, data);
  } catch (error) { S.message = String(error?.message || "Forecast unavailable").slice(0, 50); }
  finally { S.busy = false; draw(); }
}
iolocal.on("listen", event => { if (S.voiceDone) event?.problem ? S.voiceDone(new Error(String(event.problem))) : S.voiceDone(null, event?.text || ""); });
iolocal.on("turn", steps => {
  const delta = Math.sign(Number(steps?.delta ?? steps ?? 0));
  if (S.page === 2) S.cursor = Math.max(0, Math.min(Math.min(7, S.hourly.length - 1), S.cursor + delta));
  else S.page = (S.page + delta + PAGE_NAMES.length) % PAGE_NAMES.length;
  draw();
});
iolocal.on("press", () => {
  if (S.page === 0) { void loadForecast(); return; }
  if (S.page === 1) { void voiceLocation(); return; }
  S.page = 0; S.cursor = 0; draw();
});
iolocal.on("settings", () => { S.locationOverride = false; if (!config().notice) cancelRainNotice(); schedule(); void loadForecast(); });
iolocal.on("resume", () => { schedule(); void loadForecast(); });
iolocal.on("stop", () => { clearInterval(refreshTimer); if (S.voiceDone) { S.voiceDone(new Error("Voice search stopped")); try { iolocal.listen.stop(); } catch {} } });
S.preview = false;
schedule(); draw(); void loadForecast();
