// Tier thresholds are observed by the community: GitHub does not publish them.
export const TIERS = ["Base", "Bronze", "Silver", "Gold"];

export const ACHIEVEMENTS = [
  { id: "pull-shark", name: "Pull Shark", how: "Get your pull requests merged", tiers: [2, 16, 128, 1024], auto: true },
  { id: "starstruck", name: "Starstruck", how: "Earn stars on a single repository", tiers: [16, 128, 512, 4096], auto: true },
  { id: "pair", name: "Pair Extraordinaire", how: "Co-author commits in merged pull requests", tiers: [1, 10, 24, 48] },
  { id: "galaxy-brain", name: "Galaxy Brain", how: "Get answers accepted in Discussions", tiers: [2, 8, 16, 32] },
  { id: "quickdraw", name: "Quickdraw", how: "Close an issue or pull request within 5 minutes", tiers: [1] },
  { id: "yolo", name: "YOLO", how: "Merge a pull request without a review", tiers: [1] },
  { id: "sponsor", name: "Public Sponsor", how: "Sponsor someone through GitHub Sponsors", tiers: [1] },
  { id: "finishing-touch", name: "Finishing Touch", how: "Improve GitHub's own interface with merged pull requests", tiers: [1, 4, 16, 32] },
];

// Accepts "octocat", "@octocat" or a profile URL. Returns "" when it is not a valid username.
// Old accounts can end in a hyphen or have two in a row, so both are accepted.
export function parseUser(input) {
  const name = String(input).trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "").replace(/^@/, "").split(/[/?#]/)[0];
  return /^[a-z\d][a-z\d-]{0,38}$/i.test(name) ? name : "";
}

export function progress(tiers, count) {
  const level = tiers.filter((t) => count >= t).length;
  const next = tiers[level] ?? null;
  return { level, next, left: next === null ? 0 : next - count, percent: next === null ? 100 : Math.floor((count / next) * 100) };
}

// Whether the count reaches a tier above the one seen on the profile (its index). A tick is not a count: it says that the badge is there.
export const ahead = (tiers, count, tier = -1) => tiers.length > 1 && progress(tiers, count).level > tier + 1;

// Where a bar starts: the count, or the start of the tier someone sees on the profile (its index) when that is higher.
// "floor" is true in the second case: the exact count is somewhere above. The count is undefined when nobody knows it.
export function standing(tiers, count, tier) {
  const start = tiers[tier] ?? 0, floor = start > (count ?? 0);
  return { n: floor ? start : count, floor };
}
