import { reader, userIn } from "./account.js";
import { lang, t } from "./i18n.js";

const KEPT = 10 * 60 * 1000;
const MINUTE = 60 * 1000;

// Answers are kept for 10 minutes in this tab, to save requests from GitHub's limit.
function readKept(key) {
  try {
    const kept = JSON.parse(sessionStorage.getItem(key));
    return kept && Date.now() - kept.at < KEPT ? kept : null;
  } catch {
    return null; // Blocked storage
  }
}

function keep(key, data) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), data }));
  } catch {
    // Blocked or full storage: the next time it is asked again.
  }
}

// When GitHub will answer again, or 0 if it does not say.
function retryTime(headers) {
  const wait = Number(headers.get("retry-after")) * 1000;
  if (wait) return Date.now() + wait;
  // The reset time only counts when no requests are left.
  if (headers.get("x-ratelimit-remaining") !== "0") return 0;
  return Number(headers.get("x-ratelimit-reset")) * 1000;
}

function limitText(headers) {
  const time = retryTime(headers);
  if (!time) return t.limit("");
  // Rounded up, because the page shows no seconds.
  const minute = new Date(Math.ceil(time / MINUTE) * MINUTE);
  return t.limit(minute.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }));
}

function failOffline() {
  throw new Error(t.offline);
}

async function api(path, slim = (data) => data) {
  const key = "badgebar-api:" + path;
  const kept = readKept(key);
  if (kept) return kept.data;

  const headers = { Accept: "application/vnd.github+json" };
  const response = await fetch("https://api.github.com/" + path, { headers }).catch(failOffline);
  if (response.status === 404) throw new Error(t.missing(userIn(path)));
  if (response.status === 403 || response.status === 429) throw new Error(limitText(response.headers));
  if (!response.ok) throw new Error(t.failed);

  // The connection can also be lost in the middle of the answer.
  const data = slim(await response.json().catch(failOffline));
  keep(key, data);
  return data;
}

export const { load, merged } = reader({ api, t });
