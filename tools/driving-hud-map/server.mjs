import http from "node:http";
import { timingSafeEqual } from "node:crypto";
import { pathToFileURL } from "node:url";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";

const cache = new Map();
async function read(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(4500) });
  if (!response.ok) throw Error("Map source unavailable");
  return response;
}

async function tile(x, y) {
  const key = x + "/" + y;
  const old = cache.get(key);
  if (old?.expires > Date.now()) return old.lines;
  const meta = await (await read("https://tiles.openfreemap.org/planet")).json();
  const url = meta.tiles[0].replace("{z}", 14).replace("{x}", x).replace("{y}", y);
  if (new URL(url).origin !== "https://tiles.openfreemap.org") throw Error("Unknown tile host");
  const layer = new VectorTile(new Pbf(new Uint8Array(await (await read(url)).arrayBuffer()))).layers.transportation;
  const lines = [];
  for (let i = 0; i < (layer?.length || 0); i++) {
    const feature = layer.feature(i);
    if (feature.type !== 2 || !/^(motorway|trunk|primary|secondary|tertiary|minor|service)$/.test(feature.properties.class)) continue;
    const g = feature.toGeoJSON(x,y,14).geometry;
    for (const line of g.type === "LineString" ? [g.coordinates] : g.coordinates)
      lines.push({ tags: feature.properties, points: line.map(([lon,lat]) => ({lat,lon})) });
  }
  if (cache.size >= 12) cache.delete(cache.keys().next().value);
  cache.set(key, { lines, expires: Date.now() + 3600000 });
  return lines;
}

async function osm(lat, lon) {
  if (!process.env.HUD_OVERPASS) return [];
  const data = '[out:json][timeout:4];way(around:45,' + lat + ',' + lon + ')["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|service|living_street)(_link)?$"];out geom;';
  const response = await read(process.env.HUD_OVERPASS, { method:"POST", body:new URLSearchParams({data}) });
  return (await response.json()).elements.map(w => ({tags:w.tags,points:w.geometry}));
}

export function match(lines, lat, lon, course) {
  const scale = 111320 * Math.cos(lat * Math.PI / 180);
  const candidates = [];
  for (const {tags,points} of lines) {
    let best;
    for (let i=1; i<points.length; i++) {
      const a=points[i-1], b=points[i];
      const x=(a.lon-lon)*scale, y=(a.lat-lat)*111320;
      const dx=(b.lon-a.lon)*scale, dy=(b.lat-a.lat)*111320;
      const length=Math.hypot(dx,dy);
      if (!length) continue;
      const t=Math.max(0,Math.min(1,-(x*dx+y*dy)/(length*length)));
      const distance=Math.hypot(x+t*dx,y+t*dy);
      if (distance>22) continue;
      const delta=Math.abs((Math.atan2(dx,dy)*180/Math.PI-course+540)%360-180);
      const reverse=delta>90;
      const error=reverse?180-delta:delta;
      if (error>45 || (reverse && ["yes","1","true"].includes(String(tags.oneway))) || (!reverse && String(tags.oneway)==="-1")) continue;
      const score=distance+error*0.35;
      if (best && best.score<=score) continue;
      const ahead=reverse?points.slice(0,i).reverse():points.slice(i);
      const direction=reverse?"backward":"forward";
      const value=tags["maxspeed:"+direction] ?? tags.maxspeed;
      const m=/^(\d+)(?:\s*(mph|km\/h))?$/i.exec(value);
      const speedLimitMph=m && !Object.keys(tags).some(k=>k.startsWith("maxspeed") && k.includes("conditional"))
        ? Math.round(Number(m[1])*(m[2]?.toLowerCase()==="mph"?1:0.621371)) : null;
      best={score,speedLimitMph,roadName:tags.name || tags.ref || "",road:[
        {lat:a.lat+t*(b.lat-a.lat),lon:a.lon+t*(b.lon-a.lon)},...ahead.slice(0,79)
      ]};
    }
    if (best) candidates.push(best);
  }
  candidates.sort((a,b)=>a.score-b.score);
  if (!candidates.length || candidates[1]?.score-candidates[0].score<3) return null;
  return candidates[0];
}

export async function snapshot({latitude:lat,longitude:lon,course}) {
  if (![lat,lon,course].every(Number.isFinite) || Math.abs(lat)>85 || Math.abs(lon)>180 || course<0 || course>=360) throw Error("Invalid fix");
  const x=Math.floor((lon+180)/360*16384);
  const y=Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*8192);
  const ways=await osm(lat,lon).catch(()=>[]);
  const local=match(ways,lat,lon,course);
  if (local) return local;
  const result=match(await tile(x,y),lat,lon,course);
  return result || {road:[],speedLimitMph:null};
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const token=process.env.HUD_TOKEN;
  if (!token || token.length<24) throw Error("Set HUD_TOKEN to a random secret of at least 24 characters");
  const expected=Buffer.from("Bearer "+token);
  http.createServer(async (req,res)=>{
    const supplied=Buffer.from(req.headers.authorization || "");
    if (req.method!=="POST" || req.url!=="/road" || supplied.length!==expected.length || !timingSafeEqual(supplied,expected))
      return res.writeHead(403).end();
    try {
      let body="";
      for await (const chunk of req) {
        body+=chunk;
        if (body.length>4096) return res.writeHead(413).end();
      }
      const result=await snapshot(JSON.parse(body).args);
      res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"}).end(JSON.stringify(result));
    } catch { res.writeHead(503).end(); }
  }).listen(8787,"127.0.0.1");
}
