#!/usr/bin/env node
const USAGE = `Usage: badgebar mcp

Starts an MCP server over stdio. It says how far a GitHub user is from each profile achievement.
The page does the same: https://eyestechno.github.io/badgebar/`;

const [command, ...rest] = process.argv.slice(2);
if (command === "mcp" && !rest.length) {
  const { serve } = await import("./mcp.js");
  serve();
} else {
  console.error(USAGE);
  process.exitCode = command === "--help" ? 0 : 2;
}
