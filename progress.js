// Tier thresholds are observed by the community: GitHub does not publish them.
export const TIERS = ["Base", "Bronze", "Silver", "Gold"];

// "auto" is for the ones that GitHub's public API can count.
export const ACHIEVEMENTS = [
  { id: "pull-shark", name: "Pull Shark", how: "Get your pull requests merged", tiers: [2, 16, 128, 1024], auto: true },
  {
    id: "starstruck",
    name: "Starstruck",
    how: "Earn stars on a single repository",
    tiers: [16, 128, 512, 4096],
    auto: true,
  },
  { id: "pair", name: "Pair Extraordinaire", how: "Co-author commits in merged pull requests", tiers: [1, 10, 24, 48] },
  { id: "galaxy-brain", name: "Galaxy Brain", how: "Get answers accepted in Discussions", tiers: [2, 8, 16, 32] },
  { id: "quickdraw", name: "Quickdraw", how: "Close an issue or pull request within 5 minutes", tiers: [1] },
  { id: "yolo", name: "YOLO", how: "Merge a pull request without a review", tiers: [1] },
  { id: "sponsor", name: "Public Sponsor", how: "Sponsor someone through GitHub Sponsors", tiers: [1] },
  {
    id: "finishing-touch",
    name: "Finishing Touch",
    how: "Improve GitHub's own interface with merged pull requests",
    tiers: [1, 4, 16, 32],
  },
];

// Without tiers, an achievement is a tick: someone has it or not.
export const hasTiers = (achievement) => achievement.tiers.length > 1;

// Accepts "octocat", "@octocat" or a profile URL. Returns "" when it is not a valid username.
// Old accounts can end in a hyphen or have two in a row, so both are accepted.
export function parseUser(input) {
  const path = String(input)
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "")
    .replace(/^@/, "");
  const name = path.split(/[/?#]/)[0];
  return /^[a-z\d][a-z\d-]{0,38}$/i.test(name) ? name : "";
}

export function progress(tiers, count) {
  const level = tiers.filter((tier) => count >= tier).length;
  const next = tiers[level] ?? null;
  if (next === null) return { level, next, left: 0, percent: 100 };
  return { level, next, left: next - count, percent: Math.floor((count / next) * 100) };
}

// Whether the count reaches a tier above the one seen on the profile (its index).
// A tick is not a count: it says that the badge is there.
export const isAhead = (tiers, count, tier = -1) => tiers.length > 1 && progress(tiers, count).level > tier + 1;

// Where a bar starts: the count, or the start of the tier seen on the profile (its index) when that is higher.
// In the second case it is a floor: the exact count is somewhere above. The count is undefined when nobody knows it.
export function standing(tiers, count, tier) {
  const start = tiers[tier] ?? 0;
  const isFloor = start > (count ?? 0);
  return { count: isFloor ? start : count, isFloor };
}

// The functions below take what is known of a person, each part by the id of the achievement:
// "counts" are public, "own" are the ones the person gives, and "tiers" are the ones seen on the profile (their index).
const countOf = ({ id, auto }, { counts, own }) => (auto ? counts[id] : own[id]);

// "isAtMost" is true when the real count can be higher, so what is left can be less.
export function known(achievement, person) {
  const { count, isFloor } = standing(achievement.tiers, countOf(achievement, person), person.tiers[achievement.id]);
  return { count, isFloor, isAtMost: Boolean(achievement.auto) || isFloor };
}

// Whether the count says that there should be a higher badge than the one on the profile.
export const isLate = (achievement, person) =>
  isAhead(achievement.tiers, countOf(achievement, person), person.tiers[achievement.id]);

export function summary(person) {
  const counts = ACHIEVEMENTS.map((achievement) => known(achievement, person).count);
  return {
    unlocked: ACHIEVEMENTS.filter(({ tiers }, i) => counts[i] >= tiers[0]).length,
    unknown: counts.filter((count) => count === undefined).length,
  };
}
