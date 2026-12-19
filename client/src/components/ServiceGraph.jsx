import { useEffect, useMemo } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  MarkerType,
  useReactFlow,
} from "@xyflow/react";
import {
  Box,
  ShieldCheck,
  Database,
  Network,
  AlertTriangle,
  Activity,
} from "lucide-react";
const icons = {
  Network,
  Identity: ShieldCheck,
  Compute: Box,
  Application: Activity,
  Messaging: Database,
};
function ServiceNode({ data }) {
  const Icon = icons[data.category] || Box;
  return (
    <div className={"graph-node " + data.status.toLowerCase()}>
      <Handle type="target" position={Position.Top} />
      <div className="node-icon">
        <Icon size={17} />
      </div>
      <div>
        <strong>{data.name}</strong>
        <small>{data.status}</small>
      </div>
      <span className="node-dot" />
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}
const nodeTypes = { service: ServiceNode };
function FitOnResize() {
  const { fitView } = useReactFlow();
  useEffect(() => {
    let timer;
    const resize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fitView({ padding: 0.1 }), 120);
    };
    window.addEventListener("resize", resize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", resize);
    };
  }, [fitView]);
  return null;
}
export default function ServiceGraph({ services, onSelect, path, clearPath }) {
  const { nodes, edges } = useMemo(
    () => ({
      nodes: services.map((s) => ({
        id: s.id,
        type: "service",
        position: { x: s.x, y: s.y * 0.78 },
        className: path.includes(s.id) ? "on-impact-path" : undefined,
        data: s,
        draggable: false,
      })),
      edges: services.flatMap((s) =>
        s.dependencies.map((dep) => {
          const upstream = services.find((n) => n.id === dep);
          const impacted =
            upstream?.status !== "Healthy" && s.status !== "Healthy";
          const index = path.indexOf(dep);
          const traced = index >= 0 && path[index + 1] === s.id;
          const stroke = traced ? "#73e6f5" : impacted && !path.length ? "#d58c36" : "#35465e";
          return {
            id: dep + "-" + s.id,
            source: dep,
            target: s.id,
            type: "default",
            style: {
              stroke,
              strokeWidth: traced ? 3.5 : 1.5,
            },
            markerEnd: {
              type: MarkerType.ArrowClosed,
              color: stroke,
            },
            animated: path.length ? traced : impacted,
          };
        }),
      ),
    }),
    [services, path],
  );
  return (
    <section className="panel topology">
      <div className="panel-heading">
        <div>
          <h2>Service topology</h2>
          <p>Dependency and failure propagation</p>
        </div>
        <span className="tag">
          <Network size={14} /> {services.length} nodes
        </span>
      </div>
      {path.length > 0 && (
        <div className="trace-panel" role="status">
          <div><strong>One impact path</strong><p>{path.map(id => services.find(s => s.id === id)?.name).join(" → ")}</p></div>
          <button className="trace-action" onClick={clearPath}>Clear path</button>
        </div>
      )}
      <div className="graph-legend">
        <span>
          <i className="dot healthy" />
          Healthy
        </span>
        <span>
          <i className="dot affected" />
          Affected
        </span>
        <span>
          <i className="dot failed" />
          Failed
        </span>
      </div>
      <div className="graph-area">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          nodesConnectable={false}
          elementsSelectable={false}
          onNodeClick={(_, node) => onSelect(node.id)}
          fitView
          fitViewOptions={{ padding: 0.1 }}
          minZoom={0.2}
          maxZoom={1.5}
          proOptions={{ hideAttribution: true }}
          colorMode="dark"
        >
          <FitOnResize />
          <Background color="#263247" gap={22} size={1} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      <div className="graph-footer">
        <AlertTriangle size={13} /> Arrows point from dependencies to their
        consumers. Select a node for details.
      </div>
    </section>
  );
}
