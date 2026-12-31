import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";

const manifest = JSON.parse(fs.readFileSync(new URL("./manifest.json", import.meta.url), "utf8"));
const source = fs.readFileSync(new URL("./main.js", import.meta.url), "utf8");

function run(settings = { previewMode: true }) {
  const handlers = new Map(), frames = [];
  const drawing = new Proxy({}, { get: (_, name) => (...args) => frames.at(-1).push([String(name), ...args]) });
  const iolocal = {
    app: { id: manifest.package }, settings: { get: (key) => settings[key], missing: [] },
    on: (name, fn) => handlers.set(name, fn),
    draw: (fn) => { frames.push([]); fn(drawing); },
    location: { get: async () => ({ latitude: 51.50025, longitude: -0.12001, course: 2, speed: 17 }) },
  };
  const screen=vm.runInNewContext(source+"\n;({S,drawSpeedCard,drawRoadCard,drawQuietCard})", { iolocal, URL, Date, Math, Number, String, Array, Set, Promise, setTimeout, clearTimeout });
  return { handlers, frames, iolocal, screen };
}

test("manifest declares location and heading and the three user-selectable HUD cards", () => {
  assert.deepEqual(manifest.permissions, ["iolocal.location", "iolocal.heading"]);
  assert.equal(manifest.networkHosts, undefined);
  assert.ok(manifest.settings.some((setting) => setting.key === "previewMode" && setting.default === false));
  assert.match(source, /SPEED FIRST/);
  assert.match(source, /ROAD PREVIEW/);
  assert.match(source, /QUIET GLANCE/);
});

test("synthetic preview starts with speed and bends, then Crown presses switch all three cards", async () => {
  const app = run();
  await new Promise((resolve) => setTimeout(resolve, 0));
  const text = app.frames.at(-1).flat().join(" ");
  assert.match(text, /number 38/);
  assert.match(text, /38/);
  assert.match(text, /55/);
  assert.match(text, /RIGHT · 0.2 MI/);
  assert.match(text, /Synthetic A-road/);
  app.handlers.get("press")();
  assert.match(app.frames.at(-1).flat().join(" "), /line/);
  app.handlers.get("press")();
  assert.match(app.frames.at(-1).flat().join(" "), /number 38/);
  app.handlers.get("turn")(-1);
  assert.match(app.frames.at(-1).flat().join(" "), /line/);
});

test("speed is taken from GPS and API Anything remains supported", () => {
  assert.match(source, /fix\.speed \* 2\.236936/);
  assert.match(source, /\/v1\/call\//);
  assert.match(source, /Authorization: `Bearer \$\{settings\.token\}`/);
  assert.match(source, /sideOfRoad: "left"/);
  assert.match(source, /settings\.bridge \? 6000 : 30000/);
});

test("calibrated heading fills missing course and GPS takes priority", async () => {
  const app = run({serviceAddress:"https://example.org",serviceToken:"fake"});
  const calls = [];
  app.iolocal.fetch = async (url,options) => {
    calls.push([url,JSON.parse(options.body).args.course]);
    return {ok:true,json:async()=>({road:[],speedLimitMph:30})};
  };
  const fix = {latitude:51,longitude:0,speed:10,course:null};
  app.handlers.get("location")(fix);
  app.handlers.get("heading")({calibrated:false,degrees:90});
  assert.equal(calls.length,0);
  app.handlers.get("heading")({calibrated:true,degrees:90});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,[["https://example.org/road",90]]);
  assert.match(app.frames.at(-1).flat().join(" "),/COMPASS 90/);
  app.handlers.get("location")({...fix,course:0});
  app.handlers.get("heading")({calibrated:true,degrees:180});
  assert.match(app.frames.at(-1).flat().join(" "),/GPS 0/);
  app.handlers.get("pause")();
});

test("poor GPS accuracy shows a clear warning and suppresses road data", () => {
  const app=run({serviceAddress:"https://example.org",serviceToken:"fake"});
  app.handlers.get("location")({latitude:51,longitude:0,course:20,speed:12,accuracy:140});
  const text=app.frames.at(-1).flat().join(" ");
  assert.match(text,/GPS SIGNAL WEAK/);
  assert.match(text,/number --/);
  app.handlers.get("pause")();
});

test("unknown and three digit speed limits stay visible and centred", () => {
  assert.match(source,/Number.isFinite\(S.limitMph\)\?limitText\(\)\+" LIMIT":"--"/);
  assert.match(source,/function limitText\(\).*"--"/);
});

test("speed limit circle centres one, two and three digits and highlights overspeed", () => {
  const app=run();
  for(const limit of [9,55,100]) {
    app.screen.S.limitMph=limit;
    app.screen.S.speedMph=limit+1;
    const commands=[];
    app.screen.drawSpeedCard(new Proxy({}, {get:(_,name)=>(...args)=>commands.push([String(name),...args])}));
    const number=commands.find(([kind,value])=>kind==="number"&&value===String(limit));
    assert.ok(number);
    const size=number[4].height;
    const estimate=Math.ceil(String(limit).length*size*.62);
    assert.ok(Math.abs(number[2]+estimate/2-455)<1);
    assert.equal(number[4].tone,"peak");
  }
});

test("unknown limit has an explicit label and neutral sign tone", () => {
  const app=run();
  app.screen.S.limitMph=null;
  const commands=[];
  app.screen.drawSpeedCard(new Proxy({}, {get:(_,name)=>(...args)=>commands.push([String(name),...args])}));
  assert.ok(commands.some(([kind,value])=>kind==="number"&&value==="--"));
  assert.ok(commands.some(([kind,value])=>kind==="text"&&value==="NO LIMIT DATA"));
  assert.equal(commands.find(([kind])=>kind==="circle")[4].tone,"text");
});

test("speed card handles varying speeds, road names, bend directions and distances", () => {
  const app=run();
  const render=()=>{
    const commands=[];
    app.screen.drawSpeedCard(new Proxy({}, {get:(_,name)=>(...args)=>commands.push([String(name),...args])}));
    return commands;
  };
  for(const speed of [0,8,112]) {
    app.screen.S.speedMph=speed;
    app.screen.S.roadName="A 123";
    app.screen.S.bend={direction:"LEFT",distanceM:450,severity:"SHARP"};
    const commands=render();
    assert.ok(commands.some(([kind,value])=>kind==="number"&&value===String(speed).padStart(2,"0")));
    assert.ok(commands.some(([kind,value])=>kind==="text"&&value==="SHARP LEFT · 0.3 MI"));
    assert.ok(commands.some(([kind,value])=>kind==="text"&&value==="A 123"));
    app.screen.S.bend={direction:"RIGHT",distanceM:950,severity:"BEND"};
    assert.ok(render().some(([kind,value])=>kind==="text"&&value==="RIGHT · 0.6 MI"));
  }
});

test("road card reports missing geometry instead of drawing an invented road", () => {
  const app=run();
  app.screen.S.road=[];
  app.screen.S.fix={latitude:51,longitude:0,course:90};
  const commands=[];
  app.screen.drawRoadCard(new Proxy({}, {get:(_,name)=>(...args)=>commands.push([String(name),...args])}));
  assert.ok(commands.some(([kind,value])=>kind==="text"&&value==="ROAD SHAPE UNAVAILABLE"));
  assert.equal(commands.filter(([kind])=>kind==="line").length,4);
});
