import { test } from "node:test";
import assert from "node:assert/strict";
import { seedWorkspace, createIncident, snapshot } from "../src/domain/workspace.js";
import { impactPath } from "../../client/src/lib/impactPath.js";

test("Why affected returns one shortest path across converging branches", () => {
  const workspace = seedWorkspace();
  const id = createIncident(workspace, {serviceId: "payment"}, "simulation");
  const incident = snapshot(workspace).incidents.find(item => item.id === id);
  assert.deepEqual(impactPath(incident, "notifications"), ["payment","billing","notifications"]);
  assert.equal(incident.affectedIds.filter(node => node === "notifications").length, 1);
  assert.deepEqual(impactPath(incident, "gateway"), []);
});

test("overlapping incidents retain separate explanations", () => {
  const workspace = seedWorkspace();
  createIncident(workspace, {serviceId: "auth"}, "simulation");
  createIncident(workspace, {serviceId: "payment"}, "simulation");
  const active = snapshot(workspace).incidents.filter(item => item.status === "Open");
  for (const incident of active) {
    assert.deepEqual(impactPath(incident, "checkout"), [incident.serviceId,"checkout"]);
  }
});
