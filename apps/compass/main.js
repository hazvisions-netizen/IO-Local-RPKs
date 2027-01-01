"use strict";

const WIDTH = 540;
const S = { heading: null, message: "WAITING FOR COMPASS" };
const CARDINALS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

function direction(degrees) {
  return CARDINALS[Math.round(((degrees % 360) + 360) % 360 / 45) % CARDINALS.length];
}

function draw() {
  iolocal.draw((c) => {
    c.text("COMPASS", 270, 28, { size: 19, align: "center", tone: "quiet" });
    if (S.heading === null) {
      c.circle(270, 112, 65, { tone: "trace", width: 2 });
      c.text("--", 270, 120, { size: 22, align: "center", tone: "peak" });
      c.text(S.message, 270, 190, { size: 16, align: "center", tone: "text" });
      return;
    }

    const cx = 270, cy = 113, radius = 73;
    c.circle(cx, cy, radius, { tone: "trace", width: 2 });
    for (let i = 0; i < 8; i++) {
      const angle = (i * 45 - S.heading) * Math.PI / 180;
      const x = cx + Math.sin(angle) * radius;
      const y = cy - Math.cos(angle) * radius;
      c.text(CARDINALS[i], x, y + 5, { size: i % 2 === 0 ? 16 : 16, align: "center", tone: i === 0 ? "peak" : "text" });
    }
    // Fixed forward crosshair; rotating labels show the direction faced at the top.
    c.line(cx - 22, cy, cx + 22, cy, { tone: "peak", width: 2 });
    c.line(cx, cy - 22, cx, cy + 22, { tone: "peak", width: 2 });
    c.circle(cx, cy, 4, { tone: "peak", width: 2 });
    c.text(`${Math.round(S.heading)}°  ${direction(S.heading)}`, cx, 208, { size: 19, align: "center", tone: "peak" });
  });
}

try {
  iolocal.on("heading", (event) => {
    if (event?.problem || event?.calibrated === false || !Number.isFinite(event?.degrees)) {
      S.heading = null;
      S.message = "CALIBRATE COMPASS";
    } else {
      S.heading = ((event.degrees % 360) + 360) % 360;
      S.message = "";
    }
    draw();
  });
} catch {
  S.heading = null;
  S.message = "ENABLE HEADING IN LENS";
}

iolocal.on("resume", draw);
iolocal.on("pause", draw);
iolocal.on("stop", () => {});
draw();
