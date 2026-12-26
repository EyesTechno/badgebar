// Starts the real server and talks to it with the official client. Only the network is not real.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport, getDefaultEnvironment } from "@modelcontextprotocol/client/stdio";
import { ACHIEVEMENTS } from "./progress.js";

const cli = join(import.meta.dirname, "cli.js"), command = ["--import", new URL("./fake-github.js", import.meta.url).href, cli, "mcp"];

async function start(t, { env = {}, mode = "auto" } = {}) {
  const client = new Client({ name: "test", version: "1.0.0" }, { versionNegotiation: { mode } });
  const transport = new StdioClientTransport({ command: process.execPath, args: command, env: { ...getDefaultEnvironment(), ...env }, stderr: "pipe" });
  let said = "";
  transport.stderr.on("data", (part) => { said += part; });
  await client.connect(transport);
  t.after(() => client.close());
  const call = async (args) => {
    const result = await client.callTool({ name: "achievement_progress", arguments: args });
    if (result.isError) return { error: result.content[0].text };
    assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
    return { ...result.structuredContent, get: (id) => result.structuredContent.achievements.find((one) => one.id === id) };
  };
  return { client, call, said: () => said, asked: () => Array.from(said.matchAll(/^ASKED (.*)$/gm), ([, one]) => JSON.parse(one)) };
}

for (const mode of ["auto", "legacy"]) test(`lists one tool that only reads (${mode})`, async (t) => {
  const { client, asked } = await start(t, { mode }), { tools: [tool, ...rest] } = await client.listTools();
  assert.deepEqual([tool.name, rest.length], ["achievement_progress", 0]);
  assert.deepEqual(tool.annotations, { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true });
  assert.deepEqual([tool.inputSchema.additionalProperties, tool.inputSchema.required], [false, ["username"]]);
  assert.deepEqual(Object.keys(tool.inputSchema.properties.counts.properties), ACHIEVEMENTS.filter((a) => !a.auto).map((a) => a.id));
  assert.equal(client.getServerVersion().version, JSON.parse(readFileSync(join(import.meta.dirname, "package.json"))).version);
  assert.match(client.getInstructions(), /can be lower than the real badge/);
  assert.deepEqual(asked(), []);
});

test("says what is public, and that the rest is unknown", async (t) => {
  const { call, asked } = await start(t), result = await call({ username: "https://github.com/octocat" });
  assert.equal(result.summary, "1 of 8 unlocked, 6 unknown");
  const { how, name, ...shark } = result.get("pull-shark");
  assert.deepEqual(shark, { id: "pull-shark", status: "unlocked", source: "public_api", count: 20, tier: "bronze", next_tier: "silver", next_at: 128, left: 108, left_is_at_most: true, percent: 15 });
  assert.equal(result.get("starstruck").status, "not_by_public_count");
  assert.deepEqual([result.get("yolo").status, result.get("yolo").count], ["unknown", null]);
  for (const warning of [/the real badge can be higher/, /observed by the community/, /does not allow inauthentic activity/]) assert.match(result.notes.join("\n"), warning);
  assert.deepEqual(asked().map((one) => [one.host, one.path, one.token]), [["api.github.com", "/users/octocat", false], ["api.github.com", "/search/issues", false], ["api.github.com", "/search/repositories", false]]);
  await call({ username: "octocat" });
  assert.equal(asked().length, 3, "the answers are kept");
});

test("starts from the tier on the profile, unless the count is higher", async (t) => {
  const { call } = await start(t), result = await call({ username: "octocat", profile_tiers: { "pull-shark": "silver", "galaxy-brain": "base" }, counts: { pair: 48, yolo: 1, quickdraw: 0, "galaxy-brain": 5 } });
  assert.deepEqual([result.get("pull-shark").source, result.get("pull-shark").left, result.get("pull-shark").left_is_at_most], ["profile_tier", 896, true]);
  assert.deepEqual([result.get("galaxy-brain").source, result.get("galaxy-brain").left, result.get("galaxy-brain").left_is_at_most], ["given_count", 3, false]);
  assert.deepEqual([result.get("pair").tier, result.get("pair").next_at], ["gold", null]);
  assert.deepEqual([result.get("yolo").status, result.get("yolo").tier, result.get("quickdraw").status], ["unlocked", null, "not_yet"]);
  const best = (await call({ username: "monalisa", profile_tiers: { "pull-shark": "base" } })).get("pull-shark");
  assert.deepEqual([best.tier, best.source, best.left_is_at_most], ["gold", "public_api", false]);
});

