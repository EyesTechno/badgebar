// The MCP server: the same numbers as the page, for any MCP client. It only reads GitHub's public API.
import { readFileSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import * as z from "zod/v4";
import { reader } from "./account.js";
import { DELAYS, TEXTS } from "./i18n.js";
import { ACHIEVEMENTS, TIERS, ahead, parseUser, progress, standing } from "./progress.js";

const VARIABLE = "BADGEBAR_TOKEN", KEPT = 600000, MOST = 2e6, t = TEXTS.en;
const { version } = JSON.parse(readFileSync(new URL("package.json", import.meta.url)));

// Asks GitHub. Answers are kept for 10 minutes, as on the page, and after a limit nothing is asked until it ends.
function github(token = "") {
  // The text of the error of a bad header would have the token in it.
  if (/[^\x21-\x7e]/.test(token)) throw new Error(`${VARIABLE} is not a token: it has spaces or other characters that no token has.`);
  // The search has its own limit, apart from the rest.
  const kept = new Map(), until = { search: 0, core: 0 };
  const limited = (part) => new Error(`${t.limit(new Date(until[part]).toISOString())} That is in ${Math.ceil((until[part] - Date.now()) / 1000)} seconds, and asking before does not help.${token ? "" : ` Whoever runs this server can set ${VARIABLE} to have a higher limit.`}`);

  return (signal) => async (path, slim = (data) => data) => {
    const hit = kept.get(path), part = path.startsWith("search/") ? "search" : "core";
    if (hit && Date.now() - hit.at < KEPT) return hit.data;
    if (Date.now() < until[part]) throw limited(part);
    let answer, text = "";
    try {
      answer = await fetch("https://api.github.com/" + path, { headers: { Accept: "application/vnd.github+json", "User-Agent": "badgebar", ...(token && { Authorization: `Bearer ${token}` }) }, signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]) });
      const decoder = new TextDecoder();
      for await (const piece of answer.body ?? []) if ((text += decoder.decode(piece, { stream: true })).length > MOST) break;
    } catch { throw new Error(signal.aborted ? "The call was cancelled." : t.offline); }
    if (answer.status === 404) throw new Error(t.missing);
    if (answer.status === 401) throw new Error(`GitHub did not accept the token in ${VARIABLE}. Change it, or take it out to ask without one.`);
    if (answer.status === 403 || answer.status === 429) {
      const wait = Number(answer.headers.get("retry-after")) * 1000, reset = answer.headers.get("x-ratelimit-remaining") === "0" ? Number(answer.headers.get("x-ratelimit-reset")) * 1000 : 0;
      // Without a time, GitHub asks to wait for a minute at least.
      until[part] = wait > 0 ? Date.now() + wait : reset > Date.now() ? reset : Date.now() + 60000;
      throw limited(part);
    }
    if (!answer.ok || text.length > MOST) throw new Error(t.failed);
    const data = slim(JSON.parse(text));
    kept.delete(path);
    kept.set(path, { at: Date.now(), data });
    if (kept.size > 100) kept.delete(kept.keys().next().value);
    return data;
  };
}

const NAMES = TIERS.map((tier) => tier.toLowerCase());
const NOTES = [
  "Pull Shark and Starstruck are public counts, so the real badge can be higher, and what is left is at most what is said. GitHub also counts private pull requests, repositories created in an organization and stars lost since then. The profile shows the real tier.",
  "GitHub's API does not give the other achievements. Without a count or a tier from the person, they are unknown, not zero.",
  "GitHub does not publish the tiers. These are observed by the community.",
  "Achievements come from real work. GitHub does not allow inauthentic activity, such as issues opened only to close them.",
];

