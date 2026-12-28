import "./lib/dns-ipv4-fallback.js";
import cors from "cors";
import express from "express";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { connectDatabase, db, initializeDatabase } from "./db/client.js";
import { env } from "./env.js";
import { createAuthMiddleware } from "./middleware/auth.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { meRouter } from "./routes/me.js";
import { teamsRouter } from "./routes/teams.js";

initializeDatabase(connectDatabase(env.DATABASE_URL));
const app = express();

app.use(cors({ origin: env.FRONTEND_URL }));
app.use(express.json({ limit: "100kb" }));

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "backend", date: new Date().toISOString() });
});

app.get("/ready", async (_req, res) => {
  try {
    await db.execute(sql`select revision, source_key, archived_at from assignments limit 0`);
    res.json({ status: "ready" });
  } catch {
    res.status(503).json({ status: "unavailable" });
  }
});

app.use("/api", createAuthMiddleware(env.NEON_AUTH_URL));
app.use("/api/me", meRouter);
app.use("/api/teams", teamsRouter);

// Keep unknown API routes as JSON errors instead of returning the SPA document.
app.use("/api", notFound);
if (env.SERVE_FRONTEND === "true") {
  const frontend = resolve(dirname(fileURLToPath(import.meta.url)), "../../frontend/dist");
  app.use(express.static(frontend));
  app.get("/{*path}", (req, res, next) => {
    if (!req.accepts("html")) return next();
    res.sendFile(resolve(frontend, "index.html"));
  });
}

app.use(notFound);
app.use(errorHandler);

app.listen(env.PORT, () => {
  console.log(`Backend running on http://localhost:${env.PORT}`);
});
