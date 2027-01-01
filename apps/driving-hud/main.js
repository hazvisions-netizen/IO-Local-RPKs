"use strict";

const MODES = ["SPEED FIRST", "ROAD PREVIEW", "QUIET GLANCE"];
const S = {
  mode: 0, speedMph: null, limitMph: null, roadName: "", road: [], bend: null,
  roadId: null, fix: null, updatedAt: 0, lastLookupAt: 0, busy: false, message: "Waiting for location",
  preview: false, paused: false, gpsStale: false,
};
let lookupTimer = null, staleTimer = null, compass = null, generation = 0;
function clearRoad() {
  S.road = [];
  S.limitMph = S.bend = null;
  S.roadName = "";
  S.roadId = null;
}
function stop() {
  generation++;
  S.paused = true;
  clearTimeout(lookupTimer);
  clearTimeout(staleTimer);
  S.fix = S.speedMph = compass = null;
  S.gpsStale = false;
  S.busy = false;
  S.lastLookupAt = 0;
  clearRoad();
}

const ROAD_DATA_URL = "https://overpass.atownsend.org.uk/api/interpreter";
const ROAD_REFRESH_MS = 20000;
function config() {
  return {
    preview: iolocal.settings.get("previewMode") === true,
    speedSize: iolocal.settings.get("speedSize") || "small",
    limitSize: iolocal.settings.get("limitSize") || "small",
  };
}

function radians(degrees) { return degrees * Math.PI / 180; }
function bearing(a, b) {
  const p1 = radians(a.latitude), p2 = radians(b.latitude), dl = radians(b.longitude - a.longitude);
  return (Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) * 180 / Math.PI + 360) % 360;
}
function angleDelta(a, b) { return ((b - a + 540) % 360) - 180; }
function geoPoint(point) {
  const latitude = Number(point?.latitude ?? point?.lat), longitude = Number(point?.longitude ?? point?.lon);
  return Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}
