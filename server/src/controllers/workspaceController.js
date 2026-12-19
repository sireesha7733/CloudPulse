import {
  snapshot,
  createIncident,
  updateIncident,
  deleteIncident,
  createDeployment,
} from "../domain/workspace.js";
import { AppError } from "../domain/errors.js";
export function workspaceController(repo) {
  const body = (req) => {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body))
      throw new AppError(400, "Provide a JSON object.");
    return req.body;
  };
  const mutate =
    (fn, status = 200) =>
    async (req, res) => {
      const { workspace, result } = await repo.mutate((w) => fn(w, req));
      res
        .status(status)
        .json({ data: snapshot(workspace), id: result ?? null });
    };
  return {
    get: async (req, res) => res.json({ data: snapshot(await repo.read()) }),
    create: mutate((w, r) => createIncident(w, body(r)), 201),
    simulate: mutate((w, r) => createIncident(w, body(r), "simulation"), 201),
    update: mutate((w, r) => updateIncident(w, r.params.id, body(r))),
    remove: mutate((w, r) => deleteIncident(w, r.params.id)),
    deployment: mutate((w, r) => createDeployment(w, body(r)), 201),
  };
}
