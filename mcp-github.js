// The calls of the MCP server to GitHub's public API.
import { userIn } from "./account.js";
import { TEXTS } from "./i18n.js";

const t = TEXTS.en;
export const TOKEN = "BADGEBAR_TOKEN";

const KEPT = 10 * 60 * 1000;
const MOST_KEPT = 100;
const MOST_CHARACTERS = 2e6;
const TIMEOUT = 20000;
// Without a time, GitHub asks to wait for a minute at least.
const USUAL_WAIT = 60000;

const isPrintable = (text) => /^[\x21-\x7e]*$/.test(text);

// The text of an answer. One that is too long is not read to the end.
async function readText(response) {
  const decoder = new TextDecoder();
  let text = "";
  for await (const piece of response.body ?? []) {
    text += decoder.decode(piece, { stream: true });
    if (text.length > MOST_CHARACTERS) break;
  }
  return text;
}

// When GitHub will answer again.
function retryTime(headers) {
  const wait = Number(headers.get("retry-after")) * 1000;
  if (wait > 0) return Date.now() + wait;
  const reset = Number(headers.get("x-ratelimit-reset")) * 1000;
  const isSpent = headers.get("x-ratelimit-remaining") === "0";
  return isSpent && reset > Date.now() ? reset : Date.now() + USUAL_WAIT;
}

// Answers are kept for 10 minutes, as on the page, and the oldest one goes when there are too many.
function createCache() {
  const kept = new Map();
  return {
    get(path) {
      const hit = kept.get(path);
      return hit && Date.now() - hit.at < KEPT ? hit : null;
    },
    set(path, data) {
      kept.delete(path);
      kept.set(path, { at: Date.now(), data });
      if (kept.size > MOST_KEPT) kept.delete(kept.keys().next().value);
    },
  };
}

// Returns a function that gives an "api" for each call, which ends when the call is cancelled.
// After a limit nothing is asked until it ends.
export function github(token = "") {
  // The text of the error of a bad header would have the token in it.
  if (!isPrintable(token)) {
    throw new Error(`${TOKEN} is not a token: it has spaces or other characters that no token has.`);
  }
  const headers = { Accept: "application/vnd.github+json", "User-Agent": "badgebar" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const cache = createCache();
  // The search has its own limit, apart from the rest.
  const limitedUntil = { search: 0, core: 0 };

  function limitError(part) {
    const time = new Date(limitedUntil[part]).toISOString();
    const seconds = Math.ceil((limitedUntil[part] - Date.now()) / 1000);
    const advice = token ? "" : ` Whoever runs this server can set ${TOKEN} to have a higher limit.`;
    return new Error(`${t.limit(time)} That is in ${seconds} seconds, and asking before does not help.${advice}`);
  }

  async function ask(path, signal) {
    try {
      const response = await fetch("https://api.github.com/" + path, {
        headers,
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT)]),
      });
      return { response, text: await readText(response) };
    } catch {
      throw new Error(signal.aborted ? "The call was cancelled." : t.offline);
    }
  }

  function check({ status, ok, headers }, text, { path, part }) {
    if (status === 404) throw new Error(t.missing(userIn(path)));
    if (status === 401) {
      throw new Error(`GitHub did not accept the token in ${TOKEN}. Change it, or take it out to ask without one.`);
    }
    if (status === 403 || status === 429) {
      limitedUntil[part] = retryTime(headers);
      throw limitError(part);
    }
    if (!ok || text.length > MOST_CHARACTERS) throw new Error(t.failed);
  }

  return (signal) =>
    async function api(path, slim = (data) => data) {
      const hit = cache.get(path);
      if (hit) return hit.data;
      const part = path.startsWith("search/") ? "search" : "core";
      if (Date.now() < limitedUntil[part]) throw limitError(part);
      const { response, text } = await ask(path, signal);
      check(response, text, { path, part });
      const data = slim(JSON.parse(text));
      cache.set(path, data);
      return data;
    };
}