function matchRoad(elements, fix, previousId = null, previousName = "") {
  if (!Array.isArray(elements) || !fix) return null;
  const hasCourse = Number.isFinite(fix.course);
  const accuracy = Number.isFinite(fix.accuracy) ? fix.accuracy : 20;
  const maxOffset = Math.max(38, Math.min(68, accuracy * 1.25));
  const scale = 111320 * Math.cos(fix.latitude * Math.PI / 180), candidates = [];
  for (const element of elements) {
    const tags = element?.tags || {}, points = (element?.geometry || []).map(geoPoint).filter(Boolean);
    if (element?.type !== "way" || points.length < 2) continue;
    let best = null;
    for (let i = 1; i < points.length; i++) {
      const a = points[i-1], b = points[i];
      const x=(a.longitude-fix.longitude)*scale, y=(a.latitude-fix.latitude)*111320;
      const dx=(b.longitude-a.longitude)*scale, dy=(b.latitude-a.latitude)*111320;
      const length=Math.hypot(dx,dy);
      if (!length) continue;
      const t=Math.max(0,Math.min(1,-(x*dx+y*dy)/(length*length)));
      const distance=Math.hypot(x+t*dx,y+t*dy);
      if (distance>maxOffset) continue;
      const delta=hasCourse?Math.abs((Math.atan2(dx,dy)*180/Math.PI-fix.course+540)%360-180):0;
      const reverse=hasCourse&&delta>90, error=reverse?180-delta:delta;
      if ((hasCourse && error>75) || (reverse && ["yes","1","true"].includes(String(tags.oneway))) || (hasCourse && !reverse && String(tags.oneway)==="-1")) continue;
      const id=element.id==null?null:String(element.id);
      const roadName=String(tags.name||tags.ref||"");
      const continuity=id&&id===previousId?-16:roadName&&roadName===previousName?-5:0;
      const score=distance+error*.22+continuity;
      if (best && best.score<=score) continue;
      const ahead=reverse?points.slice(0,i).reverse():points.slice(i);
      const direction=reverse?"backward":"forward";
      const speed=hasCourse?(tags[`maxspeed:${direction}`] ?? tags.maxspeed):tags.maxspeed;
      const parsed=/^(\d+)(?:\s*(mph|km\/h))?$/i.exec(String(speed ?? ""));
      const conditional=Object.keys(tags).some(key=>key.startsWith("maxspeed")&&key.includes("conditional"));
      const speedLimitMph=parsed&&!conditional?Math.round(Number(parsed[1])*(parsed[2]?.toLowerCase()==="mph"?1:.621371)):null;
      best={score,roadId:id,speedLimitMph,roadName,road:[
        {latitude:a.latitude+t*(b.latitude-a.latitude),longitude:a.longitude+t*(b.longitude-a.longitude)},...ahead.slice(0,79)
      ]};
    }
    if (best) candidates.push(best);
  }
  candidates.sort((a,b)=>a.score-b.score);
  if (!candidates.length) return null;
  const continuesPrevious=(previousId&&candidates[0].roadId===previousId)||(previousName&&candidates[0].roadName===previousName);
  if (candidates[1]?.score-candidates[0].score<3 && !continuesPrevious) return null;
  return candidates[0];
}
function nearestRoadDistance(road, fix) {
  if (!Array.isArray(road) || road.length<2 || !fix) return Infinity;
  const scale=111320*Math.cos(fix.latitude*Math.PI/180);
  let nearest=Infinity, directionError=Infinity;
  for(let i=1;i<road.length;i++) {
    const a=road[i-1],b=road[i];
    const x=(a.longitude-fix.longitude)*scale,y=(a.latitude-fix.latitude)*111320;
    const dx=(b.longitude-a.longitude)*scale,dy=(b.latitude-a.latitude)*111320;
    const length=dx*dx+dy*dy;
    if(!length)continue;
    const t=Math.max(0,Math.min(1,-(x*dx+y*dy)/length));
    const distance=Math.hypot(x+t*dx,y+t*dy);
    if(distance<nearest) {
      nearest=distance;
      const roadCourse=(Math.atan2(dx,dy)*180/Math.PI+360)%360;
      directionError=Number.isFinite(fix.course)?Math.min(Math.abs(angleDelta(fix.course,roadCourse)),Math.abs(angleDelta(fix.course,(roadCourse+180)%360))):0;
    }
  }
  return {distance:nearest,directionError};
}
function canKeepRoad(fix) {
  if(!S.road.length||!S.updatedAt||Date.now()-S.updatedAt>90000)return false;
  const nearest=nearestRoadDistance(S.road,fix);
  const accuracy=Number.isFinite(fix?.accuracy)?fix.accuracy:20;
  const maxOffset=Math.max(45,Math.min(85,accuracy*1.5));
  return nearest.distance<=maxOffset&&nearest.directionError<=80;
}
function analyseBends(points, course) {
  if (!Array.isArray(points) || points.length < 3 || !Number.isFinite(course)) return null;
  const line = points.map(geoPoint).filter(Boolean);
  if (line.length < 3) return null;
  const headings = [];
  for (let index = 0; index < line.length - 1; index++) headings.push(bearing(line[index], line[index + 1]));
  let start=0, best=181;
  headings.forEach((value,index)=>{
    const delta=Math.abs(angleDelta(course,value));
    if(delta<best){best=delta;start=index;}
  });
  let travelled=0, accumulated=0;
  for(let index=start+1;index<headings.length;index++) {
    const turn=angleDelta(headings[index-1],headings[index]);
    const a=line[index-1],b=line[index];
    travelled+=Math.hypot((b.latitude-a.latitude)*111320,(b.longitude-a.longitude)*111320*Math.cos(radians(a.latitude)));
    accumulated+=turn;
    if(travelled>1000)break;
    if(Math.abs(accumulated)>=35)return {direction:accumulated<0?"LEFT":"RIGHT",distanceM:Math.max(0,Math.round(travelled)),severity:Math.abs(accumulated)>=60?"SHARP":"BEND"};
  }
  return null;
}

