const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { PropertyGraph, createGraphServer } = require("../src/graph");

test("PropertyGraph adds nodes/edges, queries properties, and finds shortest path", () => {
  const g = new PropertyGraph();
  g.addNode("gw", "Service", { port: 8190 });
  g.addNode("auth", "Service", { port: 8250 });
  g.addNode("kv", "Service", { port: 8140 });
  g.addEdge("gw", "auth", "CALLS");
  g.addEdge("auth", "kv", "CALLS");

  assert.equal(g.findNodes({ label: "Service", where: { port: 8250 } }).length, 1);
  const path = g.shortestPath("gw", "kv", { type: "CALLS" });
  assert.equal(path.hops, 2);
  assert.deepEqual(path.nodes.map((n) => n.id), ["gw", "auth", "kv"]);
  assert.deepEqual(g.stats(), { nodes: 3, edges: 2 });
});

test("HTTP server inserts nodes/edges and queries shortest path", async () => {
  const { server } = createGraphServer();
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await fetch(`${base}/edges`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from: "n1", to: "n2", type: "NEXT" })
    });
    await fetch(`${base}/edges`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from: "n2", to: "n3", type: "NEXT" })
    });
    const res = await fetch(`${base}/path?from=n1&to=n3&type=NEXT`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.hops, 2);
  } finally { server.close(); }
});

test("CLI --help exits 0", () => {
  assert.match(execFileSync(process.execPath, ["bin/cli.js", "--help"], { encoding: "utf8" }), /nano-graph-db v1\.0\.0/);
});
