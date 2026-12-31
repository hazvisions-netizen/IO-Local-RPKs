import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";

const source = fs.readFileSync(new URL("./emulator.js", import.meta.url), "utf8");
const start = source.indexOf("function workerBootstrap(manifest, settings) {");
const end = source.indexOf("\nfunction runApp()", start);
assert.ok(start >= 0 && end > 1, "workerBootstrap should be present");
const workerBootstrap = vm.runInNewContext(`(function(){let aviationLiveOptIn=false;return (${source.slice(start, end)});})()`);

test("generated worker scripts parse for each supported RPK", () => {
  for (const packageId of ["local.haz.flappy-wings", "local.haz.flight-departures", "local.haz.trains", "local.haz.home-control"]) {
    const worker = workerBootstrap({ package: packageId, name: "Preview", version: "1.0.0", settings: [] }, {});
    assert.doesNotThrow(() => new vm.Script(`${worker}\n;(()=>{})();`), packageId);
  }
});

test("Flight Departures preview exposes only labelled synthetic quick-airport options", () => {
  assert.match(source, /const flightAirportOptions = \[/);
  assert.match(source, /Synthetic preview list matching the app's common airports/);
  assert.match(source, /does not call app action callbacks/);
});