test("explains a late badge only when a count reaches a tier that nobody saw", async (t) => {
  const { call } = await start(t), late = async (args) => (await call({ username: "octocat", ...args })).notes.find((note) => note.includes("discussions/203416"));
  assert.match(await late({}), /^If the profile does not show the tier of Pull Shark: .*cannot see the badge.*a week or more/);
  assert.match(await late({ profile_tiers: { "pull-shark": "base" }, counts: { pair: 1, yolo: 1 } }), /the tier of Pull Shark, Pair Extraordinaire:/);
  assert.equal(await late({ profile_tiers: { "pull-shark": "bronze", pair: "base" }, counts: { pair: 1, yolo: 1 } }), undefined);
});

test("refuses what it cannot use, and says why", async (t) => {
  const { client, call, asked } = await start(t);
  for (const [args, error] of [[{}, /username/], [{ username: "a b" }, /not a GitHub username/], [{ username: "octocat", other: 1 }, /other/], [{ username: "octocat", counts: { "pull-shark": 5 } }, /pull-shark/], [{ username: "octocat", counts: { yolo: 2 } }, /yolo/], [{ username: "octocat", counts: { pair: -1 } }, /pair/], [{ username: "octocat", profile_tiers: { yolo: "gold" } }, /yolo/], [{ username: "octocat", profile_tiers: { pair: "x4" } }, /pair/]]) assert.match((await call(args)).error, error);
  assert.deepEqual(asked(), []);
  assert.match((await call({ username: "nobody" })).error, /does not exist/);
  assert.match((await call({ username: "github" })).error, /is an organization/);
  await assert.rejects(client.callTool({ name: "nope", arguments: {} }), /nope/);
});

test("says when to ask again, and does not ask before", async (t) => {
  const { call, asked } = await start(t);
  assert.match((await call({ username: "busy" })).error, /Try again at \d{4}-.*Z\. That is in (49|50|51) seconds.*BADGEBAR_TOKEN/);
  await call({ username: "octocat" });
  // The search has its own limit, so only the profile is asked for.
  assert.deepEqual(asked().slice(3).map((one) => one.path), ["/users/octocat"]);
  assert.match((await call({ username: "later" })).error, /in (29|30) seconds/);
  const before = asked().length;
  assert.match((await call({ username: "monalisa" })).error, /request limit/);
  assert.equal(asked().length, before);
});

test("uses a token only if it is given on purpose, and never says it", async (t) => {
  const plain = await start(t, { env: { GITHUB_TOKEN: "ghp_other", GH_TOKEN: "ghp_other" } });
  await plain.call({ username: "octocat" });
  assert.ok(plain.asked().every((one) => !one.token));
  const mine = await start(t, { env: { BADGEBAR_TOKEN: "ghp_mine" } }), result = JSON.stringify([await mine.call({ username: "octocat" }), await mine.call({ username: "secret" })]);
  assert.ok(mine.asked().every((one) => one.token));
  assert.match(result, /did not accept the token in BADGEBAR_TOKEN/);
  assert.doesNotMatch(result + mine.said(), /ghp_/);
  const bad = spawnSync(process.execPath, command, { env: { ...getDefaultEnvironment(), BADGEBAR_TOKEN: "ghp_bad\nX: y" }, encoding: "utf8", input: "" });
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /BADGEBAR_TOKEN is not a token/);
  assert.doesNotMatch(bad.stderr + bad.stdout, /ghp_bad/);
});

test("ends when the client closes, even in the middle of a call, and writes only messages", { timeout: 20000 }, async () => {
  const child = spawn(process.execPath, command, { env: getDefaultEnvironment() }), end = new Promise((done) => child.on("close", done));
  let out = "", error = "";
  child.stdout.on("data", (part) => { out += part; });
  child.stderr.on("data", (part) => { error += part; });
  const send = (message) => child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  send({ id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } } });
  send({ method: "notifications/initialized" });
  child.stdin.write("this is not JSON\n");
  send({ id: 2, method: "tools/call", params: { name: "achievement_progress", arguments: { username: "slow" } } });
  while (!error.includes("ASKED")) await new Promise((done) => setTimeout(done, 50));
  child.stdin.end();
  assert.equal(await end, 0);
  for (const line of out.trim().split("\n")) assert.equal(JSON.parse(line).jsonrpc, "2.0");
});

test("any other command says how to use it", () => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [cli], { encoding: "utf8" });
  assert.deepEqual([status, stdout], [2, ""]);
  assert.match(stderr, /badgebar mcp/);
});
