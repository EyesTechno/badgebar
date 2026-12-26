// The MCP server: the same numbers as the page, for any MCP client. It only reads GitHub's public API.
import { readFileSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import * as z from "zod/v4";
import { reader } from "./account.js";
import { DELAYS, TEXTS } from "./i18n.js";
import { TOKEN, github } from "./mcp-github.js";
import { ACHIEVEMENTS, TIERS, hasTiers, isLate, known, parseUser, progress, summary } from "./progress.js";

const t = TEXTS.en;
const { version } = JSON.parse(readFileSync(new URL("package.json", import.meta.url)));

const TIER_NAMES = TIERS.map((tier) => tier.toLowerCase());

const INSTRUCTIONS =
  "Says how far a GitHub user is from each achievement of the profile. " +
  "Always say that the public counts can be lower than the real badge. " +
  "Never suggest activity that is made only to get a badge.";

const DESCRIPTION =
  "Says which GitHub profile achievements a person has by their public activity, in which tier, " +
  "and how much is left for the next one. " +
  "Use it for questions about GitHub badges or achievements, such as Pull Shark or Starstruck. " +
  "Only those two can be read: the other six need what someone sees on the profile, or a count from the person. " +
  "Not for organizations, and not for other statistics of an account.";

const NOTES = [
  "Pull Shark and Starstruck are public counts, so the real badge can be higher, " +
    "and what is left is at most what is said. " +
    "GitHub also counts private pull requests, repositories created in an organization and stars lost since then. " +
    "The profile shows the real tier.",
  "GitHub's API does not give the other achievements. " +
    "Without a count or a tier, they are unknown, not zero. " +
    "Anyone can see the badges on the profile, unless the person hides them: call again with what it shows, " +
    "in profile_tiers or, for a badge with a single tier, as 1 in counts.",
  "GitHub does not publish the tiers. These are observed by the community.",
  "Achievements come from real work. " +
    "GitHub does not allow inauthentic activity, such as issues opened only to close them.",
];

// An object with an optional value for each achievement.
const perAchievement = (achievements, schemaOf) =>
  z.strictObject(Object.fromEntries(achievements.map((one) => [one.id, schemaOf(one).optional()])));

const profileTiers = perAchievement(ACHIEVEMENTS.filter(hasTiers), () => z.enum(TIER_NAMES));
const givenCounts = perAchievement(
  ACHIEVEMENTS.filter((achievement) => !achievement.auto),
  (achievement) => {
    const most = hasTiers(achievement) ? Number.MAX_SAFE_INTEGER : 1;
    return z.number().int().min(0).max(most).describe(achievement.how);
  },
);

const INPUT = z.strictObject({
  username: z
    .string()
    .max(200)
    .describe('GitHub username of a person: "octocat", "@octocat" or the address of the profile'),
  profile_tiers: profileTiers
    .default({})
    .describe(
      "Tiers that the profile shows, only if someone looked. Never guess them. " +
        "A badge without a number is base, x2 is bronze, x3 is silver and x4 is gold",
    ),
  counts: givenCounts
    .default({})
    .describe(
      "Counts that the person gives for what GitHub's API does not say. " +
        "For those with a single tier, 1 is that they have it or the profile shows it. Never guess them",
    ),
});

const OUTPUT = z.object({
  login: z.string(),
  profile: z.string(),
  summary: z.string(),
  achievements: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      how: z.string(),
      status: z.enum(["unlocked", "not_yet", "not_by_public_count", "unknown"]),
      source: z
        .enum(["public_api", "given_count", "profile_tier"])
        .nullable()
        .describe(
          'Where the count comes from. With "profile_tier", it is the start of that tier, ' +
            "because the exact count is not known",
        ),
      count: z.number().int().nullable(),
      tier: z.enum(TIER_NAMES).nullable(),
      next_tier: z.enum(TIER_NAMES).nullable(),
      next_at: z.number().int().nullable(),
      left: z.number().int().nullable(),
      left_is_at_most: z.boolean().describe("The real number can be lower"),
      percent: z.number().int().nullable(),
    }),
  ),
  notes: z.array(z.string()),
});

function statusOf({ auto }, count, level) {
  if (count === undefined) return "unknown";
  if (level) return "unlocked";
  return auto ? "not_by_public_count" : "not_yet";
}

function sourceOf({ auto }, count, isFloor) {
  if (count === undefined) return null;
  if (isFloor) return "profile_tier";
  return auto ? "public_api" : "given_count";
}

function describeAchievement(achievement, person) {
  const { id, name, how, tiers } = achievement;
  const { count, isFloor, isAtMost } = known(achievement, person);
  const { level, next, left, percent } = progress(tiers, count);
  const isKnown = count !== undefined;
  // A tier by its index, or null for an achievement that has none and before the first or after the last.
  const tierAt = (index) => (hasTiers(achievement) ? (TIER_NAMES[index] ?? null) : null);
  return {
    id,
    name,
    how,
    status: statusOf(achievement, count, level),
    source: sourceOf(achievement, count, isFloor),
    count: isKnown ? count : null,
    tier: tierAt(level - 1),
    next_tier: tierAt(level),
    next_at: next,
    left: isKnown ? left : null,
    left_is_at_most: isKnown && next !== null && isAtMost,
    percent: isKnown ? percent : null,
  };
}

function describePerson({ login, counts }, own, seenTiers) {
  const levels = Object.entries(seenTiers).map(([id, tier]) => [id, TIER_NAMES.indexOf(tier)]);
  const person = { counts, own, tiers: Object.fromEntries(levels) };
  const { unlocked, unknown } = summary(person);
  const late = ACHIEVEMENTS.filter((achievement) => isLate(achievement, person)).map(({ name }) => name);
  const lateNote = `If the profile does not show the tier of ${late.join(", ")}: ${t.lateWhy} ${DELAYS}`;
  return {
    login,
    profile: `https://github.com/${login}`,
    summary: t.total(unlocked, ACHIEVEMENTS.length) + (unknown ? `, ${unknown} unknown` : ""),
    achievements: ACHIEVEMENTS.map((achievement) => describeAchievement(achievement, person)),
    notes: late.length ? [...NOTES, lateNote] : NOTES,
  };
}

// Runs one task at a time, as GitHub asks.
function createQueue() {
  let last = Promise.resolve();
  return (task) => {
    const result = last.then(task);
    last = result.catch(() => {});
    return result;
  };
}

function createServer(apiFor, inTurn) {
  // Standard output is only for messages of the protocol.
  const logger = { debug: () => {}, warn: (...all) => console.error(...all) };
  const server = new McpServer({ name: "badgebar", version }, { instructions: INSTRUCTIONS, logger });

  const answer = async ({ username, profile_tiers, counts }, signal) => {
    signal.throwIfAborted();
    const user = parseUser(username);
    if (!user) throw new Error('That is not a GitHub username. Write it like "octocat".');
    const found = await reader({ api: apiFor(signal), t }).load(user);
    const structuredContent = describePerson(found, counts, profile_tiers);
    return { content: [{ type: "text", text: JSON.stringify(structuredContent) }], structuredContent };
  };

  server.registerTool(
    "achievement_progress",
    {
      title: "Progress to each GitHub achievement",
      description: DESCRIPTION,
      inputSchema: INPUT,
      outputSchema: OUTPUT,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    (input, { mcpReq }) => inTurn(() => answer(input, mcpReq.signal)),
  );
  return server;
}

export function serve() {
  const apiFor = github(process.env[TOKEN]);
  const inTurn = createQueue();
  serveStdio(() => createServer(apiFor, inTurn));
}
