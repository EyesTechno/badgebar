import { lang, t } from "./i18n.js";

// Answers are kept for 10 minutes in this tab, to save requests from GitHub's limit.
async function api(path, slim = (data) => data) {
  const key = "badgebar-api:" + path;
  try {
    const hit = JSON.parse(sessionStorage.getItem(key));
    if (hit && Date.now() - hit.at < 600000) return hit.data;
  } catch { /* blocked storage */ }
  const r = await fetch("https://api.github.com/" + path, { headers: { Accept: "application/vnd.github+json" } }).catch(() => { throw new Error(t.offline); });
  if (r.status === 404) throw new Error(t.missing);
  if (r.status === 403 || r.status === 429) {
    const wait = Number(r.headers.get("retry-after")) * 1000;
    // The reset time only counts when no requests are left. Rounded up, because the page shows no seconds.
    const reset = wait ? Date.now() + wait : r.headers.get("x-ratelimit-remaining") === "0" ? Number(r.headers.get("x-ratelimit-reset")) * 1000 : 0;
    throw new Error(t.limit(reset ? new Date(Math.ceil(reset / 6e4) * 6e4).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }) : ""));
  }
  if (!r.ok) throw new Error(t.failed);
  const data = slim(await r.json());
  try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), data })); } catch { /* blocked storage */ }
  return data;
}

export async function load(user) {
  const profile = await api("users/" + user);
  if (profile.type === "Organization") throw new Error(t.organization(profile.login));
  const [prs, repos] = await Promise.all([
    api(`search/issues?per_page=1&q=${encodeURIComponent(`author:${user} is:pr is:merged`)}`),
    api(`search/repositories?per_page=1&sort=stars&order=desc&q=${encodeURIComponent(`user:${user}`)}`),
  ]);
  return { login: profile.login, counts: { "pull-shark": prs.total_count, starstruck: repos.items[0]?.stargazers_count || 0 } };
}

// When each merged pull request was merged. At most 3 requests of 100, the last ones opened first, so there can be more in total.
export async function merged(user) {
  const page = (n) => api(`search/issues?per_page=100&page=${n}&sort=created&order=desc&q=${encodeURIComponent(`author:${user} is:pr is:merged`)}`, (data) => ({ total: data.total_count, dates: data.items.map((item) => item.pull_request?.merged_at).filter(Boolean) }));
  const first = await page(1);
  const rest = await Promise.allSettled([2, 3].filter((n) => first.total > (n - 1) * 100).map(page));
  return { total: first.total, dates: [first, ...rest.map((r) => r.value)].flatMap((p) => p?.dates || []) };
}
