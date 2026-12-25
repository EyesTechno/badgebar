import { lang, t } from "./i18n.js";

// Answers are kept for 10 minutes in this tab, to save requests from GitHub's limit.
async function api(path) {
  const key = "badgebar-api:" + path;
  try {
    const hit = JSON.parse(sessionStorage.getItem(key));
    if (hit && Date.now() - hit.at < 600000) return hit.data;
  } catch { /* blocked storage */ }
  const r = await fetch("https://api.github.com/" + path, { headers: { Accept: "application/vnd.github+json" } }).catch(() => { throw new Error(t.offline); });
  if (r.status === 404) throw new Error(t.missing);
  if (r.status === 403 || r.status === 429) {
    const reset = Number(r.headers.get("x-ratelimit-reset")) * 1000;
    throw new Error(t.limit(reset ? new Date(reset).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }) : ""));
  }
  if (!r.ok) throw new Error(t.failed);
  const data = await r.json();
  try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), data })); } catch { /* blocked storage */ }
  return data;
}

export async function load(user) {
  const profile = await api("users/" + user);
  const [prs, repos] = await Promise.all([
    api(`search/issues?per_page=1&q=${encodeURIComponent(`author:${user} is:pr is:merged`)}`),
    api(`search/repositories?per_page=1&sort=stars&order=desc&q=${encodeURIComponent(`user:${user}`)}`),
  ]);
  return { login: profile.login, counts: { "pull-shark": prs.total_count, starstruck: repos.items[0]?.stargazers_count || 0 } };
}
