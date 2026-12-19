import { Workspace } from "../models/Workspace.js";
import { seedWorkspace } from "../domain/workspace.js";
import { AppError } from "../domain/errors.js";
const ID = "demo";
export const mongoRepository = {
  async read() {
    return Workspace.findOneAndUpdate(
      { _id: ID },
      { $setOnInsert: { ...seedWorkspace(), revision: 0 } },
      { upsert: true, returnDocument: "after", runValidators: true },
    ).lean();
  },
  async mutate(operation) {
    // A compare-and-swap avoids overwriting another user's concurrent changes.
    for (let attempt = 0; attempt < 5; attempt++) {
      const current = await this.read();
      const next = structuredClone(current);
      const result = operation(next);
      const saved = await Workspace.findOneAndUpdate(
        { _id: ID, revision: current.revision },
        {
          $set: {
            services: next.services,
            incidents: next.incidents,
            deployments: next.deployments,
          },
          $inc: { revision: 1 },
        },
        { returnDocument: "after", runValidators: true },
      ).lean();
      if (saved) return { workspace: saved, result };
    }
    throw new AppError(409, "Another update is in progress. Please retry.");
  },
};
