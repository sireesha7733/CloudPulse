import { randomUUID } from "node:crypto";
import { AppError } from "./errors.js";

export const statuses = ["Open", "In Progress", "Resolved"];
export const priorities = ["Low", "Medium", "High", "Critical"];
const active = (i) => i.status !== "Resolved";
const now = () => new Date().toISOString();
const timeAgo = (minutes) =>
  new Date(Date.now() - minutes * 60000).toISOString();
const service = (id, name, category, criticality, dependencies, x, y) => ({
  id,
  name,
  category,
  criticality,
  dependencies,
  x,
  y,
});

export function seedWorkspace() {
  const services = [
    service("gateway", "API Gateway", "Network", 3, [], 310, 10),
    service("auth", "Auth Service", "Identity", 3, ["gateway"], 35, 130),
    service("payment", "Payment Service", "Compute", 3, ["gateway"], 310, 130),
    service("catalog", "Catalog API", "Compute", 2, ["gateway"], 585, 130),
    service(
      "checkout",
      "Checkout",
      "Application",
      3,
      ["auth", "payment", "catalog"],
      310,
      260,
    ),
    service("orders", "Order Service", "Application", 2, ["checkout"], 35, 390),
    service(
      "billing",
      "Billing Service",
      "Application",
      2,
      ["payment"],
      585,
      390,
    ),
    service(
      "notifications",
      "Notifications",
      "Messaging",
      1,
      ["orders", "billing"],
      310,
      520,
    ),
  ];
  return {
    services,
    deployments: [
      {
        id: randomUUID(),
        serviceId: "payment",
        version: "v2.8.1",
        note: "Payment handler update",
        createdAt: timeAgo(18),
      },
      {
        id: randomUUID(),
        serviceId: "gateway",
        version: "v1.6.0",
        note: "Routing improvements",
        createdAt: timeAgo(95),
      },
      {
        id: randomUUID(),
        serviceId: "catalog",
        version: "v3.2.4",
        note: "Catalog indexing improvements",
        createdAt: timeAgo(210),
      },
    ],
    incidents: [
      {
        id: randomUUID(),
        serviceId: "catalog",
        title: "Catalog response latency",
        description: "Slow responses reported in the catalog API.",
        kind: "reported",
        status: "Resolved",
        createdAt: timeAgo(175),
        updatedAt: timeAgo(145),
        events: [
          { status: "Open", at: timeAgo(175) },
          { status: "Resolved", at: timeAgo(145) },
        ],
      },
    ],
  };
}

// Reverse dependency traversal: a failed service may affect consumers, not its providers.
function impactTree(services, rootId) {
  const consumers = new Map(services.map((service) => [service.id, []]));
  for (const service of services) {
    for (const dependency of service.dependencies) {
      consumers.get(dependency)?.push(service.id);
    }
  }
  // First discovery in BFS gives a shortest route, even when paths converge.
  const parents = new Map([[rootId, null]]);
  const queue = [rootId];
  for (let head = 0; head < queue.length; head++) {
    const provider = queue[head];
    for (const consumer of consumers.get(provider) || []) {
      if (parents.has(consumer)) continue;
      parents.set(consumer, provider);
      queue.push(consumer);
    }
  }
  return { affectedIds: queue.slice(1), impactParents: Object.fromEntries(parents) };
}

export function blastRadius(services, rootId) {
  return impactTree(services, rootId).affectedIds;
}