function demoSnapshot() {
  const latitude=51.5, longitude=-0.12, radius=6378137, course=2*Math.PI/180;
  const road=[];
  for(let distance=0;distance<=480;distance+=12) {
    const forward=distance;
    const theta=Math.max(0,Math.min(Math.PI/2,(distance-55)/150));
    const lateral=125*(theta-Math.sin(theta));
    const north=forward*Math.cos(course)-lateral*Math.sin(course);
    const east=forward*Math.sin(course)+lateral*Math.cos(course);
    road.push({latitude:latitude+north/radius*180/Math.PI,longitude:longitude+east/(radius*Math.cos(latitude*Math.PI/180))*180/Math.PI});
  }
  return {speedLimitMph:55,roadName:"Synthetic A-road",previewOnly:true,road};
}

function metresAhead(point, fix) {
  const north=(point.latitude-fix.latitude)*111320;
  const east=(point.longitude-fix.longitude)*111320*Math.cos(radians(fix.latitude));
  const course=Number.isFinite(fix.course)?radians(fix.course):0;
  return {forward:north*Math.cos(course)+east*Math.sin(course),lateral:east*Math.cos(course)-north*Math.sin(course)};
}
function projectRoad(fix) {
  const source=S.road.map(point=>metresAhead(point,fix));
  const anchorIndex=source.findIndex(point=>point.forward>=0);
  if(anchorIndex<0)return [];
  let anchorLateral=source[anchorIndex].lateral;
  if(anchorIndex>0&&source[anchorIndex-1].forward<0) {
    const before=source[anchorIndex-1],after=source[anchorIndex];
    const t=-before.forward/(after.forward-before.forward);
    anchorLateral=before.lateral+(after.lateral-before.lateral)*t;
  } else if(anchorIndex+1<source.length) {
    const near=source[anchorIndex],next=source[anchorIndex+1];
    const delta=next.forward-near.forward;
    if(delta>1)anchorLateral=near.lateral-(next.lateral-near.lateral)*near.forward/delta;
  }
  const anchor={forward:0,lateral:anchorLateral,distance:0};
  const travelled=[anchor];
  let previous=anchor;
  let distance=0;
  const path=source.slice(anchorIndex).filter(point=>point.forward<=1200);
  for(const point of path) {
    const segment=Math.hypot(point.forward-previous.forward,point.lateral-previous.lateral);
    if(point.forward>=0&&point.forward<=1200&&segment>0.1) {
      distance+=segment;
      if(Math.abs(point.forward-travelled.at(-1).forward)>3)
        travelled.push({...point,distance});
    }
    previous=point;
    if(travelled.length>=32)break;
  }
  return travelled.map(point=>{
    const y=212-158*point.forward/(point.forward+135);
    const scale=0.34+0.52/(1+point.forward/120);
    const halfWidth=18+58/(1+point.forward/85);
    return {x:270+point.lateral*scale,y,forward:point.forward,distance:point.distance,halfWidth};
  });
}

