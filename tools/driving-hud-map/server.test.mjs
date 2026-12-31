import {test} from "node:test";
import assert from "node:assert/strict";
import {match} from "./server.mjs";
const points = [{lat:51,lon:0},{lat:51.001,lon:0}];
const road = {points,tags:{maxspeed:"50","maxspeed:backward":"20 mph"}};
test("directional mph and default metric units",()=>{
  assert.equal(match([road],51.0005,0,180).speedLimitMph,20);
  assert.equal(match([road],51.0005,0,0).speedLimitMph,31);
});
test("ambiguous roads, conditional limits and wrong-way travel",()=>{
  assert.equal(match([road,road],51.0005,0,0),null);
  assert.equal(match([{points,tags:{oneway:1}}],51.0005,0,180),null);
  assert.equal(match([{points,tags:{maxspeed:"30 mph","maxspeed:conditional":"20 @ wet"}}],51.0005,0,0).speedLimitMph,null);
});