const optional = (list, schema) => z.strictObject(Object.fromEntries(list.map((a) => [a.id, schema(a).optional()])));
const INPUT = z.strictObject({
  username: z.string().max(200).describe('GitHub username of a person: "octocat", "@octocat" or the address of the profile'),
  profile_tiers: optional(ACHIEVEMENTS.filter((a) => a.tiers.length > 1), () => z.enum(NAMES)).default({}).describe("Tiers that someone sees on the profile, only if they said it. A badge without a number is base, x2 is bronze, x3 is silver and x4 is gold"),
  counts: optional(ACHIEVEMENTS.filter((a) => !a.auto), (a) => z.number().int().min(0).max(a.tiers.length > 1 ? Number.MAX_SAFE_INTEGER : 1).describe(a.how)).default({}).describe("Counts that the person gives for what GitHub's API does not say. For those with a single tier, 1 is that they have it. Never guess them"),
});
const OUTPUT = z.object({
  login: z.string(), profile: z.string(), summary: z.string(),
  achievements: z.array(z.object({
    id: z.string(), name: z.string(), how: z.string(),
    status: z.enum(["unlocked", "not_yet", "not_by_public_count", "unknown"]),
    source: z.enum(["public_api", "given_count", "profile_tier"]).nullable().describe('Where the count comes from. With "profile_tier", it is the start of that tier, because the exact count is not known'),
    count: z.number().int().nullable(), tier: z.enum(NAMES).nullable(), next_tier: z.enum(NAMES).nullable(), next_at: z.number().int().nullable(),
    left: z.number().int().nullable(), left_is_at_most: z.boolean().describe("The real number can be lower"), percent: z.number().int().nullable(),
  })),
  notes: z.array(z.string()),
});

function describe({ login, counts }, own = {}, seen = {}) {
  const achievements = ACHIEVEMENTS.map((a) => {
    const { n, floor } = standing(a.tiers, a.auto ? counts[a.id] : own[a.id], NAMES.indexOf(seen[a.id])), many = a.tiers.length > 1, base = { id: a.id, name: a.name, how: a.how };
    if (n === undefined) return { ...base, status: "unknown", source: null, count: null, tier: null, next_tier: many ? NAMES[0] : null, next_at: a.tiers[0], left: null, left_is_at_most: false, percent: null };
    const { level, next, left, percent } = progress(a.tiers, n);
    return {
      ...base, status: level ? "unlocked" : a.auto ? "not_by_public_count" : "not_yet", source: floor ? "profile_tier" : a.auto ? "public_api" : "given_count",
      count: n, tier: many && level ? NAMES[level - 1] : null, next_tier: many && next !== null ? NAMES[level] : null, next_at: next, left, left_is_at_most: next !== null && (!!a.auto || floor), percent,
    };
  });
  const late = ACHIEVEMENTS.filter((a) => ahead(a.tiers, a.auto ? counts[a.id] : own[a.id], NAMES.indexOf(seen[a.id]))).map((a) => a.name);
  const notes = late.length ? [...NOTES, `If the profile does not show the tier of ${late.join(", ")}: ${t.lateWhy} ${DELAYS}`] : NOTES;
  const blank = achievements.filter((one) => one.status === "unknown").length;
  return { login, profile: `https://github.com/${login}`, summary: t.total(achievements.filter((one) => one.status === "unlocked").length, ACHIEVEMENTS.length) + (blank ? `, ${blank} unknown` : ""), achievements, notes };
}

export function serve() {
  const ask = github(process.env[VARIABLE]);
  // One call at a time, as GitHub asks.
  let last = Promise.resolve();
  serveStdio(() => {
    const server = new McpServer({ name: "badgebar", version }, {
      instructions: "Says how far a GitHub user is from each achievement of the profile. Always say that the public counts can be lower than the real badge. Never suggest activity that is made only to get a badge.",
      logger: { debug: () => {}, warn: (...all) => console.error(...all) },
    });
    server.registerTool("achievement_progress", {
      title: "Progress to each GitHub achievement",
      description: "Says which GitHub profile achievements a person has by their public activity, in which tier, and how much is left for the next one. Use it for questions about GitHub badges or achievements, such as Pull Shark or Starstruck. Only those two can be read: the other six need a count or a tier that the person says. Not for organizations, and not for other statistics of an account.",
      inputSchema: INPUT, outputSchema: OUTPUT,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    }, ({ username, profile_tiers, counts }, { mcpReq: { signal } }) => {
      const run = last.then(async () => {
        signal.throwIfAborted();
        const user = parseUser(username);
        if (!user) throw new Error('That is not a GitHub username. Write it like "octocat".');
        const structuredContent = describe(await reader({ api: ask(signal), t }).load(user), counts, profile_tiers);
        return { content: [{ type: "text", text: JSON.stringify(structuredContent) }], structuredContent };
      });
      last = run.catch(() => {});
      return run;
    });
    return server;
  });
}
