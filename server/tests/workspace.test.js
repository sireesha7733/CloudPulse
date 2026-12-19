import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { Workspace } from "../src/models/Workspace.js";
import {
  seedWorkspace,
  blastRadius,
  snapshot,
  createIncident,
  updateIncident,
  assessIncident,
} from "../src/domain/workspace.js";
function memoryRepository() {
  let current = seedWorkspace();
  return {
    async read() {
      return structuredClone(current);
    },
    async mutate(fn) {
      const next = structuredClone(current),
        result = fn(next);
      current = next;
      return { workspace: structuredClone(current), result };
    },
  };
}
test("BFS returns transitive consumers once, not upstream dependencies", () => {
  const w = seedWorkspace();
  assert.deepEqual(
    new Set(blastRadius(w.services, "payment")),
    new Set(["checkout", "billing", "orders", "notifications"]),
  );
  assert.deepEqual(blastRadius(w.services, "notifications"), []);
  assert.deepEqual(
    blastRadius(
      [
        { id: "a", dependencies: ["b"] },
        { id: "b", dependencies: ["a"] },
      ],
      "a",
    ),
    ["b"],
  );
});
test("simulation yields critical severity and correct health; resolving restores health", () => {
  const w = seedWorkspace(),
    id = createIncident(w, { serviceId: "payment" }, "simulation");
  let s = snapshot(w);
  assert.equal(s.summary.failed, 1);
  assert.equal(s.summary.affected, 4);
  assert.equal(s.summary.healthy, 3);
  assert.equal(s.incidents.find((i) => i.id === id).priority, "Critical");
  updateIncident(w, id, { status: "Resolved" });
  s = snapshot(w);
  assert.equal(s.summary.healthy, 8);
  assert.equal(s.incidents.find((i) => i.id === id).events.length, 2);
});
test("overlapping failures remain affected after only one incident resolves", () => {
  const w = seedWorkspace(),
    first = createIncident(w, { serviceId: "payment" }, "simulation");
  createIncident(w, { serviceId: "auth" }, "simulation");
  updateIncident(w, first, { status: "Resolved" });
  assert.equal(
    snapshot(w).services.find((s) => s.id === "checkout").status,
    "Affected",
  );
});
test("deployment correlation excludes future and stale releases", () => {
  const w = seedWorkspace(),
    id = createIncident(w, { serviceId: "payment" }, "simulation");
  const i = w.incidents.find((i) => i.id === id);
  const d = assessIncident(w.services, i, [
    {
      serviceId: "payment",
      createdAt: new Date(Date.now() + 60000).toISOString(),
    },
    {
      serviceId: "payment",
      createdAt: new Date(Date.now() - 61 * 60000).toISOString(),
    },
  ]);
  assert.equal(d.relatedDeployment, null);
});
test("Mongoose validates seeded workspace locally", async () => {
  await new Workspace({ _id: "test", ...seedWorkspace() }).validate();
});
test("API create, fetch, update, resolve and delete", async () => {
  const app = createApp(memoryRepository());
  assert.equal((await request(app).get("/api/health")).status, 200);
  const created = await request(app)
    .post("/api/incidents")
    .send({
      serviceId: "payment",
      title: "Payment outage",
      description: "Checkout returns errors.",
    });
  assert.equal(created.status, 201);
  const id = created.body.id;
  const fetched = await request(app).get("/api/workspace");
  assert.equal(fetched.body.data.summary.failed, 1);
  assert.equal(
    (
      await request(app)
        .patch("/api/incidents/" + id)
        .send({ title: "Payment error", status: "In Progress" })
    ).status,
    200,
  );
  assert.equal((await request(app).delete("/api/incidents/" + id)).status, 409);
  const resolved = await request(app)
    .patch("/api/incidents/" + id)
    .send({ status: "Resolved" });
  assert.equal(resolved.body.data.summary.failed, 0);
  assert.equal((await request(app).delete("/api/incidents/" + id)).status, 200);
  assert.equal(
    (await request(app).get("/api/workspace")).body.data.incidents.some(
      (i) => i.id === id,
    ),
    false,
  );
});
test("API rejects invalid bodies, IDs, statuses and duplicate active incident", async () => {
  const app = createApp(memoryRepository());
  assert.equal(
    (
      await request(app)
        .post("/api/incidents")
        .send({ serviceId: "payment", title: " ", description: "bad" })
    ).status,
    400,
  );
  assert.equal(
    (await request(app).post("/api/simulate").send({ serviceId: "missing" }))
      .status,
    400,
  );
  const r = await request(app)
    .post("/api/simulate")
    .send({ serviceId: "payment" });
  assert.equal(r.status, 201);
  assert.equal(
    (await request(app).post("/api/simulate").send({ serviceId: "payment" }))
      .status,
    409,
  );
  assert.equal(
    (
      await request(app)
        .patch("/api/incidents/" + r.body.id)
        .send({ status: "invalid" })
    ).status,
    400,
  );
  assert.equal(
    (
      await request(app)
        .patch("/api/incidents/not-found")
        .send({ status: "Resolved" })
    ).status,
    404,
  );
  assert.equal(
    (
      await request(app)
        .post("/api/simulate")
        .set("Content-Type", "application/json")
        .send("{bad")
    ).status,
    400,
  );
  assert.equal((await request(app).get("/api/wrong")).status, 404);
});
test("API records deployment and correlates it with subsequent simulated failure", async () => {
  const app = createApp(memoryRepository());
  const deploy = await request(app)
    .post("/api/deployments")
    .send({ serviceId: "auth", version: "v4.2", note: "New auth release" });
  assert.equal(deploy.status, 201);
  const simulation = await request(app)
    .post("/api/simulate")
    .send({ serviceId: "auth" });
  assert.equal(
    simulation.body.data.incidents.find((i) => i.id === simulation.body.id)
      .relatedDeployment.version,
    "v4.2",
  );
});
test("cannot reopen resolved incident when another active incident exists for the same service", async () => {
  const app = createApp(memoryRepository());

  // Capture existing seeded data
  const initial = await request(app).get("/api/workspace");
  assert.equal(initial.status, 200);

  const baselineResolved = initial.body.data.summary.resolved;

  // Create first incident
  const first = await request(app)
    .post("/api/simulate")
    .send({ serviceId: "payment" });

  assert.equal(first.status, 201);
  const firstId = first.body.id;

  // Resolve first incident
  const resolved = await request(app)
    .patch(`/api/incidents/${firstId}`)
    .send({ status: "Resolved" });

  assert.equal(resolved.status, 200);

  // Create second incident for the same service
  const second = await request(app)
    .post("/api/simulate")
    .send({ serviceId: "payment" });

  assert.equal(second.status, 201);
  const secondId = second.body.id;

  // Capture state before reopening
  const before = await request(app).get("/api/workspace");

  assert.equal(
    before.body.data.summary.resolved,
    baselineResolved + 1
  );

  // Attempt to reopen first incident
  const reopen = await request(app)
    .patch(`/api/incidents/${firstId}`)
    .send({ status: "Open" });

  assert.equal(reopen.status, 409);

  // Verify state remains unchanged
  const after = await request(app).get("/api/workspace");

  assert.deepEqual(
    after.body.data.summary,
    before.body.data.summary
  );

  assert.deepEqual(
    after.body.data.incidents,
    before.body.data.incidents
  );

  const firstInc = after.body.data.incidents.find(
    (i) => i.id === firstId
  );

  const secondInc = after.body.data.incidents.find(
    (i) => i.id === secondId
  );

  assert.equal(firstInc.status, "Resolved");
  assert.equal(secondInc.status, "Open");
});
test("invalid partial update does not modify stored incident data", async () => {
  const app = createApp(memoryRepository());
  // Create incident with explicit title
  const created = await request(app)
    .post("/api/incidents")
    .send({
      serviceId: "payment",
      title: "Payment outage",
      description: "Checkout returns errors.",
    });
  assert.equal(created.status, 201);
  const id = created.body.id;
  // Verify initial state
  let fetched = await request(app).get("/api/workspace");
  let inc = fetched.body.data.incidents.find((i) => i.id === id);
  assert.equal(inc.title, "Payment outage");
  assert.equal(inc.status, "Open");
  // Send invalid status
  const resp = await request(app)
    .patch(`/api/incidents/${id}`)
    .send({ status: "InvalidStatus" });
  assert.equal(resp.status, 400);
  // Verify stored data unchanged
  fetched = await request(app).get("/api/workspace");
  inc = fetched.body.data.incidents.find((i) => i.id === id);
  assert.equal(inc.title, "Payment outage", "title must not change when validation fails");
  assert.equal(inc.status, "Open", "status must not change when validation fails");
});
