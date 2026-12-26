#!/usr/bin/env node
const [command, ...rest] = process.argv.slice(2);
if (command === "mcp" && !rest.length) (await import("./mcp.js")).serve();
else {
  console.error("Usage: badgebar mcp\n\nStarts an MCP server over stdio. It says how far a GitHub user is from each profile achievement.\nThe page does the same: https://eyestechno.github.io/badgebar/");
  process.exitCode = command === "--help" ? 0 : 2;
}
