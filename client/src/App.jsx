import { useEffect, useState, useMemo, lazy, Suspense } from "react";
import {
  Activity,
  LayoutDashboard,
  Network,
  TriangleAlert,
  GitBranch,
  Plus,
  RefreshCw,
  ChevronRight,
  Search,
  Menu,
  X,
  CheckCircle2,
  Layers,
  AlertCircle,
  Clock3,
  ArrowUpRight,
  Play,
  Server,
  Trash2,
  Shield,
  ArrowLeft,
  Filter,
} from "lucide-react";
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";
import { impactPath } from "./lib/impactPath.js";
const ServiceGraph = lazy(() => import("./components/ServiceGraph"));
import { api } from "./lib/api";
const nav = [
  ["Overview", LayoutDashboard],
  ["Services", Network],
  ["Incidents", TriangleAlert],
  ["Deployments", GitBranch],
];
const date = (v) =>
  new Date(v).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const color = (s) =>
  ({
    Healthy: "green",
    Resolved: "green",
    Failed: "red",
    Critical: "red",
    High: "orange",
    Affected: "amber",
    Medium: "amber",
    "In Progress": "blue",
    Open: "blue",
    Low: "slate",
  })[s] || "slate";
const Chip = ({ value }) => (
  <span className={"chip " + color(value)}>
    <i />
    {value}
  </span>
);
function Metric({ label, value, hint, icon: Icon, tone }) {
  return (
    <div className="metric panel">
      <div className="metric-top">
        <span>{label}</span>
        <Icon size={18} className={tone} />
      </div>
      <strong>{value}</strong>
      <small>{hint}</small>
    </div>
  );
}
function Empty({ children }) {
  return (
    <div className="empty">
      <CheckCircle2 size={25} />
      <p>{children}</p>
    </div>
  );
}
function IncidentTable({ items, onSelect, services }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Incident</th>
            <th>Service</th>
            <th>Severity</th>
            <th>Status</th>
            <th>Created</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id} onClick={() => onSelect(i.id)}>
              <td>
                <button
                  className="text-button incident-title"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(i.id);
                  }}
                >
                  {i.title}
                </button>
                <small>
                  {i.kind === "simulation" ? "Simulation" : "Reported incident"}
                </small>
              </td>
              <td>{services.find((s) => s.id === i.serviceId)?.name}</td>
              <td>
                <Chip value={i.priority} />
              </td>
              <td>
                <Chip value={i.status} />
              </td>
              <td className="muted">{date(i.createdAt)}</td>
              <td>
                <ChevronRight size={15} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!items.length && <Empty>No incidents match your filters.</Empty>}
    </div>
  );
}
function App() {
  const [data, setData] = useState(null),
    [page, setPage] = useState("Overview"),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [modal, setModal] = useState(null),
    [selected, setSelected] = useState(null),
    [serviceId, setServiceId] = useState(null),
    [trace, setTrace] = useState(null),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState("All"),
    [priority, setPriority] = useState("All"),
    [mobile, setMobile] = useState(false);
  const refresh = async () => {
    setLoading(true);
    setError("");
    try {
      setData(await api("/workspace"));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    refresh();
  }, []);
  const go = (p) => {
    setTrace(null);
    setPage(p);
    setMobile(false);
    setSelected(null);
    setServiceId(null);
    setQuery("");
    setStatus("All");
    setPriority("All");
  };
  const mutate = async (path, method, body, message, onSuccess) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const next = await api(path, method, body);
      setData(next);
      setNotice(message);
      setModal(null);
      onSuccess?.(next);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const selectedIncident = data?.incidents.find((i) => i.id === selected);
  const selectedService = data?.services.find((s) => s.id === serviceId);
  const tracedIncident = data?.incidents.find(i => i.id === trace?.incidentId && i.status !== "Resolved");
  const path = useMemo(() => impactPath(tracedIncident, trace?.target), [tracedIncident, trace]);
  const showPath = (incidentId, target) => {
    go("Services");
    setTrace({ incidentId, target });
    window.scrollTo(0, 0);
  };
  const filtered = useMemo(
    () =>
      data?.incidents.filter(
        (i) =>
          (status === "All" || i.status === status) &&
          (priority === "All" || i.priority === priority) &&
          [
            i.title,
            i.description,
            data.services.find((s) => s.id === i.serviceId)?.name,
          ]
            .join(" ")
            .toLowerCase()
            .includes(query.toLowerCase()),
      ) || [],
    [data, status, priority, query],
  );
  const openIncident = (id) => {
    setSelected(id);
    setServiceId(null);
  };
  const openService = (id) => {
    setServiceId(id);
    setSelected(null);
  };
  const openModal = (type, initial = {}) => {
    setError("");
    setModal({
      type,
      serviceId: "payment",
      title: "",
      description: "",
      version: "",
      note: "",
      ...initial,
    });
  };
  const change = (key, value) => setModal((m) => ({ ...m, [key]: value }));
  const submit = (e) => {
    e.preventDefault();
    const m = modal;
    if (m.type === "simulate")
      mutate(
        "/simulate",
        "POST",
        { serviceId: m.serviceId },
        "Failure simulation started.",
        (next) =>
          openIncident(
            next.incidents.find(
              (i) => i.serviceId === m.serviceId && i.status !== "Resolved",
            )?.id,
          ),
      );
    else if (m.type === "incident")
      mutate(
        "/incidents",
        "POST",
        { serviceId: m.serviceId, title: m.title, description: m.description },
        "Incident created.",
      );
    else if (m.type === "edit")
      mutate(
        "/incidents/" + m.id,
        "PATCH",
        { title: m.title, description: m.description },
        "Incident updated.",
      );
    else if (m.type === "deployment")
      mutate(
        "/deployments",
        "POST",
        { serviceId: m.serviceId, version: m.version, note: m.note },
        "Deployment recorded.",
      );
    else if (m.type === "delete")
      mutate(
        "/incidents/" + m.id,
        "DELETE",
        undefined,
        "Incident deleted.",
        () => setSelected(null),
      );
  };
  const updateStatus = (id, value) =>
    mutate(
      "/incidents/" + id,
      "PATCH",
      { status: value },
      "Incident status updated.",
    );
  const closeDetails = () => {
    setSelected(null);
    setServiceId(null);
  };
  const health = data
    ? [
        { name: "Healthy", value: data.summary.healthy, color: "#34D399" },
        { name: "Affected", value: data.summary.affected, color: "#FBBF24" },
        { name: "Failed", value: data.summary.failed, color: "#F87171" },
      ]
    : [];
  return (
    <div className="app-shell">
      <aside className={"sidebar " + (mobile ? "mobile-open" : "")}>
        <div className="brand">
          <div className="brand-icon">
            <Activity size={24} />
          </div>
          <div>
            CloudPulse<small>OPERATIONS CONSOLE</small>
          </div>
        </div>
        <div className="workspace-label">
          <span className="workspace-icon">
            <Layers size={16} />
          </span>
          <span>
            Demo workspace<small>Simulated environment</small>
          </span>
        </div>
        <span className="nav-label">WORKSPACE</span>
        <nav>
          {nav.map(([n, Icon]) => (
            <button
              key={n}
              onClick={() => go(n)}
              className={page === n ? "active" : ""}
            >
              <Icon size={18} />
              {n}
              {n === "Incidents" && data?.summary.active > 0 && (
                <span className="nav-count">{data.summary.active}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-info">
            <Shield size={16} />
            <span>
              Simulation mode<small>No live cloud connections</small>
            </span>
          </div>
          <span className="version">CloudPulse v1.0</span>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <button
            className="icon-button mobile-toggle"
            onClick={() => setMobile(!mobile)}
            aria-label="Toggle navigation"
          >
            <Menu />
          </button>
          <div className="breadcrumbs">
            Workspace <ChevronRight size={14} /> <span>{page}</span>
          </div>
          <div className="top-actions">
            <span className="environment">
              <i /> Demo environment
            </span>
            <button
              title="Refresh data"
              aria-label="Refresh data"
              className="icon-button"
              onClick={refresh}
              disabled={loading || busy}
            >
              <RefreshCw size={18} className={loading ? "spin" : ""} />
            </button>
          </div>
        </header>
        <main className="content">
          <div className="page-heading">
            <div>
              <h1>{page === "Overview" ? "Infrastructure overview" : page}</h1>
              <p>
                {
                  {
                    Overview:
                      "Monitor dependencies, investigate incidents and coordinate recovery.",
                    Services:
                      "Inspect service dependencies and operational health.",
                    Incidents:
                      "Investigate, prioritize and resolve reported failures.",
                    Deployments:
                      "Record releases and correlate changes with incidents.",
                  }[page]
                }
              </p>
            </div>
            <div className="heading-actions">
              {page === "Deployments" ? (
                <button
                  className="primary"
                  onClick={() => openModal("deployment")}
                >
                  <Plus size={17} /> Record deployment
                </button>
              ) : (
                <>
                  <button
                    className="secondary"
                    onClick={() => openModal("incident")}
                    disabled={!data}
                  >
                    <Plus size={16} /> Report incident
                  </button>
                  <button
                    className="primary"
                    onClick={() => openModal("simulate")}
                    disabled={!data}
                  >
                    <Play size={16} /> Simulate failure
                  </button>
                </>
              )}
            </div>
          </div>
          {error && !modal && (
            <div className="alert error">
              <AlertCircle size={18} />
              {error}
              <button onClick={() => setError("")} aria-label="Dismiss error">
                <X size={16} />
              </button>
            </div>
          )}
          {notice && (
            <div className="alert success">
              <CheckCircle2 size={17} />
              {notice}
              <button onClick={() => setNotice("")} aria-label="Dismiss notice">
                <X size={16} />
              </button>
            </div>
          )}
          {loading && !data ? (
            <div className="loading">Connecting to workspace…</div>
          ) : !data ? (
            <div className="panel empty">
              <AlertCircle size={26} />
              <p>
                Unable to load workspace. Check the API and MongoDB connection.
              </p>
              <button className="secondary" onClick={refresh}>
                Retry connection
              </button>
            </div>
          ) : (
            <>
              {page === "Overview" && (
                <>
                  <div className="metrics">
                    <Metric
                      label="Total services"
                      value={data.summary.total}
                      hint="Mapped dependencies"
                      icon={Server}
                      tone="blue"
                    />
                    <Metric
                      label="Healthy services"
                      value={data.summary.healthy}
                      hint={`${Math.round((data.summary.healthy / data.summary.total) * 100)}% of services`}
                      icon={CheckCircle2}
                      tone="green"
                    />
                    <Metric
                      label="Active incidents"
                      value={data.summary.active}
                      hint={`${data.summary.failed} failed service${data.summary.failed === 1 ? "" : "s"}`}
                      icon={TriangleAlert}
                      tone="red"
                    />
                    <Metric
                      label="Affected services"
                      value={data.summary.affected}
                      hint="Downstream impact"
                      icon={Network}
                      tone="amber"
                    />
                  </div>
                  <div className="overview-grid">
                    <Suspense
                      fallback={
                        <div className="panel loading">Loading topology…</div>
                      }
                    >
                      <ServiceGraph
                        services={data.services}
                        onSelect={openService}
                        path={path}
                        clearPath={() => setTrace(null)}
                      />
                    </Suspense>
                    <div className="right-stack">
                      <section className="panel health-panel">
                        <div className="panel-heading">
                          <div>
                            <h2>Service health</h2>
                            <p>Current status distribution</p>
                          </div>
                        </div>
                        <div className="donut">
                          <ResponsiveContainer width="100%" height={170}>
                            <PieChart>
                              <Pie
                                data={health}
                                dataKey="value"
                                innerRadius={56}
                                outerRadius={75}
                                stroke="#111827"
                                strokeWidth={3}
                                isAnimationActive={false}
                              >
                                {health.map((x) => (
                                  <Cell key={x.name} fill={x.color} />
                                ))}
                              </Pie>
                            </PieChart>
                          </ResponsiveContainer>
                          <div className="donut-center">
                            <strong>{data.summary.total}</strong>
                            <span>services</span>
                          </div>
                        </div>
                        <div className="health-legend">
                          {health.map((x) => (
                            <div key={x.name}>
                              <span>
                                <i style={{ background: x.color }} />
                                {x.name}
                              </span>
                              <strong>{x.value}</strong>
                            </div>
                          ))}
                        </div>
                      </section>
                      <section className="panel recent">
                        <div className="panel-heading">
                          <div>
                            <h2>Recent deployments</h2>
                            <p>Latest recorded changes</p>
                          </div>
                          <button
                            className="icon-button"
                            title="View deployments"
                            onClick={() => go("Deployments")}
                          >
                            <ArrowUpRight size={17} />
                          </button>
                        </div>
                        {data.deployments.slice(0, 3).map((d) => (
                          <div className="deploy-small" key={d.id}>
                            <span className="deploy-icon">
                              <GitBranch size={16} />
                            </span>
                            <div>
                              <strong>
                                {
                                  data.services.find(
                                    (s) => s.id === d.serviceId,
                                  )?.name
                                }
                              </strong>
                              <small>
                                {d.version} · {date(d.createdAt)}
                              </small>
                            </div>
                          </div>
                        ))}
                      </section>
                    </div>
                  </div>
                  <section className="panel">
                    <div className="panel-heading">
                      <div>
                        <h2>Recent incidents</h2>
                        <p>Latest reported and simulated failures</p>
                      </div>
                      <button
                        className="text-button blue"
                        onClick={() => go("Incidents")}
                      >
                        View all <ChevronRight size={15} />
                      </button>
                    </div>
                    <IncidentTable
                      items={data.incidents.slice(0, 5)}
                      services={data.services}
                      onSelect={openIncident}
                    />
                  </section>
                </>
              )}
              {page === "Services" && (
                <>
                  <Suspense
                    fallback={
                      <div className="panel loading">Loading topology…</div>
                    }
                  >
                    <ServiceGraph
                      services={data.services}
                      onSelect={openService}
                        path={path}
                        clearPath={() => setTrace(null)}
                    />
                  </Suspense>
                  <section className="panel">
                    <div className="panel-heading">
                      <h2>Service inventory</h2>
                      <span className="tag">
                        {data.services.length} services
                      </span>
                    </div>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Service</th>
                            <th>Category</th>
                            <th>Status</th>
                            <th>Criticality</th>
                            <th>Dependencies</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {data.services.map((s) => (
                            <tr key={s.id} onClick={() => openService(s.id)}>
                              <td>
                                <button
                                  className="text-button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openService(s.id);
                                  }}
                                >
                                  {s.name}
                                </button>
                              </td>
                              <td>{s.category}</td>
                              <td>
                                <Chip value={s.status} />
                              </td>
                              <td>
                                {["", "Low", "Medium", "High"][s.criticality]}
                              </td>
                              <td>{s.dependencies.length}</td>
                              <td>
                                <ChevronRight size={15} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              )}
              {page === "Incidents" && (
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Incident register</h2>
                    <span className="tag">{filtered.length} records</span>
                  </div>
                  <div className="filters">
                    <label className="search">
                      <Search size={17} />
                      <input
                        placeholder="Search incidents…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </label>
                    <label>
                      <span>Status</span>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value)}
                      >
                        {["All", "Open", "In Progress", "Resolved"].map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span>Severity</span>
                      <select
                        value={priority}
                        onChange={(e) => setPriority(e.target.value)}
                      >
                        {["All", "Critical", "High", "Medium", "Low"].map(
                          (s) => (
                            <option key={s}>{s}</option>
                          ),
                        )}
                      </select>
                    </label>
                  </div>
                  <IncidentTable
                    items={filtered}
                    services={data.services}
                    onSelect={openIncident}
                  />
                </section>
              )}
              {page === "Deployments" && (
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Deployment history</h2>
                    <span className="tag">
                      {data.deployments.length} releases
                    </span>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Service</th>
                          <th>Version</th>
                          <th>Release notes</th>
                          <th>Recorded at</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.deployments.map((d) => (
                          <tr key={d.id}>
                            <td>
                              {
                                data.services.find((s) => s.id === d.serviceId)
                                  ?.name
                              }
                            </td>
                            <td>
                              <code>{d.version}</code>
                            </td>
                            <td>{d.note}</td>
                            <td className="muted">{date(d.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </>
          )}
        </main>
      </div>
      {(selectedIncident || selectedService) && (
        <div className="drawer-backdrop" onClick={closeDetails}>
          <aside
            className="drawer"
            onClick={(e) => e.stopPropagation()}
            aria-label="Details"
          >
            <div className="drawer-header">
              <span>
                {selectedIncident ? "Incident details" : "Service details"}
              </span>
              <button
                className="icon-button"
                aria-label="Close details"
                onClick={closeDetails}
              >
                <X />
              </button>
            </div>
            {selectedIncident ? (
              <>
                <h2>{selectedIncident.title}</h2>
                <div className="chip-row">
                  <Chip value={selectedIncident.priority} />
                  <Chip value={selectedIncident.status} />
                </div>
                <p className="description">{selectedIncident.description}</p>
                <div className="detail-grid">
                  <div>
                    <small>Risk score</small>
                    <strong>{selectedIncident.score}/100</strong>
                  </div>
                  <div>
                    <small>Potential dependents</small>
                    <strong>{selectedIncident.affectedIds.length}</strong>
                  </div>
                </div>
                <h3>Blast radius</h3>
                <div className="affected-list">
                  {selectedIncident.affectedIds.length ? (
                    selectedIncident.affectedIds.map((id) => (
                      selectedIncident.status !== "Resolved" ? <button className="trace-action" key={id} onClick={() => showPath(selectedIncident.id, id)}>Trace to {data.services.find(s => s.id === id)?.name}</button> : <span key={id}>
                        <Network size={13} />
                        {data.services.find((s) => s.id === id)?.name}
                      </span>
                    ))
                  ) : (
                    <span>No downstream dependencies.</span>
                  )}
                </div>
                <h3>Deployment correlation</h3>
                {selectedIncident.relatedDeployment ? (
                  <div className="info-block">
                    <GitBranch size={18} />
                    <div>
                      <strong>
                        {selectedIncident.relatedDeployment.version} ·{" "}
                        {date(selectedIncident.relatedDeployment.createdAt)}
                      </strong>
                      <p>
                        Recent release on the same service. Timing suggests a
                        possible link, not a confirmed root cause.
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="muted">
                    No same-service deployment in the previous 60 minutes.
                  </p>
                )}
                <h3>Recovery checklist</h3>
                <ol className="recommendations">
                  {selectedIncident.recommendations.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ol>
                <h3>Activity timeline</h3>
                <div className="timeline">
                  {selectedIncident.events.map((e, i) => (
                    <div key={i}>
                      <i />
                      <span>
                        {e.status}
                        <small>{date(e.at)}</small>
                      </span>
                    </div>
                  ))}
                </div>
                <label className="field">
                  Incident status
                  <select
                    value={selectedIncident.status}
                    onChange={(e) =>
                      updateStatus(selectedIncident.id, e.target.value)
                    }
                    disabled={busy}
                  >
                    {["Open", "In Progress", "Resolved"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <div className="drawer-actions">
                  <button
                    className="secondary"
                    onClick={() => openModal("edit", { ...selectedIncident })}
                  >
                    Edit details
                  </button>
                  <button
                    className="secondary danger"
                    disabled={selectedIncident.status !== "Resolved" || busy}
                    onClick={() =>
                      openModal("delete", { id: selectedIncident.id })
                    }
                  >
                    <Trash2 size={15} /> Delete
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2>{selectedService.name}</h2>
                <Chip value={selectedService.status} />
                <p className="description">
                  {selectedService.category} service · Criticality{" "}
                  {selectedService.criticality}/3
                </p>
                {data.incidents.some(i => i.status !== "Resolved" && i.affectedIds.includes(selectedService.id)) && (
                  <section>
                    <h3>Why affected?</h3>
                    {data.incidents.filter(i => i.status !== "Resolved" && i.affectedIds.includes(selectedService.id)).map(i => (
                      <button className="trace-action" key={i.id} onClick={() => showPath(i.id, selectedService.id)}>
                        Trace from {data.services.find(s => s.id === i.serviceId)?.name}
                      </button>
                    ))}
                  </section>
                )}
                <h3>Upstream dependencies</h3>
                <div className="affected-list">
                  {selectedService.dependencies.length ? (
                    selectedService.dependencies.map((id) => (
                      <span key={id}>
                        {data.services.find((s) => s.id === id)?.name}
                      </span>
                    ))
                  ) : (
                    <span>No upstream dependency.</span>
                  )}
                </div>
                <h3>Direct consumers</h3>
                <div className="affected-list">
                  {data.services
                    .filter((s) => s.dependencies.includes(selectedService.id))
                    .map((s) => (
                      <span key={s.id}>{s.name}</span>
                    ))}
                  {!data.services.some((s) =>
                    s.dependencies.includes(selectedService.id),
                  ) && <span>No direct consumers.</span>}
                </div>
                <h3>Related incidents</h3>
                {data.incidents
                  .filter((i) => i.serviceId === selectedService.id)
                  .map((i) => (
                    <button
                      key={i.id}
                      className="detail-link"
                      onClick={() => openIncident(i.id)}
                    >
                      {i.title}
                      <ChevronRight size={15} />
                    </button>
                  ))}
                <button
                  className="primary full"
                  disabled={selectedService.status === "Failed"}
                  onClick={() =>
                    openModal("simulate", { serviceId: selectedService.id })
                  }
                >
                  <Play size={16} /> Simulate service failure
                </button>
              </>
            )}
          </aside>
        </div>
      )}
      {modal && (
        <div className="modal-backdrop" onClick={() => !busy && setModal(null)}>
          <form
            className="modal panel"
            onClick={(e) => e.stopPropagation()}
            onSubmit={submit}
          >
            <div className="panel-heading">
              <div>
                <h2>
                  {
                    {
                      simulate: "Simulate failure",
                      incident: "Report incident",
                      edit: "Edit incident",
                      deployment: "Record deployment",
                      delete: "Delete incident",
                    }[modal.type]
                  }
                </h2>
                <p>
                  {modal.type === "simulate"
                    ? "Creates a controlled failure in the demo workspace."
                    : modal.type === "delete"
                      ? "This resolved record will be permanently removed."
                      : "Enter the details below."}
                </p>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close dialog"
                disabled={busy}
                onClick={() => setModal(null)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="modal-fields">
              {!["edit", "delete"].includes(modal.type) && (
                <label className="field">
                  Service
                  <select
                    value={modal.serviceId}
                    onChange={(e) => change("serviceId", e.target.value)}
                    required
                  >
                    {data?.services.map((s) => (
                      <option value={s.id} key={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {["incident", "edit"].includes(modal.type) && (
                <>
                  <label className="field">
                    Title
                    <input
                      required
                      minLength={3}
                      maxLength={100}
                      value={modal.title}
                      onChange={(e) => change("title", e.target.value)}
                      placeholder="Brief incident summary"
                    />
                  </label>
                  <label className="field">
                    Description
                    <textarea
                      required
                      minLength={5}
                      maxLength={500}
                      value={modal.description}
                      onChange={(e) => change("description", e.target.value)}
                      rows={4}
                      placeholder="Describe what happened"
                    />
                  </label>
                </>
              )}
              {modal.type === "deployment" && (
                <>
                  <label className="field">
                    Version
                    <input
                      required
                      maxLength={40}
                      placeholder="v2.9.0"
                      value={modal.version}
                      onChange={(e) => change("version", e.target.value)}
                    />
                  </label>
                  <label className="field">
                    Release notes
                    <textarea
                      required
                      minLength={3}
                      maxLength={300}
                      value={modal.note}
                      onChange={(e) => change("note", e.target.value)}
                    />
                  </label>
                </>
              )}
              {error && <div className="alert error">{error}</div>}
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => setModal(null)}
              >
                Cancel
              </button>
              <button
                className={
                  modal.type === "delete" ? "primary delete-button" : "primary"
                }
                disabled={busy}
              >
                {busy
                  ? "Saving…"
                  : modal.type === "simulate"
                    ? "Run simulation"
                    : modal.type === "delete"
                      ? "Delete incident"
                      : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
export default App;
