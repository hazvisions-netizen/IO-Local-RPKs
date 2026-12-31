"use strict";

const WIDTH = 540;
const HEIGHT = 220;
const FLOOR = 204;
const STEP_MS = 100;
const GRAVITY = 1.08;
const FLAP = -7.5;
const PIPE_SPEED = 15;
const PIPE_WIDTH = 30;
const GAP = 76;
const S = { page: "title", menu: 0, score: 0, best: 0, birdY: 105, velocity: 0, pipes: [], frame: 0, lastFlapAt: 0, running: false };
let timer;

function saveBest() {
  if (S.score <= S.best) return;
  S.best = S.score;
  void iolocal.storage.set("bestScore", S.best).catch(() => {});
}

function loadBest() {
  void iolocal.storage.get("bestScore").then((value) => {
    const best = Number(value);
    if (Number.isInteger(best) && best >= 0 && best <= 999999) S.best = best;
    draw();
  }).catch(() => {});
}

function addPipe(x = WIDTH + 8) {
  const gapTop = 38 + Math.floor(Math.random() * 76);
  S.pipes.push({ x, gapTop, scored: false });
}

function startGame() {
  S.page = "game";
  S.score = 0;
  S.birdY = 105;
  S.velocity = FLAP;
  S.pipes = [];
  S.frame = 0;
  S.lastFlapAt = 0;
  S.running = true;
  addPipe(360);
  beginLoop();
  draw();
}

function gameOver() {
  S.page = "over";
  S.running = false;
  stopLoop();
  saveBest();
  draw();
}

function tick() {
  if (!S.running || S.page !== "game") return;
  S.frame++;
  S.velocity = Math.min(S.velocity + GRAVITY, 9.6);
  S.birdY += S.velocity;
  if (S.frame % 23 === 0) addPipe();
  for (const pipe of S.pipes) {
    pipe.x -= PIPE_SPEED;
    if (!pipe.scored && pipe.x + PIPE_WIDTH < 92) {
      pipe.scored = true;
      S.score++;
      saveBest();
    }
    const overlapsX = 76 < pipe.x + PIPE_WIDTH && 88 > pipe.x;
    if (overlapsX && (S.birdY - 7 < pipe.gapTop || S.birdY + 7 > pipe.gapTop + GAP)) return gameOver();
  }
  S.pipes = S.pipes.filter((pipe) => pipe.x + PIPE_WIDTH > 0);
  if (S.birdY - 7 < 13 || S.birdY + 7 > FLOOR) return gameOver();
  draw();
}

function drawBird(c, y) {
  c.circle(82, y, 7, { tone: "peak", width: 3 });
  c.line(87, y, 94, y - 2, { tone: "peak", width: 2 });
  c.dot(84, y - 2, 1, { tone: "trace" });
  c.line(78, y + 1, 84, y + 4, { tone: "peak", width: 2 });
}

