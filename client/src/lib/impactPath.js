// Parent links are computed separately for each incident on the API.
export function impactPath(incident, target) {
  if (!incident || !incident.affectedIds.includes(target)) return [];
  const path = [target];
  let id = target;
  while (id !== incident.serviceId) {
    id = incident.impactParents[id];
    path.push(id);
  }
  return path.reverse();
}
