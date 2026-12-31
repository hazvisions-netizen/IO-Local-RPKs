import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";

const source = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");
function harness(best = 0) {
  const handlers = {}, frames = [], stored = [], timers = [];
  const iolocal = {
    storage: { get: async (key) => { stored.push(["get", key]); return best; }, set: async (key, value) => stored.push(["set", key, value]) },
    on(name, handler) { handlers[name] = handler; },
    draw(work) {
      const commands = [];
      const c = Object.fromEntries(["text", "line", "rect", "circle", "dot", "brackets"].map((name) => [name, (...args) => commands.push([name, ...args])]));
      work(c); frames.push(commands);
    },
  };
  vm.runInNewContext(source, {
    iolocal,
    setInterval: (callback, delay) => { timers.push({ callback, delay, active: true }); return timers.length; },
    clearInterval(id) { if (timers[id - 1]) timers[id - 1].active = false; },
    Math: Object.assign(Object.create(Math), { random: () => 0.5 }), Date,
    JSON, Object, String, Number, Set, Map, Array, Boolean, RegExp, Error,
  });
  return { handlers, frames, stored, timers };
}

const hasText = (app, text) => app.frames.at(-1).some((command) => command[0] === "text" && command[1] === text);

test("title loads saved best, Crown opens How to Play, and press starts Play", async () => {
  const app = harness(7);
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(hasText(app, "FLAPPY IO"));
  assert.ok(hasText(app, "BEST  7"));
  assert.deepEqual(app.stored[0], ["get", "bestScore"]);
  app.handlers.turn(1);
  app.handlers.press();
  assert.ok(hasText(app, "HOW TO PLAY"));
  app.handlers.press();
  app.handlers.turn(-1);
  app.handlers.press();
  assert.equal(app.timers[0].delay, 100);
  assert.ok(hasText(app, "0"));
});

test("glasses button pauses/resumes and Crown flap leaves gameplay active", () => {
  const app = harness();
  app.handlers.press();
  app.handlers.press();
  assert.ok(hasText(app, "PAUSED"));
  app.handlers.press();
  assert.ok(hasText(app, "TURN TO FLAP  |  PRESS TO PAUSE"));
  app.handlers.turn(1);
  assert.ok(hasText(app, "TURN TO FLAP  |  PRESS TO PAUSE"));
  assert.equal(app.timers[0].active, false);
  app.timers[1].callback();
  assert.ok(app.frames.length >= 6);
});

test("Crown flap gives a stronger vertical response", () => {
  const app = harness();
  app.handlers.press();
  app.handlers.turn(1);
  app.timers[0].callback();
  app.timers[0].callback();
  const bird = app.frames.at(-1).find((command) => command[0] === "circle");
  assert.ok(bird[2] < 101, `expected a stronger jump, got y=${bird[2]}`);
});

test("two quick flaps rise slightly higher than one flap", () => {
  const single = harness();
  single.handlers.press();
  single.handlers.turn(1);
  single.timers[0].callback();
  single.timers[0].callback();
  const singleY = single.frames.at(-1).find((command) => command[0] === "circle")[2];

  const double = harness();
  double.handlers.press();
  double.handlers.turn(1);
  double.handlers.turn(1);
  double.timers[0].callback();
  double.timers[0].callback();
  const doubleY = double.frames.at(-1).find((command) => command[0] === "circle")[2];
  assert.ok(doubleY < singleY - 0.4, `expected chained flap to rise higher (${singleY} -> ${doubleY})`);
});

test("idle screens do not run the game timer", () => {
  const app = harness();
  assert.equal(app.timers.length, 0);
  app.handlers.press();
  assert.equal(app.timers.length, 1);
  assert.equal(app.timers[0].active, true);
  app.handlers.press();
  assert.equal(app.timers[0].active, false);
  app.handlers.press();
  assert.equal(app.timers[1].active, true);
});

test("game updates at 10 FPS and moves pipes at the same speed", () => {
  const app = harness();
  app.handlers.press();
  assert.equal(app.timers[0].delay, 100);
  app.timers[0].callback();
  const pipe = app.frames.at(-1).find((command) => command[0] === "rect");
  assert.equal(pipe[1], 345);
});

test("bird builds downward speed during a fall", () => {
  const app = harness();
  app.handlers.press();
  for (let i = 0; i < 15; i++) app.timers[0].callback();
  const bird = app.frames.at(-1).find((command) => command[0] === "circle");
  assert.ok(bird[2] > 112, `expected a quick fall, got y=${bird[2]}`);
});

test("collision enters game over and Crown returns to title", () => {
  const app = harness();
  app.handlers.press();
  for (let i = 0; i < 100; i++) app.timers[0].callback();
  assert.ok(hasText(app, "FLIGHT ENDED"));
  app.handlers.turn(1);
  assert.ok(hasText(app, "FLAPPY IO"));
  app.handlers.press();
  assert.ok(hasText(app, "0"));
});
