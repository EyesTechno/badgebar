// Starts the real server and talks to it with the official client. Only the network is not real.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport, getDefaultEnvironment } from "@modelcontextprotocol/client/stdio";
import { ACHIEVEMENTS } from "./progress.js";

const CLI = join(import.meta.dirname, "cli.js");
const COMMAND = ["--import", new URL("./fake-github.js", import.meta.url).href, CLI, "mcp"];
const TOOL = "achievement_progress";

async function start(t, { env = {}, mode = "auto" } = {}) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: COMMAND,
    env: { ...getDefaultEnvironment(), ...env },
    stderr: "pipe",
  });
  let said = "";
  transport.stderr.on("data", (part) => {
    said += part;
  });
  const client = new Client({ name: "test", version: "1.0.0" }, { versionNegotiation: { mode } });
  await client.connect(transport);
  t.after(() => client.close());

  return {
    client,
    said: () => said,
    // What was asked to GitHub: { host, path, token }
    asked: () => Array.from(said.matchAll(/^ASKED (.*)$/gm), ([, json]) => JSON.parse(json)),
    // The answer of the tool, with "get" to find an achievement, or { error }.
    async call(args) {
      const { isError, content, structuredContent } = await client.callTool({ name: TOOL, arguments: args });
      if (isError) return { error: content[0].text };
      assert.deepEqual(JSON.parse(content[0].text), structuredContent);
      const get = (id) => structuredContent.achievements.find((one) => one.id === id);
      return { ...structuredContent, get };
    },
  };
}

for (const mode of ["auto", "legacy"]) {
  test(`lists one tool that only reads (${mode})`, async (t) => {
    const { client, asked } = await start(t, { mode });
    const { tools } = await client.listTools();
    assert.deepEqual(
      tools.map(({ name }) => name),
      [TOOL],
    );
    const { annotations, inputSchema } = tools[0];
    assert.deepEqual(annotations, {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    });
    assert.equal(inputSchema.additionalProperties, false);
    assert.deepEqual(inputSchema.required, ["username"]);
    const given = ACHIEVEMENTS.filter((achievement) => !achievement.auto).map(({ id }) => id);
    assert.deepEqual(Object.keys(inputSchema.properties.counts.properties), given);

    const { version } = JSON.parse(readFileSync(join(import.meta.dirname, "package.json")));
    assert.equal(client.getServerVersion().version, version);
    assert.match(client.getInstructions(), /can be lower than the real badge/);
    assert.deepEqual(asked(), []);
  });
}

test("says what is public, and that the rest is unknown", async (t) => {
  const { call, asked } = await start(t);
  const result = await call({ username: "https://github.com/octocat" });
  assert.equal(result.summary, "1 of 8 unlocked, 6 unknown");
  const { how, name, ...shark } = result.get("pull-shark");
  assert.deepEqual(shark, {
    id: "pull-shark",
    status: "unlocked",
    source: "public_api",
    count: 20,
    tier: "bronze",
    next_tier: "silver",
    next_at: 128,
    left: 108,
    left_is_at_most: true,
    percent: 15,
  });
  assert.equal(result.get("starstruck").status, "not_by_public_count");
  assert.equal(result.get("yolo").status, "unknown");
  assert.equal(result.get("yolo").count, null);

  const notes = result.notes.join("\n");
  assert.match(notes, /the real badge can be higher/);
  assert.match(notes, /Anyone can see the badges on the profile, unless the person hides them/);
  assert.match(notes, /observed by the community/);
  assert.match(notes, /does not allow inauthentic activity/);

  const host = "api.github.com";
  assert.deepEqual(asked(), [
    { host, path: "/users/octocat", token: false },
    { host, path: "/search/issues", token: false },
    { host, path: "/search/repositories", token: false },
  ]);
  await call({ username: "octocat" });
  assert.equal(asked().length, 3, "the answers are kept");
});

test("counts for someone without repositories, and does not search in them", async (t) => {
  const { call, asked } = await start(t);
  const { get } = await call({ username: "newcomer" });
  assert.equal(get("pull-shark").count, 1);
  assert.equal(get("starstruck").count, 0);
  assert.deepEqual(
    asked().map(({ path }) => path),
    ["/users/newcomer", "/search/issues"],
  );
});

test("starts from the tier on the profile, unless the count is higher", async (t) => {
  const { call } = await start(t);
  const { get } = await call({
    username: "octocat",
    profile_tiers: { "pull-shark": "silver", "galaxy-brain": "base" },
    counts: { pair: 48, yolo: 1, quickdraw: 0, "galaxy-brain": 5 },
  });
  const howFar = ({ source, left, left_is_at_most }) => ({ source, left, left_is_at_most });
  assert.deepEqual(howFar(get("pull-shark")), { source: "profile_tier", left: 896, left_is_at_most: true });
  assert.deepEqual(howFar(get("galaxy-brain")), { source: "given_count", left: 3, left_is_at_most: false });
  assert.equal(get("pair").tier, "gold");
  assert.equal(get("pair").next_at, null);
  assert.equal(get("yolo").status, "unlocked");
  assert.equal(get("yolo").tier, null);
  assert.equal(get("quickdraw").status, "not_yet");

  const champion = await call({ username: "monalisa", profile_tiers: { "pull-shark": "base" } });
  const shark = champion.get("pull-shark");
  assert.equal(shark.tier, "gold");
  assert.equal(shark.source, "public_api");
  assert.equal(shark.left_is_at_most, false);
});

