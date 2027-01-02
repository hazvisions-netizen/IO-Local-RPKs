"use strict";

// Compact bright-star catalogue. Coordinates are J2000 equatorial (degrees).
const STARS = [
  ["Sirius","CMa",101.287,-16.716,-1.46], ["Canopus","Car",95.988,-52.696,-0.74], ["Arcturus","Boo",213.915,19.182,-0.05],
  ["Vega","Lyr",279.235,38.784,0.03], ["Capella","Aur",79.172,45.998,0.08], ["Rigel","Ori",78.634,-8.202,0.13],
  ["Procyon","CMi",114.825,5.225,0.34], ["Betelgeuse","Ori",88.793,7.407,0.42], ["Altair","Aql",297.696,8.868,0.77],
  ["Aldebaran","Tau",68.980,16.509,0.85], ["Spica","Vir",201.298,-11.161,0.98], ["Antares","Sco",247.352,-26.432,1.06],
  ["Pollux","Gem",116.329,28.026,1.14], ["Fomalhaut","PsA",344.413,-29.622,1.16], ["Deneb","Cyg",310.358,45.280,1.25],
  ["Regulus","Leo",152.093,11.967,1.35], ["Polaris","UMi",37.955,89.264,1.98], ["Alnilam","Ori",84.053,-1.202,1.69],
  ["Alnitak","Ori",85.190,-1.943,1.77], ["Mintaka","Ori",83.002,-0.299,2.23], ["Bellatrix","Ori",81.283,6.350,1.64],
  ["Saiph","Ori",86.939,-9.670,2.06], ["Dubhe","UMa",165.932,61.751,1.79], ["Merak","UMa",165.460,56.382,2.37],
  ["Alkaid","UMa",206.885,49.313,1.86], ["Mizar","UMa",200.981,54.926,2.23], ["Alpheratz","And",2.097,29.091,2.06],
  ["Mirach","And",17.433,35.621,2.05], ["Almach","And",30.974,42.330,2.10], ["Polaris","UMi",37.955,89.264,1.98]
].filter((star, i, all) => all.findIndex(x => x[0] === star[0]) === i);
const LINES = [["Betelgeuse","Bellatrix"],["Bellatrix","Mintaka"],["Mintaka","Alnilam"],["Alnilam","Alnitak"],["Alnitak","Saiph"],["Saiph","Rigel"],["Rigel","Betelgeuse"],["Dubhe","Merak"],["Merak","Mizar"],["Mizar","Alkaid"],["Alpheratz","Mirach"],["Mirach","Almach"]];
const OBJECTS = [
  {name:"Moon",type:"Moon",ra:0,dec:0,mag:-12.7,desc:"Earth's natural satellite"},
  {name:"Venus",type:"Planet",ra:0,dec:0,mag:-4.0,desc:"Bright inner planet"}, {name:"Mars",type:"Planet",ra:0,dec:0,mag:1.0,desc:"The red planet"},
  {name:"Jupiter",type:"Planet",ra:0,dec:0,mag:-2.0,desc:"Largest planet"}, {name:"Saturn",type:"Planet",ra:0,dec:0,mag:1.0,desc:"Ringed gas giant"}, {name:"Neptune",type:"Planet",ra:0,dec:0,mag:7.8,desc:"Distant ice giant - not visible to the naked eye"},
  ...STARS.filter(s=>["Polaris","Sirius","Vega","Betelgeuse","Rigel","Arcturus","Capella","Altair"].includes(s[0])).map(s=>({name:s[0],type:"Star",constellation:s[1],ra:s[2],dec:s[3],mag:s[4],desc:`Bright star in ${s[1]}`})),
  {name:"Orion",type:"Constellation",ra:83.8,dec:0,mag:null,desc:"Hunter constellation"}, {name:"Andromeda Galaxy",type:"Galaxy",ra:10.68,dec:41.27,mag:3.4,desc:"Nearest large spiral galaxy"},
  {name:"Pleiades",type:"Open cluster",ra:56.75,dec:24.12,mag:1.6,desc:"Seven Sisters star cluster"}
];
const RAD = Math.PI / 180, DEG = 180 / Math.PI;
const HEADING_DEADBAND_DEG = 5, GYRO_RATE_DEADBAND_DPS = 2, GYRO_SMOOTHING = 0.5;
const S = {page:"calibrate", index:0, menu:0, target:"", lat:null, lon:null, locationReady:false, preview:false, locationSource:"NONE", heading:null, trueNorth:null, elevation:0, yaw:0, pitch:0, filteredGx:0, filteredGz:0, motionSign:null, calibrated:false, motion:false, message:"", objects:[], lastCalc:0, lastDraw:0, listening:false, voiceMessage:""};
let voiceTimeout=null;

