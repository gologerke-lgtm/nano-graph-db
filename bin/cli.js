#!/usr/bin/env node
const { createGraphServer } = require("../src/graph");
const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h")) {
  console.log("nano-graph-db v1.0.0\nUsage: nano-graph-db [--port 8260]");
  process.exit(0);
}
const idx = args.indexOf("--port");
const port = Number(idx !== -1 && args[idx + 1] ? args[idx + 1] : process.env.PORT || 8260);
createGraphServer().server.listen(port, () => console.log(`nano-graph-db listening on :${port}`));
