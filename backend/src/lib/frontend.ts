import express from "express";
import { resolve } from "node:path";
import { notFound } from "../middleware/errors.js";

export function frontendRouter(directory: string) {
  const router = express.Router();
  // Missing bundles must remain 404s even when a client accepts any content type.
  router.use("/assets", express.static(resolve(directory, "assets")), notFound);
  router.use(express.static(directory));
  router.get("/{*path}", (req, res, next) => {
    if (!req.accepts("html")) return next();
    res.sendFile(resolve(directory, "index.html"));
  });
  return router;
}