function wrap360(v){return ((v%360)+360)%360;}
function wrap180(v){return ((v+540)%360)-180;}
function julianDate(date){return date.getTime()/86400000+2440587.5;}
function lst(date,lon){const d=julianDate(date)-2451545;return wrap360(280.46061837+360.98564736629*d+lon);}
function equatorialToHorizontal(ra,dec,lat,lon,date){
  const H=wrap180(lst(date,lon)-ra)*RAD, d=dec*RAD, p=lat*RAD;
  const alt=Math.asin(Math.sin(p)*Math.sin(d)+Math.cos(p)*Math.cos(d)*Math.cos(H));
  const az=wrap360(Math.atan2(-Math.sin(H)*Math.cos(d),Math.sin(d)*Math.cos(p)-Math.cos(d)*Math.sin(p)*Math.cos(H))*DEG);
  return {alt:alt*DEG,az};
}
function sunEclipticLongitude(date){const n=julianDate(date)-2451545,L=wrap360(280.460+0.9856474*n),g=wrap360(357.528+0.9856003*n)*RAD;return wrap360(L+1.915*Math.sin(g)+0.020*Math.sin(2*g));}
function sunEquatorial(date){const lambda=sunEclipticLongitude(date)*RAD,eps=23.439*RAD;return {ra:wrap360(Math.atan2(Math.cos(eps)*Math.sin(lambda),Math.cos(lambda))*DEG),dec:Math.asin(Math.sin(eps)*Math.sin(lambda))*DEG};}
function moonPosition(date){
  const d=julianDate(date)-2451543.5,N=(125.1228-0.0529538083*d)*RAD,i=5.1454*RAD,w=(318.0634+0.1643573223*d)*RAD,e=0.0549,M=(115.3654+13.0649929509*d)*RAD;
  let E=M+e*Math.sin(M)*(1+e*Math.cos(M)); for(let k=0;k<3;k++) E-= (E-e*Math.sin(E)-M)/(1-e*Math.cos(E));
  const xv=60.2666*(Math.cos(E)-e),yv=60.2666*Math.sqrt(1-e*e)*Math.sin(E),v=Math.atan2(yv,xv),r=Math.hypot(xv,yv);
  const x=r*(Math.cos(N)*Math.cos(v+w)-Math.sin(N)*Math.sin(v+w)*Math.cos(i));
  const y=r*(Math.sin(N)*Math.cos(v+w)+Math.cos(N)*Math.sin(v+w)*Math.cos(i));
  const z=r*Math.sin(v+w)*Math.sin(i), lon=wrap360(Math.atan2(y,x)*DEG), lat=Math.atan2(z,Math.hypot(x,y));
  const sun=sunEquatorial(date), eps=23.439*RAD, lambda=lon*RAD;
  const ra=wrap360(Math.atan2(Math.sin(lambda)*Math.cos(eps)-Math.tan(lat)*Math.sin(eps),Math.cos(lambda))*DEG);
  const dec=Math.asin(Math.sin(lat)*Math.cos(eps)+Math.cos(lat)*Math.sin(eps)*Math.sin(lambda))*DEG;
  return {ra,dec,phase:(1-Math.cos(wrap180(ra-sun.ra)*RAD))/2};
}
function planetEquatorial(name,date){
  if(name==="Moon"){const p=moonPosition(date);return {ra:p.ra,dec:p.dec,phase:p.phase};}
  // Low-precision J2000 orbital elements. Subtract Earth's heliocentric vector
  // before converting to equatorial coordinates to obtain geocentric positions.
  const days=julianDate(date)-2451543.5, el={
    Venus:[76.6799,2.46590e-5,3.3946,2.75e-8,.723330,.006773,-1.302e-9,54.8910,1.38374e-5,48.0052,1.6021302244],
    Mars:[49.5574,2.11081e-5,1.8497,-1.78e-8,1.523688,.093405,2.516e-9,286.5016,2.92961e-5,18.6021,.5240207766],
    Jupiter:[100.4542,2.76854e-5,1.3030,-1.557e-7,5.20256,.048498,4.469e-9,273.8777,1.64505e-5,19.8950,.0830853001],
    Saturn:[113.6634,2.38980e-5,2.4886,-1.081e-7,9.55475,.055546,-9.499e-9,339.3939,2.97661e-5,316.9670,.0334442282],
    Neptune:[131.7806,3.0173e-5,1.7700,-2.55e-7,30.110387,.009456,0,272.8461,-6.027e-6,260.2471,.005995147]
  }[name];
  const [n0,nd,i0,id,a,e0,ed,w0,wd,m0,md]=el,N=(n0+nd*days)*RAD,i=(i0+id*days)*RAD,w=(w0+wd*days)*RAD,e=e0+ed*days,M=wrap360(m0+md*days)*RAD;let E=M+e*Math.sin(M)*(1+e*Math.cos(M));for(let k=0;k<4;k++)E-=(E-e*Math.sin(E)-M)/(1-e*Math.cos(E));
  const xv=a*(Math.cos(E)-e),yv=a*Math.sqrt(1-e*e)*Math.sin(E),v=Math.atan2(yv,xv),r=Math.hypot(xv,yv),x=r*(Math.cos(N)*Math.cos(v+w)-Math.sin(N)*Math.sin(v+w)*Math.cos(i)),y=r*(Math.sin(N)*Math.cos(v+w)+Math.cos(N)*Math.sin(v+w)*Math.cos(i)),z=r*Math.sin(v+w)*Math.sin(i);
  const sunLon=sunEclipticLongitude(date)*RAD,xGeo=x+Math.cos(sunLon),yGeo=y+Math.sin(sunLon),lon=wrap360(Math.atan2(yGeo,xGeo)*DEG),lat=Math.atan2(z,Math.hypot(xGeo,yGeo)),eps=23.439*RAD,lambda=lon*RAD;
  const ra=wrap360(Math.atan2(Math.sin(lambda)*Math.cos(eps)-Math.tan(lat)*Math.sin(eps),Math.cos(lambda))*DEG),dec=Math.asin(Math.sin(lat)*Math.cos(eps)+Math.cos(lat)*Math.sin(eps)*Math.sin(lambda))*DEG;
  return {ra,dec,phase:null};
}
function calculateObjects(date=new Date()){
  const out=STARS.map(([name,constellation,ra,dec,mag])=>({name,type:"Star",constellation,desc:`Bright star in ${constellation}`,ra,dec,mag,...equatorialToHorizontal(ra,dec,S.lat,S.lon,date)}));
  for(const name of ["Moon","Venus","Mars","Jupiter","Saturn","Neptune"]){const p=planetEquatorial(name,date);out.push({name,type:name==="Moon"?"Moon":"Planet",desc:name==="Moon"?"Earth's natural satellite":name==="Venus"?"Bright inner planet":name==="Mars"?"The red planet":name==="Jupiter"?"Largest planet":name==="Saturn"?"Ringed gas giant":"Distant ice giant - not visible to the naked eye",ra:p.ra,dec:p.dec,mag:name==="Moon"?-12.7:name==="Neptune"?7.8:null,phase:p.phase,...equatorialToHorizontal(p.ra,p.dec,S.lat,S.lon,date)});}
  for(const [name,type,ra,dec,mag] of [["Orion","Constellation",83.8,0,null],["Andromeda Galaxy","Galaxy",10.68,41.27,3.4],["Pleiades","Open cluster",56.75,24.12,1.6]]) out.push({name,type,ra,dec,mag,...equatorialToHorizontal(ra,dec,S.lat,S.lon,date)});
  return out;
}
function targetObject(){return S.objects.find(o=>o.name===S.target)||null;}
function effectiveHeading(){if(S.heading===null)return 0;const correction=Number(iolocal.settings.get("headingCorrection"))||0,reversed=iolocal.settings.get("headingDirection")==="reversed";return wrap360(S.heading+correction+(reversed?180:0));}
function relative(o){const az=wrap180(o.az-effectiveHeading()-S.yaw), horizonCorrection=Number(iolocal.settings.get("horizonCorrection"))||0,alt=o.alt-S.elevation-S.pitch-horizonCorrection;return {az,alt,dist:Math.hypot(az,alt)};}
function updateSky(force=false){const now=Date.now(),interval=Math.max(100,Math.min(1000,Number(iolocal.settings.get("updateMs"))||250));if(S.locationReady&&(force||now-S.lastCalc>60000)){S.objects=calculateObjects(new Date(now));S.lastCalc=now;}if(force||now-S.lastDraw>=interval){S.lastDraw=now;draw();}}
function requestLocation(){const preview=iolocal.settings.get("previewMode")===true,automatic=iolocal.settings.get("automaticLocation")!==false,rawLat=iolocal.settings.get("latitude"),rawLon=iolocal.settings.get("longitude"),lat=rawLat===null||rawLat===undefined||rawLat===""?NaN:Number(rawLat),lon=rawLon===null||rawLon===undefined||rawLon===""?NaN:Number(rawLon),manualValid=Number.isFinite(lat)&&Math.abs(lat)<=90&&Number.isFinite(lon)&&Math.abs(lon)<=180;S.preview=preview;S.lat=preview?51.5:manualValid?lat:null;S.lon=preview?0:manualValid?lon:null;S.locationReady=preview||manualValid;S.locationSource=preview?"SYNTH":manualValid?"MANUAL":"NONE";if(preview){S.heading=0;S.elevation=20;S.message="";updateSky(true);return;}if(automatic&&typeof iolocal.location?.get==="function"){S.message="Getting location";draw();iolocal.location.get().then(f=>{if(Number.isFinite(f?.latitude)&&Number.isFinite(f?.longitude)){S.lat=f.latitude;S.lon=f.longitude;S.locationReady=true;S.locationSource="GPS";S.message="";}else S.message=manualValid?"Manual location in use":"Set manual coordinates in Lens setup";updateSky(true);}).catch(()=>{S.message=manualValid?"Location denied - manual coordinates":"Location denied - set manual coordinates";updateSky(true);});}else if(!manualValid)S.message="Set manual coordinates in Lens setup";else S.message="";updateSky(true);}
function starScreenPoint(o){const r=relative(o), fov=34, x=270+(r.az/fov)*270, y=110-(r.alt/fov)*110;return {x,y,visible:Math.abs(r.az)<fov&&Math.abs(r.alt)<fov};}
function text(d,t,x,y,size=16,align="left",tone="text"){const fontSize=size<=16?16:size<=19?19:22;d.text(t,x,y,{size:fontSize,align,tone});}
function base(d,title){d.rect(0,0,540,220,{tone:"trace",width:2});text(d,"STAR FINDER",12,20,12);text(d,title,528,20,12,"right");d.line(10,28,530,28,{tone:"trace",width:2});}
function directionName(degrees){return ["N","NE","E","SE","S","SW","W","NW"][Math.round(wrap360(degrees)/45)%8];}
function drawCalibrate(d){base(d,"SET FORWARD");text(d,"LOOK STRAIGHT AHEAD",270,68,22,"center","peak");text(d,"KEEP YOUR HEAD LEVEL",270,98,19,"center");const direction=String(iolocal.settings.get("headingDirection")||"normal")==="reversed"?"REVERSED":"NORMAL",north=S.trueNorth===true?" TRUE":S.trueNorth===false?" MAG":"",gyro=iolocal.settings.get("invertHeadMotion")===false?"RAW":"INVERTED";text(d,S.heading===null?"WAITING FOR COMPASS":`COMPASS ${Math.round(effectiveHeading())} ${directionName(effectiveHeading())}${north}`,270,137,16,"center",S.heading===null?"quiet":"text");text(d,`HEAD ${direction} · GYRO ${gyro}`,270,165,16,"center");text(d,"PRESS CROWN TO SET FORWARD",270,204,16,"center","peak");}
function drawSky(d){base(d,"LIVE SKY");if(!S.locationReady){text(d,"LOCATION NEEDED",270,94,19,"center","peak");text(d,"Allow location or enter coordinates",270,124,16,"center");if(S.message)text(d,S.message,270,155,16,"center","quiet");text(d,"CROWN: FIND · PRESS: OPEN",270,199,16,"center");return;}if(!S.preview&&S.heading===null){text(d,"CALIBRATE COMPASS",270,94,19,"center","peak");text(d,"Enable calibrated Heading in Lens",270,124,16,"center");text(d,"AIMING UNAVAILABLE",270,155,16,"center","quiet");text(d,"CROWN: FIND · PRESS: OPEN",270,199,16,"center");return;}const density=String(iolocal.settings.get("density")||"balanced"),limit=density==="sparse"?1.4:density==="rich"?2.6:2.1,stars=S.objects.filter(o=>o.type==="Star"&&o.mag<=limit).map(o=>({...o,...starScreenPoint(o)})).filter(o=>o.visible);
  if(iolocal.settings.get("showConstellations")!==false) for(const [a,b] of LINES){const p=stars.find(o=>o.name===a),q=stars.find(o=>o.name===b);if(p&&q)d.line(p.x,p.y,q.x,q.y,{tone:"trace",width:2});}
  for(const o of stars){const r=Math.max(1,3.4-o.mag*.75);d.circle(o.x,o.y,r,{tone:"peak",width:2});}
  const labels=stars.filter(o=>o.name!=="Polaris").sort((a,b)=>a.mag-b.mag).slice(0,3);if(iolocal.settings.get("showStarLabels")!==false)for(const o of labels)text(d,o.name,o.x+5,o.y-3,10);
  const planets=S.objects.filter(o=>["Moon","Planet"].includes(o.type)).map(o=>({...o,...starScreenPoint(o)})).filter(o=>o.visible);for(const o of planets){d.circle(o.x,o.y,o.name==="Moon"?4:3,{tone:"trace",width:2});if(iolocal.settings.get("showPlanetLabels")!==false)text(d,o.name,o.x+6,o.y+3,10);}
  d.line(262,110,278,110,{tone:"trace",width:2});d.line(270,102,270,118,{tone:"trace",width:2});
  const target=targetObject();if(target){const r=relative(target),arrow=r.az>0?">":"<";text(d,`${arrow} ${target.name} ${Math.round(r.dist)}°`,270,195,13,"center",r.dist<3?"peak":"text");}
  const north=S.trueNorth===true?" TRUE":S.trueNorth===false?" MAG":"",looking=S.heading===null?"LOOK --":`LOOK ${String(Math.round(effectiveHeading())).padStart(3,"0")} ${directionName(effectiveHeading())}${north}`,turning=S.turnDirection&&Date.now()-S.turnAt<1000?`TURN ${S.turnDirection==="LEFT"?"<":">"} ${S.turnDirection}`:S.locationSource;
  text(d,looking,12,212,11);text(d,turning,528,212,11,"right");if(S.message)text(d,S.message.slice(0,45),270,42,11,"center");
}
function drawFind(d){base(d,"FIND OBJECT");if(S.index>=OBJECTS.length+1){text(d,"BACK TO SKY",270,76,19,"center","peak");text(d,"Return to the live sky view",270,111,16,"center");text(d,"CROWN: PREVIOUS · PRESS: RETURN",270,158,16,"center");return;}if(S.index===OBJECTS.length){text(d,"VOICE SEARCH",270,65,19,"center","peak");text(d,"Find a star, planet or sky object",270,92,16,"center");text(d,S.listening?"LISTENING...":"PRESS CROWN TO SPEAK",270,139,16,"center",S.listening?"peak":"text");text(d,S.voiceMessage||"Speech text is processed by Lens",270,168,16,"center");text(d,"CROWN: NEXT: BACK TO SKY · PRESS: START",270,207,16,"center");return;}const item=OBJECTS[S.index];text(d,item.name,270,60,22,"center","peak");text(d,`${item.type}${item.constellation?` · ${item.constellation}`:""}`,270,83,16,"center");if(!S.locationReady){text(d,"LOCATION NEEDED",270,137,19,"center","peak");text(d,"Set coordinates in Lens setup",270,168,16,"center");text(d,"CROWN: NEXT OBJECT · PRESS: SELECT",270,207,16,"center");return;}const live=S.objects.find(o=>o.name===item.name);if(live){if(!S.preview&&S.heading===null){text(d,"CALIBRATE COMPASS TO AIM",270,137,19,"center","peak");text(d,"Enable Heading in Lens",270,168,16,"center");text(d,"CROWN: NEXT OBJECT · PRESS: SELECT",270,207,16,"center");return;}const r=relative(live),cx=270,cy=137,scale=1.65,dx=Math.max(-39,Math.min(39,r.az*scale)),dy=Math.max(-28,Math.min(28,-r.alt*scale)),len=Math.max(1,Math.hypot(dx,dy)),ux=dx/len,uy=dy/len,tipX=cx+dx,tipY=cy+dy,head=10;d.circle(cx,cy,3,{tone:"peak",width:2});d.line(cx,cy,tipX,tipY,{tone:"peak",width:2});d.line(tipX,tipY,tipX-ux*head-uy*5,tipY-uy*head+ux*5,{tone:"peak",width:2});d.line(tipX,tipY,tipX-ux*head+uy*5,tipY-uy*head-ux*5,{tone:"peak",width:2});d.rect(220,96,100,82,{tone:"quiet",width:2});text(d,`${live.alt<0?"BELOW · ":""}${Math.round(r.dist)}° TO TARGET`,270,192,16,"center",live.alt<0?"quiet":r.dist<3?"peak":"text");text(d,"CROWN: NEXT OBJECT · PRESS: SELECT",270,211,16,"center");}else{text(d,"POSITION CALCULATING",270,142,16,"center");text(d,"CROWN: NEXT OBJECT · PRESS: SELECT",270,211,16,"center");}}
function drawInfo(d){base(d,"OBJECT INFO");if(!S.locationReady){text(d,"SET LOCATION IN LENS",270,110,19,"center","peak");return;}const o=targetObject()||S.objects.find(x=>x.name==="Sirius");if(!o){text(d,"Calculating sky",270,110,16,"center");return;}const r=relative(o);text(d,o.name,16,65,22,"left","peak");text(d,`${o.type}${o.constellation?` · ${o.constellation}`:""}`,16,91,16);text(d,o.mag==null?"MAG --":`MAG ${Number(o.mag).toFixed(1)}`,16,115,16);text(d,`${Math.round(o.alt)}° ALT  ${Math.round(o.az)}° AZ`,16,139,16);text(d,o.desc||"Celestial object",16,164,16);text(d,!S.preview&&S.heading===null?"CALIBRATE COMPASS":o.alt<0?"BELOW HORIZON":`AIM ${Math.round(r.dist)}°`,524,193,16,"right");}
function sunTimes(date){const eq=sunEquatorial(date), noon=12-(S.lon/15), decl=eq.dec*RAD,lat=S.lat*RAD,cosH=(Math.sin(-0.833*RAD)-Math.sin(lat)*Math.sin(decl))/(Math.cos(lat)*Math.cos(decl));if(cosH>1)return {rise:"--:--",set:"--:--"};if(cosH< -1)return {rise:"24H",set:"24H"};const h=Math.acos(cosH)*DEG/15;const fmt=v=>`${String(Math.floor(wrap360(v*15)/15)).padStart(2,"0")}:${String(Math.round(((v%1)+1)%1*60)).padStart(2,"0")}`;return {rise:fmt(noon-h),set:fmt(noon+h)};}
function moonPhaseName(p){return p<0.03?"NEW":p<0.23?"CRESCENT":p<0.27?"FIRST QTR":p<0.48?"GIBBOUS":p<0.52?"FULL":p<0.73?"GIBBOUS":p<0.77?"LAST QTR":"CRESCENT";}
function drawTonight(d){base(d,"TONIGHT");if(!S.locationReady){text(d,"SET LOCATION IN LENS",270,110,19,"center","peak");return;}const now=new Date(),times=sunTimes(now),moon=S.objects.find(o=>o.name==="Moon"),up=S.objects.filter(o=>["Planet","Galaxy","Open cluster"].includes(o.type)&&o.alt>0&&(o.mag==null||o.mag<=6.5)).sort((a,b)=>(a.mag??5)-(b.mag??5)).slice(0,4);text(d,`${now.toLocaleDateString("en-GB",{weekday:"short",day:"2-digit",month:"short"})} · ${S.locationSource}`,12,53,16);text(d,`MOON ${moon?moonPhaseName(moon.phase):"--"}`,12,81,16);text(d,`RISE ${times.rise}Z  SET ${times.set}Z (UTC)`,12,105,16);text(d,"VISIBLE NOW",12,137,16);text(d,up.map(o=>o.name).join(" · ")||"No listed targets above horizon",12,160,16);text(d,"TWILIGHT / EVENTS NOT CALCULATED",12,191,16);}
const PAGES=["sky","find","info","tonight"];
function draw(){if(!iolocal.draw)return;iolocal.draw(d=>{if(S.page==="calibrate")drawCalibrate(d);else if(S.page==="sky")drawSky(d);else if(S.page==="find")drawFind(d);else if(S.page==="info")drawInfo(d);else drawTonight(d);});}
function chooseFind(){S.page="find";S.index=Math.max(0,OBJECTS.findIndex(o=>o.name===S.target));draw();}
function onTurn(steps){if(S.page==="calibrate")return;if(S.page==="find"){S.index=(S.index+steps%(OBJECTS.length+2)+OBJECTS.length+2)%(OBJECTS.length+2);draw();}else{const index=(PAGES.indexOf(S.page)+steps%PAGES.length+PAGES.length)%PAGES.length;S.page=PAGES[index];draw();}}
function onListen(event){if(!S.listening)return;if(event?.problem){finishVoice(new Error(String(event.problem)));return;}if(event?.final===true&&typeof event.text==="string")finishVoice(event.text.trim());}
function finishVoice(result){if(!S.listening)return;S.listening=false;clearTimeout(voiceTimeout);voiceTimeout=null;try{iolocal.listen.stop();}catch{}if(result instanceof Error){const detail=String(result.message||"").toLowerCase();S.voiceMessage=detail.includes("denied")?"Speech permission denied":detail.includes("timed out")?"No speech heard - try again":"Speech unavailable";draw();return;}const query=String(result||"").toLowerCase().replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim().replace(/^(find|locate|show|search for)\s+/,"");const match=OBJECTS.map((o,index)=>({o,index,score:query.includes(o.name.toLowerCase())?o.name.length:0})).sort((a,b)=>b.score-a.score)[0];if(!query||!match?.score){S.voiceMessage=query?"No matching object - try again":"No speech heard - try again";draw();return;}S.index=match.index;S.target=match.o.name;S.voiceMessage=`Found ${match.o.name}`;S.page="find";draw();}
function startVoiceSearch(){if(S.listening)return;if(typeof iolocal.listen?.start!=="function"||typeof iolocal.listen?.stop!=="function"){S.voiceMessage="Speech search unavailable";draw();return;}S.listening=true;S.voiceMessage="Say: Find Jupiter";draw();voiceTimeout=setTimeout(()=>finishVoice(new Error("timed out")),12000);try{const started=iolocal.listen.start();if(started?.catch)started.catch(error=>finishVoice(error));}catch(error){finishVoice(error);}}
function headMotionAxisSign(){return iolocal.settings.get("invertHeadMotion")===true?-1:1;}
function setForwardReference(){S.calibrated=true;S.motionSign=headMotionAxisSign();S.pitch=0;S.yaw=0;S.elevation=0;S.filteredGx=0;S.filteredGz=0;S.message="";S.page="sky";startMotion();updateSky(true);}
function onPress(){if(S.page==="calibrate"){setForwardReference();return;}if(S.page==="sky"){chooseFind();return;}if(S.page==="find"){if(S.index===OBJECTS.length){startVoiceSearch();return;}if(S.index===OBJECTS.length+1){S.page="sky";draw();return;}const obj=OBJECTS[S.index];S.target=obj.name;S.page="info";draw();return;}if(S.page==="info"){S.page="sky";draw();return;}S.page="sky";draw();}
function stopMotion(){if(!S.motion)return;try{iolocal.motion.stop();}catch{}S.motion=false;}
function startMotion(){if(S.preview||!S.calibrated||S.motion)return;if(typeof iolocal.motion?.start!=="function"){S.message="Head motion unavailable";return;}try{const started=iolocal.motion.start(25);S.motion=true;if(started?.catch)started.catch(()=>{S.motion=false;S.message="Head motion denied - compass only";updateSky(true);});}catch{S.message="Head motion denied - compass only";}}
function motion(event){
  if(!S.calibrated)return;
  if(event?.problem){S.message="Head motion unavailable - compass only";stopMotion();updateSky(true);return;}
  const samples=Array.isArray(event?.samples)?event.samples:[];
  if(!samples.length)return;
  const dt=1/(Number(event.rate)||25),sensitivity=Math.max(.5,Math.min(2,Number(iolocal.settings.get("orientationSensitivity"))||1)),axisSign=headMotionAxisSign();
  for(const sample of samples){
    if(!Array.isArray(sample)||sample.length<6)continue;
    const gx=Number(sample[3]),gz=Number(sample[5]);
    if(Number.isFinite(gx)){
      const correctedGx=Math.abs(gx)<GYRO_RATE_DEADBAND_DPS?0:gx*axisSign;
      S.filteredGx+=(correctedGx-S.filteredGx)*GYRO_SMOOTHING;
      S.pitch=Math.max(-35,Math.min(35,S.pitch+S.filteredGx*dt*sensitivity));
    }
    if(Number.isFinite(gz)){
      const correctedGz=Math.abs(gz)<GYRO_RATE_DEADBAND_DPS?0:gz*axisSign;
      S.filteredGz+=(correctedGz-S.filteredGz)*GYRO_SMOOTHING;
      const smoothGz=S.filteredGz;
      if(Math.abs(smoothGz)>4){S.turnDirection=smoothGz>0?"LEFT":"RIGHT";S.turnAt=Date.now();}
      S.yaw=wrap180(S.yaw-smoothGz*dt*sensitivity);
    }
  }
  updateSky();
}
try{iolocal.on("heading",h=>{if(h?.problem||!h?.calibrated||!Number.isFinite(h.degrees)){S.heading=null;S.trueNorth=null;S.message="Compass needs calibration";updateSky();return;}const nextHeading=wrap360(h.degrees);if(S.heading!==null&&Math.abs(wrap180(nextHeading-S.heading))<HEADING_DEADBAND_DEG)return;S.heading=nextHeading;S.trueNorth=typeof h.trueNorth==="boolean"?h.trueNorth:null;S.yaw=0;S.filteredGz=0;S.message="";updateSky();});}catch{S.heading=null;S.message="Enable Heading in Lens";}
try{iolocal.on("motion",motion);}catch{S.message="Head movement off - compass only";}
try{iolocal.on("listen",onListen);}catch{S.voiceMessage="Enable Speech text in Lens";}
iolocal.on("turn",onTurn);
iolocal.on("press",onPress);
iolocal.on("pause",()=>{stopMotion();if(S.listening)finishVoice(new Error("speech stopped"));});
iolocal.on("stop",()=>{stopMotion();if(S.listening)finishVoice(new Error("speech stopped"));});
iolocal.on("resume",()=>{requestLocation();startMotion();});
iolocal.on("settings",()=>{requestLocation();if(S.preview){stopMotion();return;}const axisSign=headMotionAxisSign();if(S.calibrated&&S.motionSign!==axisSign){stopMotion();S.calibrated=false;S.motionSign=null;S.pitch=0;S.yaw=0;S.page="calibrate";S.message="Gyro mapping changed - set forward";draw();return;}startMotion();});
requestLocation();
startMotion();
setInterval(()=>updateSky(),100);
draw();
