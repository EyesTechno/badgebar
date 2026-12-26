// What a release publishes. With the folder of an unpacked bundle in BUNDLE, it is that server that starts.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport, getDefaultEnvironment } from "@modelcontextprotocol/client/stdio";

const REPOSITORY = "https://github.com/EyesTechno/badgebar";
const root = import.meta.dirname;
const folder = process.env.BUNDLE || root;
const readJson = (...path) => JSON.parse(readFileSync(join(...path)));
const manifest = readJson(folder, "manifest.json");

test("the files of a release agree", () => {
  const { name, version, license, engines } = readJson(root, "package.json");
  const lock = readJson(root, "package-lock.json");
  const server = readJson(root, "server.json");
  assert.equal(server.packages.length, 1);
  const [bundle] = server.packages;

  const versions = [lock.version, lock.packages[""].version, manifest.version, server.version, bundle.version];
  assert.deepEqual(versions, Array(5).fill(version));
  assert.equal(manifest.name, name);
  assert.equal(manifest.license, license);
  assert.equal(manifest.compatibility.runtimes.node, engines.node);

  // The registry tells capital letters apart, and takes 100 characters at most.
  assert.equal(server.name, `io.github.EyesTechno/${name}`);
  assert.equal(server.description, manifest.description);
  assert.ok(server.description.length <= 100);
  assert.equal(server.repository.url, REPOSITORY);
  assert.equal(bundle.identifier, `${REPOSITORY}/releases/download/v${version}/${name}.mcpb`);

  const variables = bundle.environmentVariables;
  assert.deepEqual(
    variables.map(({ name }) => name),
    Object.keys(manifest.server.mcp_config.env),
  );
  assert.ok(variables.every(({ isRequired, isSecret }) => isRequired === false && isSecret === true));
});

// The command of the manifest, with its ${...} filled in as a client does. "settings" are what the person wrote.
function filledCommand(settings) {
  const values = { __dirname: folder };
  for (const [key, { default: usual }] of Object.entries(manifest.user_config)) {
    values[`user_config.${key}`] = settings[key] ?? usual;
  }
  const fill = (text) =>
    text.replace(/\$\{([^}]+)\}/g, (all, key) => {
      assert.notEqual(values[key], undefined, `${all} has no value`);
      return values[key];
    });
  const { command, args, env } = manifest.server.mcp_config;
  const filledEnv = Object.fromEntries(Object.entries(env).map(([key, value]) => [key, fill(value)]));
  return { command, args: args.map(fill), env: filledEnv };
}

// Starts the server as a client that installs the bundle does. Only the network is not real.
async function start(t, settings) {
  const { command, args, env } = filledCommand(settings);
  const fakeNetwork = `--import=${new URL("./fake-github.js", import.meta.url).href}`;
  const transport = new StdioClientTransport({
    command,
    args,
    env: { ...getDefaultEnvironment(), ...env, NODE_OPTIONS: fakeNetwork },
    stderr: "pipe",
  });
  let said = "";
  transport.stderr.on("data", (part) => {
    said += part;
  });
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(transport);
  t.after(() => client.close());
  const sentTokens = () => Array.from(said.matchAll(/^ASKED (.*)$/gm), ([, json]) => JSON.parse(json).token);
  return { client, sentTokens };
}

test("the server starts as the manifest says, with a token or without", async (t) => {
  const cases = [
    { settings: {}, hasToken: false },
    { settings: { token: "ghp_mine" }, hasToken: true },
  ];
  for (const { settings, hasToken } of cases) {
    const { client, sentTokens } = await start(t, settings);
    const { tools } = await client.listTools();
    assert.equal(client.getServerVersion().version, manifest.version);
    assert.deepEqual(
      tools.map(({ name }) => name),
      manifest.tools.map(({ name }) => name),
    );
    const result = await client.callTool({ name: "achievement_progress", arguments: { username: "octocat" } });
    assert.equal(result.structuredContent.summary, "1 of 8 unlocked, 6 unknown");
    assert.deepEqual(sentTokens(), [hasToken, hasToken, hasToken]);
  }
});