function drawChevron(c,x,y,size=13) {
  c.line(x-size,y+size*.35,x,y-size*.45,{width:4,tone:"text"});
  c.line(x,y-size*.45,x+size,y+size*.35,{width:4,tone:"text"});
  c.line(x-size*.48,y+size*.2,x,y-size*.6,{width:3,tone:"quiet"});
  c.line(x,y-size*.6,x+size*.48,y+size*.2,{width:3,tone:"quiet"});
}
function drawCarMarker(c,x,y,size=11) {
  c.line(x,y-size,x-size*.72,y+size*.62,{width:3,tone:"text"});
  c.line(x-size*.72,y+size*.62,x+size*.72,y+size*.62,{width:3,tone:"text"});
  c.line(x+size*.72,y+size*.62,x,y-size,{width:3,tone:"text"});
}
function drawLimit(c,cx,cy,r,size,over=false) {
  c.circle(cx,cy,r,{width:over?4:3,tone:over?"peak":"text"});
  const label=limitText();
  c.number(label,cx,cy-size/2,{height:size,align:"center",tone:over?"peak":"text"});
}
function speedHeight(choice, compact=false) {
  const sizes=compact?{small:36,regular:48,large:60}:{small:48,regular:64,large:78};
  return sizes[choice]||sizes.small;
}
function limitMetrics(choice,label,compact=false) {
  const digits=label.length>=3;
  if(compact) {
    const radius={small:24,regular:28,large:33}[choice]||24;
    const height=digits?({small:16,regular:19,large:23}[choice]||16):({small:19,regular:23,large:27}[choice]||19);
    return {radius,height};
  }
  const radius={small:27,regular:32,large:38}[choice]||27;
  const height=digits?({small:18,regular:22,large:27}[choice]||18):({small:22,regular:27,large:32}[choice]||22);
  return {radius,height};
}
function drawManoeuvre(c,x,y,compact=false) {
  if (!S.bend || S.bend.distanceM>1000) return;
  const left=S.bend.direction==="LEFT", d=compact?10:14;
  c.line(x+(left?d:-d),y-5,x,y-5,{width:3,tone:"peak"});
  c.line(x,y-5,x,y+6,{width:3,tone:"peak"});
  c.line(x+(left?d:-d),y-5,x+(left?d*.55:-d*.55),y-10,{width:3,tone:"peak"});
  c.line(x+(left?d:-d),y-5,x+(left?d*.55:-d*.55),y,{width:3,tone:"peak"});
  c.text((S.bend.severity==="SHARP"?"SHARP ":"")+S.bend.direction+" · "+bendDistance(),x+23,y+1,{size:compact?16:19,tone:"peak"});
}
function drawHeader(c) {}
function speedText() { return Number.isFinite(S.speedMph) ? String(Math.max(0, Math.round(S.speedMph))).padStart(2,"0") : "--"; }
function limitText() { return Number.isFinite(S.limitMph) ? String(Math.round(S.limitMph)) : "--"; }
function bendDistance() { return Math.max(0.1,S.bend.distanceM/1609.344).toFixed(1)+" MI"; }
function cardinal(degrees) { return ["N","NE","E","SE","S","SW","W","NW"][Math.round((degrees%360)/45)%8]; }
function drawSpeedCard(c) {
  const height=speedHeight(config().speedSize);
  c.number(speedText(),24,42,{height,tone:"text"});
  c.text("MPH",92,42+height+14,{size:19,align:"center",tone:"quiet"});
  const over=Number.isFinite(S.speedMph)&&Number.isFinite(S.limitMph)&&S.speedMph>S.limitMph;
  const limit=limitMetrics(config().limitSize,limitText());
  drawLimit(c,455,110,limit.radius,limit.height,over);
  c.text(Number.isFinite(S.limitMph)?"LIMIT":"NO LIMIT DATA",455,169,{size:16,align:"center",tone:over?"peak":"quiet"});
  drawManoeuvre(c,252,92);
  if(S.roadName)c.text(S.roadName,252,193,{size:16,align:"center",tone:"quiet"});
}
function drawRoadCard(c) {
  const points=S.fix?.course!=null?projectRoad(S.fix):[];
  c.text(speedText()+" MPH",18,22,{size:16,tone:"text"});
  c.text(Number.isFinite(S.limitMph)?limitText()+" LIMIT":"--",522,22,{size:16,align:"right",tone:"quiet"});
  if(points.length>=3) {
    const centre=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,forward:a.forward+(b.forward-a.forward)*t});
    for(let i=1;i<points.length;i++) {
      const a=points[i-1],b=points[i];
      const wa=a.halfWidth,wb=b.halfWidth;
      c.line(a.x-wa,a.y,b.x-wb,b.y,{width:3,tone:"trace"});
      c.line(a.x+wa,a.y,b.x+wb,b.y,{width:3,tone:"trace"});
      if(i%3===0) {
        const mid=centre(a,b,.5), half=Math.min(.18,10/Math.max(20,Math.hypot(b.x-a.x,b.y-a.y)));
        const from=centre(a,b,.5-half),to=centre(a,b,.5+half);
        c.line(from.x,from.y,to.x,to.y,{width:2,tone:"quiet"});
      }
    }
    const car=points[0];
    drawCarMarker(c,car.x-car.halfWidth*.48,203,11);
  } else c.text(!S.fix?"WAITING FOR GPS":S.fix.course==null?"WAITING FOR HEADING":S.road.length?"ROAD AHEAD NOT AVAILABLE":"ROAD SHAPE UNAVAILABLE",270,155,{size:16,align:"center",tone:"quiet"});
  drawManoeuvre(c,202,48,true);
}
function drawQuietCard(c) {
  const height=speedHeight(config().speedSize,true);
  c.number(speedText(),32,52,{height,tone:"text"});
  c.text("MPH",98,52+height+14,{size:19,align:"center",tone:"quiet"});
  const limit=limitMetrics(config().limitSize,limitText(),true);
  drawLimit(c,456,103,limit.radius,limit.height);
  drawManoeuvre(c,190,166,true);
}
function draw() {
  iolocal.draw(c=>{
    if(S.fix?.poorAccuracy)c.text("GPS SIGNAL WEAK",270,20,{size:16,align:"center",tone:"peak"});
    else if(S.preview&&S.fix?.course!=null)c.text("DEMO · "+cardinal(S.fix.course)+" "+String(Math.round(S.fix.course)%360).padStart(3,"0")+"°",270,18,{size:16,align:"center",tone:"quiet"});
    else if(!S.preview&&S.gpsStale)c.text("WAITING FOR GPS",270,18,{size:16,align:"center",tone:"quiet"});
    else if(!S.preview&&S.fix?.course!=null)c.text(cardinal(S.fix.course)+" "+String(Math.round(S.fix.course)%360).padStart(3,"0")+"° · "+(S.fix.gps?"GPS":"COMPASS"),270,18,{size:16,align:"center",tone:"quiet"});
    else if(!S.preview&&S.fix)c.text("WAITING FOR HEADING",270,18,{size:16,align:"center",tone:"quiet"});
    if(S.mode===0)drawSpeedCard(c);else if(S.mode===1)drawRoadCard(c);else drawQuietCard(c);
  });
}