export function assessIncident(services, incident, deployments) {
  const serviceById = new Map();
  for (const s of services)
    if (!serviceById.has(s.id)) serviceById.set(s.id, s);
  const root = serviceById.get(incident.serviceId);
  const { affectedIds, impactParents } = impactTree(services, incident.serviceId);
  const weight = affectedIds.reduce(
    (sum, id) => sum + (serviceById.get(id)?.criticality || 0),
    0,
  );
  const score = Math.min(100, 15 * root.criticality + 5 * weight);
  const priority =
    score >= 75
      ? "Critical"
      : score >= 50
        ? "High"
        : score >= 30
          ? "Medium"
          : "Low";
  const incidentTime = Date.parse(incident.createdAt);
  const relatedDeployment =
    deployments
      .filter(
        (d) =>
          d.serviceId === root.id &&
          Date.parse(d.createdAt) <= incidentTime &&
          incidentTime - Date.parse(d.createdAt) <= 60 * 60000,
      )
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0] ||
    null;
  const recommendations = [
    "Confirm the reported failure and inspect service logs.",
    ...(relatedDeployment
      ? ["Review the recent deployment and validate a rollback plan."]
      : []),
    "Check dependent service health and notify affected owners.",
    "Verify recovery before marking the incident resolved.",
  ];
  return {
    ...incident,
    affectedIds,
    impactParents,
    score,
    priority,
    relatedDeployment,
    recommendations,
  };
}
export function snapshot(workspace) {
  const incidents = workspace.incidents
    .map((i) => assessIncident(workspace.services, i, workspace.deployments))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const failed = new Set(incidents.filter(active).map((i) => i.serviceId));
  const affected = new Set(
    incidents.filter(active).flatMap((i) => i.affectedIds),
  );
  const services = workspace.services.map((s) => ({
    ...s,
    status: failed.has(s.id)
      ? "Failed"
      : affected.has(s.id)
        ? "Affected"
        : "Healthy",
  }));
  return {
    services,
    incidents,
    deployments: [...workspace.deployments].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    ),
    summary: {
      total: services.length,
      healthy: services.filter((s) => s.status === "Healthy").length,
      failed: failed.size,
      affected: services.filter((s) => s.status === "Affected").length,
      active: incidents.filter(active).length,
      resolved: incidents.filter((i) => !active(i)).length,
    },
  };
}
function string(value, label, min, max) {
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.trim().length > max
  )
    throw new AppError(400, `${label} must be ${min}–${max} characters.`);
  return value.trim();
}
function requireService(workspace, id) {
  const s = workspace.services.find((s) => s.id === id);
  if (!s) throw new AppError(400, "Select a valid service.");
  return s;
}
function requireIncident(workspace, id) {
  const incident = workspace.incidents.find((i) => i.id === id);
  if (!incident) throw new AppError(404, "Incident not found.");
  return incident;
}
export function createIncident(workspace, body = {}, kind = "reported") {
  const s = requireService(workspace, body.serviceId);
  if (workspace.incidents.some((i) => i.serviceId === s.id && active(i)))
    throw new AppError(409, "This service already has an active incident.");
  const title =
    kind === "simulation"
      ? `${s.name} failure simulation`
      : string(body.title, "Title", 3, 100);
  const description =
    kind === "simulation"
      ? "A controlled failure was simulated. No real infrastructure was modified."
      : string(body.description, "Description", 5, 500);
  const at = now(),
    id = randomUUID();
  workspace.incidents.push({
    id,
    serviceId: s.id,
    title,
    description,
    kind,
    status: "Open",
    createdAt: at,
    updatedAt: at,
    events: [{ status: "Open", at }],
  });
  return id;
}
export function updateIncident(workspace, id, body = {}) {
  const i = requireIncident(workspace, id);
  if (
    !["title", "description", "status"].some((key) => Object.hasOwn(body, key))
  )
    throw new AppError(400, "Provide a title, description or status.");
  if (Object.hasOwn(body, "title"))
    i.title = string(body.title, "Title", 3, 100);
  if (Object.hasOwn(body, "description"))
    i.description = string(body.description, "Description", 5, 500);
  if (Object.hasOwn(body, "status")) {
    if (!statuses.includes(body.status))
      throw new AppError(400, "Invalid incident status.");
    if (
      i.status === "Resolved" &&
      body.status !== "Resolved" &&
      workspace.incidents.some(
        (other) =>
          other.id !== id && other.serviceId === i.serviceId && active(other),
      )
    )
      throw new AppError(409, "Another incident is active for this service.");
    if (i.status !== body.status) {
      i.status = body.status;
      i.events.push({ status: i.status, at: now() });
    }
  }
  i.updatedAt = now();
  return id;
}
export function deleteIncident(workspace, id) {
  const i = requireIncident(workspace, id);
  if (active(i))
    throw new AppError(409, "Resolve the incident before deleting it.");
  workspace.incidents = workspace.incidents.filter((i) => i.id !== id);
}
export function createDeployment(workspace, body = {}) {
  requireService(workspace, body.serviceId);
  const id = randomUUID();
  workspace.deployments.push({
    id,
    serviceId: body.serviceId,
    version: string(body.version, "Version", 1, 40),
    note: string(body.note, "Notes", 3, 300),
    createdAt: now(),
  });
  return id;
}
