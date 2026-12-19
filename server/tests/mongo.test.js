import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { mongoRepository } from "../src/repositories/workspaceRepository.js";
import {
  createIncident,
  updateIncident,
  snapshot,
} from "../src/domain/workspace.js";
test(
  "MongoDB persistence and concurrent updates",
  { skip: !process.env.TEST_MONGODB_URI },
  async () => {
    // Deliberately use a disposable database, never the normal application database.
    const dbName = "cloudpulse_test_" + randomUUID().replaceAll("-", "");
    await mongoose.connect(process.env.TEST_MONGODB_URI, {
      dbName,
      serverSelectionTimeoutMS: 8000,
    });
    try {
      await mongoRepository.read();
      const [a, b] = await Promise.all([
        mongoRepository.mutate((w) =>
          createIncident(w, { serviceId: "payment" }, "simulation"),
        ),
        mongoRepository.mutate((w) =>
          createIncident(w, { serviceId: "auth" }, "simulation"),
        ),
      ]);
      let persisted = await mongoRepository.read();
      assert.equal(snapshot(persisted).summary.failed, 2);
      await mongoRepository.mutate((w) =>
        updateIncident(w, a.result, { status: "Resolved" }),
      );
      persisted = await mongoRepository.read();
      assert.equal(snapshot(persisted).summary.failed, 1);
      assert.ok(persisted.incidents.some((i) => i.id === b.result));
      await mongoose.disconnect();
      await mongoose.connect(process.env.TEST_MONGODB_URI, {
        dbName,
        serverSelectionTimeoutMS: 8000,
      });
      assert.equal(snapshot(await mongoRepository.read()).summary.failed, 1);
    } finally {
      if (mongoose.connection.readyState === 1)
        await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  },
);
