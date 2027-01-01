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
  iolocal.fetch = async () => ({ok:true,json:async()=>({elements:[]})});
  const screen=vm.runInNewContext(source+"\n;({S,drawSpeedCard,drawRoadCard,drawQuietCard,matchRoad})", { iolocal, URL, Date, Math, Number, String, Array, Set, Promise, setTimeout, clearTimeout });
  return { handlers, frames, iolocal, screen };
}

test("manifest declares sensors, direct no-key OSM road data and the three HUD cards", () => {
  assert.deepEqual(manifest.permissions, ["iolocal.location", "iolocal.heading"]);
  assert.deepEqual(manifest.networkHosts, ["overpass.atownsend.org.uk"]);
  assert.ok(manifest.settings.some((setting) => setting.key === "previewMode" && setting.default === false));
  assert.ok(manifest.settings.some((setting) => setting.key === "speedSize" && setting.kind === "choice"));
  assert.ok(manifest.settings.some((setting) => setting.key === "limitSize" && setting.kind === "choice"));
  assert.equal(manifest.settings.length, 3);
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

test("speed is local GPS data and map lookups use a fixed public OSM endpoint without credentials", () => {
  assert.match(source, /fix\.speed \* 2\.236936/);
  assert.match(source, /https:\/\/overpass\.atownsend\.org\.uk\/api\/interpreter/);
  assert.match(source, /ROAD_REFRESH_MS = 20000/);
  assert.doesNotMatch(source, /serviceToken|serviceAddress|apiEndpoint/);
  assert.doesNotMatch(source, /Authorization:/);
});

test("calibrated heading fills missing course and GPS takes priority", async () => {
  const app = run({previewMode:false});
  const calls = [];
  app.iolocal.fetch = async (url,options) => {
    calls.push([url,options]);
    return {ok:true,json:async()=>({elements:[{type:"way",tags:{highway:"primary",name:"Example Road",maxspeed:"30 mph"},geometry:[{lat:51,lon:-0.001},{lat:51,lon:0},{lat:51,lon:0.001}]}]})};
  };
  const fix = {latitude:51,longitude:0,speed:10,course:null};
  app.handlers.get("location")(fix);
  app.handlers.get("heading")({calibrated:false,degrees:90});
  assert.equal(calls.length,0);
  app.handlers.get("heading")({calibrated:true,degrees:90});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.length,1);
  assert.equal(calls[0][0],"https://overpass.atownsend.org.uk/api/interpreter");
  assert.equal(calls[0][1].method,"POST");
  assert.match(calls[0][1].body,/51%2C0/);
  assert.equal(calls[0][1].headers.Authorization,undefined);
  assert.equal(app.screen.S.limitMph,30);
  assert.equal(app.screen.S.roadName,"Example Road");
  assert.match(app.frames.at(-1).flat().join(" "),/E 090° · COMPASS/);
  app.handlers.get("location")({...fix,course:0});
  app.handlers.get("heading")({calibrated:true,degrees:180});
  assert.match(app.frames.at(-1).flat().join(" "),/N 000° · GPS/);
  app.handlers.get("pause")();
});

test("poor GPS accuracy shows a clear warning and suppresses road data", () => {
  const app=run({previewMode:false});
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
    assert.equal(number[2],455);
    assert.equal(number[3],110-number[4].height/2);
    assert.equal(number[4].align,"center");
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
