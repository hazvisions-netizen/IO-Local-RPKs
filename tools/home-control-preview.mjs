#!/usr/bin/env node
// Local-only browser preview for the hosted app; the app receives fake HA responses.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const toolsDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(toolsDir, "..");
const routes = new Map([
  ["/", [path.join(toolsDir, "home-control-preview.html"), "text/html; charset=utf-8"]],
  ["/preview.js", [path.join(toolsDir, "home-control-preview.js"), "text/javascript; charset=utf-8"]],
  ["/home-control.js", [path.join(repoRoot, "apps", "home-control", "main.js"), "text/javascript; charset=utf-8"]],
]);
const port = Number(process.argv[2] || 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Port must be between 1 and 65535");

const server = http.createServer((request, response) => {
  const target = routes.get(new URL(request.url, "http://127.0.0.1").pathname);
  if (request.method !== "GET" || !target) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
    return;
  }
  try {
    const body = fs.readFileSync(target[0]);
    response.writeHead(200, {
      "Content-Type": target[1],
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    }).end(body);
  } catch {
    response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" }).end("Preview file unavailable");
  }
});
server.listen(port, "127.0.0.1", () => console.log(`Home Control preview: http://127.0.0.1:${port}`));