function parseSnapshot(body) {
  const data = body?.data && !Array.isArray(body.data) ? body.data : body;
  if (!data || typeof data !== "object") throw new Error("Road service returned no snapshot");
  const speedLimit = Number(data.speedLimitMph ?? data.speed_limit_mph);
  S.limitMph = Number.isFinite(speedLimit) && speedLimit > 0 && speedLimit <= 150 ? speedLimit : null;
  S.roadName = String(data.roadName ?? data.road_name ?? "").replace(/[\r\n\t]/g, " ").slice(0, 28);
  S.roadId = data.roadId==null?null:String(data.roadId);
  S.road = (Array.isArray(data.road) ? data.road : Array.isArray(data.geometry) ? data.geometry : []).map(geoPoint).filter(Boolean).slice(0, 80);
  S.bend = Number.isFinite(S.fix?.course)?analyseBends(S.road,S.fix.course):null;
  S.message = data.previewOnly ? "SYNTHETIC PREVIEW DATA" : S.road.length ? "Road data updated" : "Road shape unavailable";
}

async function refreshRoad(force = false) {
  if (!S.fix || S.paused || S.busy) return;
  const settings = config();
  const now = Date.now();
  if (!force && now - S.lastLookupAt < ROAD_REFRESH_MS) return;
  S.lastLookupAt = now;
  if (settings.preview) {
    S.speedMph = 38;
    parseSnapshot(demoSnapshot());
    S.message = "SYNTHETIC PREVIEW DATA";
    draw();
    return;
  }
  const session = generation;
  S.busy = true;
  try {
    if (typeof iolocal.fetch !== "function") throw new Error("Lens network access is unavailable");
    const query = `[out:json][timeout:8];way(around:80,${S.fix.latitude},${S.fix.longitude})["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service|living_street)(_link)?$"];out tags geom;`;
    const response = await iolocal.fetch(ROAD_DATA_URL, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
      body: `data=${encodeURIComponent(query)}`,
    });
    if (!response.ok) throw new Error(`Map data returned HTTP ${response.status}`);
    const body = await response.json();
    if (session !== generation) return;
    const match=matchRoad(body?.elements,S.fix,S.roadId,S.roadName);
    if(match) {
      parseSnapshot(match);
      S.updatedAt=Date.now();
    } else if(canKeepRoad(S.fix)) {
      S.message="Keeping last road match";
    } else {
      clearRoad();
      S.message="Road match unavailable";
    }
  } catch (error) {
    if (session !== generation) return;
    if(canKeepRoad(S.fix)) S.message="Map slow; keeping last road match";
    else { clearRoad(); S.message = String(error?.message || "Map data unavailable").slice(0, 52); }
  } finally { if (session === generation) { S.busy = false; draw(); } }
}

