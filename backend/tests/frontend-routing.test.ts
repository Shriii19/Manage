import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import type { Server } from "node:http";
import express from "express";
import { frontendRouter } from "../src/lib/frontend.js";
import { notFound, errorHandler } from "../src/middleware/errors.js";

let server: Server;
let directory: string;
let origin: string;
before(async () => {
  directory = await mkdtemp(join(tmpdir(), "manage-routing-"));
  await mkdir(join(directory, "assets"));
  await writeFile(join(directory, "index.html"), "<!doctype html><title>Manage routing test</title>");
  await writeFile(join(directory, "assets", "app.js"), "console.log('routing fixture');");
  const app = express();
  app.use("/api", notFound);
  app.use(frontendRouter(directory));
  app.use(notFound);
  app.use(errorHandler);
  server = await new Promise<Server>((resolve, reject) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
    instance.on("error", reject);
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  origin = `http://127.0.0.1:${address.port}`;
});
after(async () => {
  if (server) {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
  }
  // Only remove the exact test directory created above, under the system temp directory.
  if (directory && relative(tmpdir(), directory).startsWith("manage-routing-"))
    await rm(directory, { recursive: true, force: true });
});

test("home and frontend navigation return the built HTML document", async () => {
  for (const path of ["/", "/assignments/example"]) {
    const res = await fetch(origin + path, { headers: { Accept: "text/html" } });
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /text\/html/);
    assert.match(await res.text(), /Manage routing test/);
  }
});

test("real assets load and missing bundles return 404 instead of HTML", async () => {
  const existing = await fetch(origin + "/assets/app.js");
  assert.equal(existing.status, 200);
  assert.match(existing.headers.get("content-type") ?? "", /javascript/);
  for (const accept of ["*/*", "text/html", "application/javascript"]) {
    const missing = await fetch(origin + "/assets/missing.js", { headers: { Accept: accept } });
    assert.equal(missing.status, 404);
    assert.match(missing.headers.get("content-type") ?? "", /application\/json/);
  }
});

test("unknown API routes and JSON-only requests never receive the SPA document", async () => {
  for (const [path, accept] of [["/api/missing", "text/html"], ["/missing", "application/json"]]) {
    const res = await fetch(origin + path, { headers: { Accept: accept } });
    assert.equal(res.status, 404);
    assert.match(res.headers.get("content-type") ?? "", /application\/json/);
  }
});
