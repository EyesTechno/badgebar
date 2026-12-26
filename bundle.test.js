// What a release publishes. With the folder of an unpacked bundle in BUNDLE, it is that server that starts.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport, getDefaultEnvironment } from "@modelcontextprotocol/client/stdio";

const read = (file, folder = import.meta.dirname) => JSON.parse(readFileSync(join(folder, file)));
const folder = process.env.BUNDLE || import.meta.dirname, manifest = read("manifest.json", folder), REPO = "https://github.com/EyesTechno/badgebar";

test("the files of a release agree", () => {
  const { name, version, license, engines } = read("package.json"), lock = read("package-lock.json"), server = read("server.json"), [bundle, ...rest] = server.packages;
  assert.deepEqual([lock.version, lock.packages[""].version, manifest.version, server.version, bundle.version], Array(5).fill(version));
  assert.deepEqual([manifest.name, manifest.license, manifest.compatibility.runtimes.node], [name, license, engines.node]);
  // The registry tells capital letters apart, and takes 100 characters at most.
  assert.deepEqual([server.name, server.description, server.repository.url, rest.length], [`io.github.EyesTechno/${name}`, manifest.description, REPO, 0]);
  assert.ok(server.description.length <= 100);
  assert.equal(bundle.identifier, `${REPO}/releases/download/v${version}/${name}.mcpb`);
  assert.deepEqual(bundle.environmentVariables.map((one) => [one.name, one.isRequired, one.isSecret]), Object.keys(manifest.server.mcp_config.env).map((one) => [one, false, true]));
});

// Starts the server as a client that installs the bundle does. Only the network is not real.
async function start(t, given = {}) {
  const values = { __dirname: folder }, { command, args, env } = manifest.server.mcp_config;
  for (const [key, { default: value }] of Object.entries(manifest.user_config)) values[`user_config.${key}`] = given[key] ?? value;
  const fill = (text) => text.replace(/\$\{([^}]+)\}/g, (all, key) => { assert.notEqual(values[key], undefined, `${all} has no value`); return values[key]; });
  const transport = new StdioClientTransport({
    command, args: args.map(fill), stderr: "pipe",
    env: { ...getDefaultEnvironment(), ...Object.fromEntries(Object.entries(env).map(([key, value]) => [key, fill(value)])), NODE_OPTIONS: `--import=${new URL("./fake-github.js", import.meta.url).href}` },
  });
  let said = "";
  transport.stderr.on("data", (part) => { said += part; });
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(transport);
  t.after(() => client.close());
  return { client, tokens: () => Array.from(said.matchAll(/^ASKED (.*)$/gm), ([, one]) => JSON.parse(one).token) };
}

test("the server starts as the manifest says, with a token or without", async (t) => {
  for (const [given, sent] of [[{}, false], [{ token: "ghp_mine" }, true]]) {
    const { client, tokens } = await start(t, given), { tools } = await client.listTools();
    assert.equal(client.getServerVersion().version, manifest.version);
    assert.deepEqual(tools.map((tool) => tool.name), manifest.tools.map((tool) => tool.name));
    const result = await client.callTool({ name: "achievement_progress", arguments: { username: "octocat" } });
    assert.equal(result.structuredContent.summary, "1 of 8 unlocked, 6 unknown");
    assert.deepEqual(tokens(), [sent, sent, sent]);
  }
});