function acceptFix(fix) {
  if (S.paused) return;
  if (fix?.problem) { stop(); S.paused = false; S.message = String(fix.problem).slice(0, 48); draw(); return; }
  if (!Number.isFinite(fix?.latitude) || !Number.isFinite(fix?.longitude)) return;
  S.gpsStale=false;
  const accuracy=Number.isFinite(fix.accuracy)?fix.accuracy:null;
  const poorAccuracy=accuracy!=null&&accuracy>100;
  S.fix = { latitude: fix.latitude, longitude: fix.longitude, course: Number.isFinite(fix.course) && fix.course >= 0 && fix.course < 360 ? fix.course : null, time: Date.now(), accuracy, poorAccuracy };
  S.speedMph = Number.isFinite(fix.speed) && fix.speed >= 0 ? fix.speed * 2.236936 : null;
  if (poorAccuracy) { clearRoad(); S.message="GPS signal accuracy is low"; draw(); return; }
  if (S.preview) { draw(); return; }
  S.fix.gps = S.fix.course != null;
  if (!S.fix.gps && compass && Date.now() - compass.time < 10000) S.fix.course = compass.degrees;
  clearTimeout(lookupTimer);
  clearTimeout(staleTimer);
  lookupTimer = setTimeout(() => {
    if(S.paused)return;
    S.gpsStale=true;
    S.speedMph=null;
    draw();
    staleTimer=setTimeout(()=>{
      if(!S.gpsStale||S.paused)return;
      S.fix=null;
      clearRoad();
      draw();
    },79000);
  }, 11000);
  if ((S.road.length || S.limitMph) && !canKeepRoad(S.fix)) clearRoad();
  if (S.road.length && S.fix.course != null) {
    const ahead = S.road.filter(p => metresAhead(p, S.fix).forward >= 0);
    S.bend=ahead.length?analyseBends([S.fix,...ahead],S.fix.course):null;
  }
  draw();
  void refreshRoad();
}

function requestLocation() {
  stop();
  S.paused = false;
  const session = generation;
  S.preview = config().preview === true;
  if (S.preview) {
    acceptFix({ latitude: 51.50025, longitude: -0.12001, course: 2, speed: 17 });
    void refreshRoad(true);
    return;
  }
  if (typeof iolocal.location?.get !== "function") { S.message = "Location unavailable in this Lens build"; draw(); return; }
  S.message = "Waiting for location permission";
  draw();
  iolocal.location.get().then(fix => { if (session === generation && !S.fix) acceptFix(fix); }).catch((error) => {
    if (session !== generation || S.fix) return;
    S.message = String(error?.message || "Location denied or unavailable").slice(0, 48);
    draw();
  });
}

iolocal.on("location", fix => { if (!S.preview) acceptFix(fix); });
iolocal.on("heading", h => {
  if (S.preview || S.paused) return;
  compass = h?.calibrated && !h.problem && Number.isFinite(h.degrees) && h.degrees >= 0 && h.degrees < 360
    ? { degrees: h.degrees, time: Date.now() } : null;
  if (!S.fix || S.fix.gps) return;
  const previous = S.fix.course;
  S.fix.course = compass?.degrees ?? null;
  if (previous == null && compass) { draw(); void refreshRoad(true); }
  if (S.mode === 1 && previous !== S.fix.course) draw();
});
iolocal.on("turn", (steps) => { S.mode = (S.mode + steps % MODES.length + MODES.length) % MODES.length; draw(); });
iolocal.on("press", () => { S.mode = (S.mode + 1) % MODES.length; draw(); });
iolocal.on("resume", () => { S.paused = false; requestLocation(); });
iolocal.on("pause", stop);
iolocal.on("stop", stop);
iolocal.on("settings", () => { S.lastLookupAt = 0; requestLocation(); });
draw();
requestLocation();
