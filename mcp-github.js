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

// The search has its own limit, apart from the rest.
const partOf = (path) => (path.startsWith("search/") ? "search" : "core");

// After a limit nothing is asked until it ends.
function createLimits(advice) {
  const limitedUntil = { search: 0, core: 0 };

  function limitError(part) {
    const time = new Date(limitedUntil[part]).toISOString();
    const seconds = Math.ceil((limitedUntil[part] - Date.now()) / 1000);
    return new Error(`${t.limit(time)} That is in ${seconds} seconds, and asking before does not help.${advice}`);
  }

  return {
    check(part) {
      if (Date.now() < limitedUntil[part]) throw limitError(part);
    },
    // Remembers the limit that an answer tells, and fails with it.
    reach(part, headers) {
      limitedUntil[part] = retryTime(headers);
      throw limitError(part);
    },
  };
}

// The text of the error of a bad header would have the token in it.
function checkToken(token) {
  if (!isPrintable(token)) {
    throw new Error(`${TOKEN} is not a token: it has spaces or other characters that no token has.`);
  }
}

function headersWith(token) {
  const headers = { Accept: "application/vnd.github+json", "User-Agent": "badgebar" };
  return token ? { ...headers, Authorization: `Bearer ${token}` } : headers;
}

async function ask(path, headers, signal) {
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

function checkAnswer({ response, text }, path, limits) {
  const { status, ok, headers } = response;
  if (status === 404) throw new Error(t.missing(userIn(path)));
  if (status === 401) {
    throw new Error(`GitHub did not accept the token in ${TOKEN}. Change it, or take it out to ask without one.`);
  }
  if (status === 403 || status === 429) limits.reach(partOf(path), headers);
  if (!ok || text.length > MOST_CHARACTERS) throw new Error(t.failed);
}

// Returns a function that gives an "api" for each call, which ends when the call is cancelled.
export function github(token = "") {
  checkToken(token);
  const headers = headersWith(token);
  const cache = createCache();
  const limits = createLimits(token ? "" : ` Whoever runs this server can set ${TOKEN} to have a higher limit.`);

  return (signal) =>
    async function api(path, slim = (data) => data) {
      const hit = cache.get(path);
      if (hit) return hit.data;
      limits.check(partOf(path));
      const answer = await ask(path, headers, signal);
      checkAnswer(answer, path, limits);
      const data = slim(JSON.parse(answer.text));
      cache.set(path, data);
      return data;
    };
}