test("explains a late badge only when a count reaches a tier that nobody saw", async (t) => {
  const { call } = await start(t);
  const lateNote = async (args) => {
    const { notes } = await call({ username: "octocat", ...args });
    return notes.find((note) => note.includes("discussions/203416"));
  };
  const counts = { pair: 1, yolo: 1 };
  const shark = /^If the profile does not show the tier of Pull Shark: .*cannot see the badge.*a week or more/;
  assert.match(await lateNote({}), shark);
  const both = await lateNote({ profile_tiers: { "pull-shark": "base" }, counts });
  assert.match(both, /the tier of Pull Shark, Pair Extraordinaire:/);
  assert.equal(await lateNote({ profile_tiers: { "pull-shark": "bronze", pair: "base" }, counts }), undefined);
});

test("refuses what it cannot use, and says why", async (t) => {
  const { client, call, asked } = await start(t);
  const username = "octocat";
  const refused = [
    [{}, /username/],
    [{ username: "a b" }, /not a GitHub username/],
    [{ username, other: 1 }, /other/],
    [{ username, counts: { "pull-shark": 5 } }, /pull-shark/],
    [{ username, counts: { yolo: 2 } }, /yolo/],
    [{ username, counts: { pair: -1 } }, /pair/],
    [{ username, profile_tiers: { yolo: "gold" } }, /yolo/],
    [{ username, profile_tiers: { pair: "x4" } }, /pair/],
  ];
  for (const [args, reason] of refused) assert.match((await call(args)).error, reason);
  assert.deepEqual(asked(), []);
  assert.match((await call({ username: "nobody" })).error, /GitHub has no user called nobody.*changed its name/);
  assert.match((await call({ username: "github" })).error, /is an organization/);
  await assert.rejects(client.callTool({ name: "nope", arguments: {} }), /nope/);
});

test("says when to ask again, and does not ask before", async (t) => {
  const { call, asked } = await start(t);
  const busy = await call({ username: "busy" });
  assert.match(busy.error, /Try again at \d{4}-.*Z\. That is in (49|50|51) seconds.*BADGEBAR_TOKEN/);

  // The search has its own limit, so only the profile is asked for.
  const afterBusy = asked().length;
  await call({ username: "octocat" });
  assert.deepEqual(
    asked()
      .slice(afterBusy)
      .map(({ path }) => path),
    ["/users/octocat"],
  );

  assert.match((await call({ username: "later" })).error, /in (29|30) seconds/);
  const afterLater = asked().length;
  assert.match((await call({ username: "monalisa" })).error, /request limit/);
  assert.equal(asked().length, afterLater);
});

test("does not use the token of other tools", async (t) => {
  const { call, asked } = await start(t, { env: { GITHUB_TOKEN: "ghp_other", GH_TOKEN: "ghp_other" } });
  await call({ username: "octocat" });
  assert.ok(asked().every(({ token }) => !token));
});

test("uses its own token, and never says it", async (t) => {
  const { call, asked, said } = await start(t, { env: { BADGEBAR_TOKEN: "ghp_mine" } });
  const accepted = await call({ username: "octocat" });
  const refused = await call({ username: "secret" });
  assert.ok(asked().every(({ token }) => token));
  assert.match(refused.error, /did not accept the token in BADGEBAR_TOKEN/);
  assert.doesNotMatch(JSON.stringify([accepted, refused]) + said(), /ghp_/);
});

test("does not start with a broken token, and does not say it", () => {
  const env = { ...getDefaultEnvironment(), BADGEBAR_TOKEN: "ghp_bad\nX: y" };
  const { status, stdout, stderr } = spawnSync(process.execPath, COMMAND, { env, encoding: "utf8", input: "" });
  assert.notEqual(status, 0);
  assert.match(stderr, /BADGEBAR_TOKEN is not a token/);
  assert.doesNotMatch(stderr + stdout, /ghp_bad/);
});

test(
  "ends when the client closes, also in the middle of a call, and writes only messages",
  { timeout: 20000 },
  async () => {
    const child = spawn(process.execPath, COMMAND, { env: getDefaultEnvironment() });
    const closed = new Promise((done) => child.on("close", done));
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (part) => {
      stdout += part;
    });
    child.stderr.on("data", (part) => {
      stderr += part;
    });
    const send = (message) => child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);

    const clientInfo = { name: "test", version: "1" };
    send({ id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo } });
    send({ method: "notifications/initialized" });
    child.stdin.write("this is not JSON\n");
    send({ id: 2, method: "tools/call", params: { name: TOOL, arguments: { username: "slow" } } });
    while (!stderr.includes("ASKED")) await new Promise((done) => setTimeout(done, 50));
    child.stdin.end();

    assert.equal(await closed, 0);
    for (const line of stdout.trim().split("\n")) assert.equal(JSON.parse(line).jsonrpc, "2.0");
  },
);

test("any other command says how to use it", () => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [CLI], { encoding: "utf8" });
  assert.equal(status, 2);
  assert.equal(stdout, "");
  assert.match(stderr, /badgebar mcp/);
});
