import { reader } from "./account.js";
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

export const { load, merged } = reader({ api, t });
