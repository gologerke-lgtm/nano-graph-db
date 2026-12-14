const http = require("node:http");

class PropertyGraph {
  constructor() {
    this.nodes = new Map();
    this.outEdges = new Map();
    this.inEdges = new Map();
  }

  addNode(id, label = "Node", props = {}) {
    const key = String(id);
    const node = { id: key, label, props: { ...props } };
    this.nodes.set(key, node);
    if (!this.outEdges.has(key)) this.outEdges.set(key, []);
    if (!this.inEdges.has(key)) this.inEdges.set(key, []);
    return node;
  }

  getNode(id) {
    return this.nodes.get(String(id)) || null;
  }

  addEdge(from, to, type = "LINKS_TO", props = {}) {
    const src = String(from);
    const dst = String(to);
    if (!this.nodes.has(src)) this.addNode(src);
    if (!this.nodes.has(dst)) this.addNode(dst);
    const edge = { from: src, to: dst, type, props: { ...props } };
    this.outEdges.get(src).push(edge);
    this.inEdges.get(dst).push(edge);
    return edge;
  }

  neighbors(id, { direction = "out", type = null } = {}) {
    const key = String(id);
    const edges = direction === "in"
      ? (this.inEdges.get(key) || [])
      : direction === "both"
        ? [...(this.outEdges.get(key) || []), ...(this.inEdges.get(key) || [])]
        : (this.outEdges.get(key) || []);
    const filtered = type ? edges.filter((e) => e.type === type) : edges;
    return filtered.map((edge) => {
      const targetId = edge.from === key && direction !== "in" ? edge.to : edge.from;
      return { edge, node: this.nodes.get(targetId) };
    });
  }

  shortestPath(startId, endId, { type = null } = {}) {
    const start = String(startId);
    const end = String(endId);
    if (!this.nodes.has(start) || !this.nodes.has(end)) return null;
    if (start === end) return { nodes: [this.nodes.get(start)], edges: [], hops: 0 };

    const queue = [start];
    const visited = new Set([start]);
    const parent = new Map();

    while (queue.length > 0) {
      const curr = queue.shift();
      for (const { edge, node } of this.neighbors(curr, { direction: "out", type })) {
        if (!node || visited.has(node.id)) continue;
        visited.add(node.id);
        parent.set(node.id, { prev: curr, edge });
        if (node.id === end) {
          const pathNodes = [this.nodes.get(end)];
          const pathEdges = [];
          let trace = end;
          while (parent.has(trace)) {
            const step = parent.get(trace);
            pathEdges.unshift(step.edge);
            pathNodes.unshift(this.nodes.get(step.prev));
            trace = step.prev;
          }
          return { nodes: pathNodes, edges: pathEdges, hops: pathEdges.length };
        }
        queue.push(node.id);
      }
    }
    return null;
  }

  findNodes({ label = null, where = {} } = {}) {
    const results = [];
    for (const node of this.nodes.values()) {
      if (label && node.label !== label) continue;
      let match = true;
      for (const [k, v] of Object.entries(where)) {
        if (node.props[k] !== v) { match = false; break; }
      }
      if (match) results.push(node);
    }
    return results;
  }

  stats() {
    let edgeCount = 0;
    for (const list of this.outEdges.values()) edgeCount += list.length;
    return { nodes: this.nodes.size, edges: edgeCount };
  }
}

function createGraphServer(options = {}) {
  const graph = options.graph || new PropertyGraph();
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    const send = (code, data) => {
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };

    if (req.method === "GET" && url.pathname === "/health") {
      return send(200, { ok: true, service: "nano-graph-db", ...graph.stats() });
    }
    if (req.method === "GET" && url.pathname === "/path") {
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");
      const type = url.searchParams.get("type") || null;
      if (!from || !to) return send(400, { error: "Missing from or to query parameter" });
      const path = graph.shortestPath(from, to, { type });
      return path ? send(200, path) : send(404, { error: "No path found" });
    }
    if (req.method === "POST" && (url.pathname === "/nodes" || url.pathname === "/edges")) {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        let parsed;
        try { parsed = JSON.parse(body || "{}"); } catch { return send(400, { error: "Invalid JSON" }); }
        if (url.pathname === "/nodes") {
          if (!parsed.id) return send(400, { error: "Missing node id" });
          return send(201, graph.addNode(parsed.id, parsed.label, parsed.props));
        }
        if (!parsed.from || !parsed.to) return send(400, { error: "Missing from or to" });
        return send(201, graph.addEdge(parsed.from, parsed.to, parsed.type, parsed.props));
      });
      return;
    }
    return send(404, { error: "Not Found" });
  });
  return { server, graph };
}

module.exports = { PropertyGraph, createGraphServer };
