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
    setInterval: (callback, delay) => { timers.push({ callback, delay }); return timers.length; },
    clearInterval() {},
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
  app.timers[0].callback();
  assert.ok(app.frames.length >= 6);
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
