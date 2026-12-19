import express from "express";
import cors from "cors";
import { workspaceRoutes } from "./routes/workspaceRoutes.js";
import { errorHandler } from "./middleware/errors.js";
import { mongoRepository } from "./repositories/workspaceRepository.js";
export function createApp(repo = mongoRepository) {
  const app = express();
  app.disable("x-powered-by");
  app.use(
    cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" }),
  );
  app.use(express.json({ limit: "32kb" }));
  app.get("/api/health", (req, res) => res.json({ status: "ok" }));
  app.use("/api", workspaceRoutes(repo));
  app.use((req, res) => res.status(404).json({ error: "Route not found." }));
  app.use(errorHandler);
  return app;
}