function draw() {
  iolocal.draw((c) => {
    c.line(0, 12, WIDTH, 12, { tone: "trace", width: 2 });
    if (S.page !== "title" && S.page !== "help") c.line(0, FLOOR, WIDTH, FLOOR, { tone: "text", width: 2 });
    for (const pipe of S.pipes) {
      const bottomY = pipe.gapTop + GAP;
      c.rect(pipe.x, 14, PIPE_WIDTH, pipe.gapTop - 14, { tone: "quiet", width: 3 });
      c.rect(pipe.x - 3, pipe.gapTop - 5, PIPE_WIDTH + 6, 5, { tone: "text", width: 2 });
      c.rect(pipe.x, bottomY, PIPE_WIDTH, FLOOR - bottomY, { tone: "quiet", width: 3 });
      c.rect(pipe.x - 3, bottomY, PIPE_WIDTH + 6, 5, { tone: "text", width: 2 });
    }
    if (S.page === "title") {
      c.text("FLAPPY IO", 270, 53, { size: 22, align: "center", tone: "peak" });
      c.text("A tiny flight through the gaps", 270, 82, { size: 16, align: "center", tone: "quiet" });
      drawBird(c, 115 + Math.sin(Date.now() / 500) * 3);
      c.brackets(180, 137, 180, 30, { tone: S.menu === 0 ? "peak" : "trace" });
      c.text(S.menu === 0 ? ">  PLAY  <" : "    PLAY", 270, 152, { size: 19, align: "center", tone: "text" });
      c.text(S.menu === 1 ? "> HOW TO PLAY <" : "  HOW TO PLAY  ", 270, 176, { size: 16, align: "center", tone: S.menu === 1 ? "peak" : "quiet" });
      c.text(`BEST  ${S.best}`, 270, 195, { size: 16, align: "center", tone: "quiet" });
      c.text("Turn: choose  |  Press: select", 270, 211, { size: 16, align: "center", tone: "quiet" });
      return;
    }
    if (S.page === "help") {
      c.text("HOW TO PLAY", 270, 47, { size: 22, align: "center", tone: "peak" });
      c.text("Turn Crown to flap and stay airborne.", 270, 87, { size: 19, align: "center", tone: "text" });
      c.text("Pass between the pipes to score.", 270, 116, { size: 19, align: "center", tone: "text" });
      c.text("Press to pause and resume during play.", 270, 145, { size: 19, align: "center", tone: "text" });
      c.text("Press to return to the title", 270, 186, { size: 16, align: "center", tone: "quiet" });
      return;
    }
    if (S.page === "game") {
      drawBird(c, S.birdY);
      c.text(String(S.score), 270, 35, { size: 22, align: "center", tone: "peak" });
      c.text(`BEST ${S.best}`, 522, 34, { size: 16, align: "right", tone: "quiet" });
      c.text("TURN TO FLAP  |  PRESS TO PAUSE", 270, 213, { size: 16, align: "center", tone: "quiet" });
      return;
    }
    if (S.page === "paused") {
      drawBird(c, S.birdY);
      c.text("PAUSED", 270, 81, { size: 22, align: "center", tone: "peak" });
      c.text(`SCORE  ${S.score}     BEST  ${S.best}`, 270, 113, { size: 19, align: "center", tone: "text" });
      c.text("PRESS TO RESUME", 270, 166, { size: 16, align: "center", tone: "quiet" });
      return;
    }
    c.text("FLIGHT ENDED", 270, 48, { size: 22, align: "center", tone: "peak" });
    c.text(`SCORE  ${S.score}     BEST  ${S.best}`, 270, 83, { size: 19, align: "center", tone: "text" });
    c.brackets(185, 114, 170, 30, { tone: "peak" });
    c.text("PRESS TO RESTART", 270, 129, { size: 19, align: "center", tone: "text" });
    c.text("Turn Crown to return to title", 270, 174, { size: 16, align: "center", tone: "quiet" });
  });
}

function stopLoop() {
  if (timer !== undefined) {
    clearInterval(timer);
    timer = undefined;
  }
}

function beginLoop() {
  stopLoop();
  timer = setInterval(tick, STEP_MS);
}

iolocal.on("press", () => {
  if (S.page === "title") {
    if (S.menu === 0) return startGame();
    S.page = "help";
    draw();
    return;
  }
  if (S.page === "help") { S.page = "title"; draw(); return; }
  if (S.page === "over") return startGame();
  if (S.page === "paused") { S.page = "game"; S.running = true; beginLoop(); draw(); return; }
  S.running = false;
  S.page = "paused";
  stopLoop();
  draw();
});

iolocal.on("turn", (steps) => {
  if (S.page === "title") {
    S.menu = (S.menu + (steps > 0 ? 1 : -1) + 2) % 2;
    draw();
    return;
  }
  if (S.page === "help") return;
  if (S.page === "over") {
    S.page = "title";
    draw();
    return;
  }
  if (S.page === "game") {
    const now = Date.now();
    const elapsed = now - S.lastFlapAt;
    const chainedFlap = S.lastFlapAt > 0 && elapsed >= 0 && elapsed <= 450;
    S.lastFlapAt = now;
    S.velocity = FLAP - (chainedFlap ? 0.76 : 0);
    draw();
  }
});

iolocal.on("resume", () => {
  if (S.page === "game") { S.running = true; beginLoop(); }
  draw();
});
iolocal.on("pause", () => { S.running = false; stopLoop(); });
iolocal.on("stop", () => { S.running = false; stopLoop(); });

loadBest();
draw();




