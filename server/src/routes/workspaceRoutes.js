import { Router } from "express";
import { workspaceController } from "../controllers/workspaceController.js";
export function workspaceRoutes(repo) {
  const router = Router(),
    c = workspaceController(repo);
  router.get("/workspace", c.get);
  router.post("/incidents", c.create);
  router.patch("/incidents/:id", c.update);
  router.delete("/incidents/:id", c.remove);
  router.post("/simulate", c.simulate);
  router.post("/deployments", c.deployment);
  return router;
}
