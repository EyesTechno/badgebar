// Loaded before the MCP server in its tests, in place of the network. It says on stderr what was asked.
const USERS = {
  octocat: { login: "octocat", prs: 20, stars: 5 },
  monalisa: { login: "monalisa", prs: 2000, stars: 0 },
  newcomer: { login: "newcomer", prs: 1, stars: 0, repositories: 0 },
  github: { login: "github", type: "Organization" },
};

const reply = (status, headers = {}) => Response.json({}, { status, headers });

// Never answers, and ends when the request is cancelled.
const never = (signal) =>
  new Promise((done, fail) => {
    const timer = setTimeout(done, 60000);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      fail(signal.reason);
    });
  });

// The profile answers, and the search says that its limit ends in 50 seconds.
function busy(path) {
  if (!path.startsWith("/search/")) return Response.json({ login: "busy", type: "User" });
  const reset = Math.floor(Date.now() / 1000) + 50;
  return reply(403, { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(reset) });
}

// Usernames that get something other than the numbers of a person.
const SPECIAL = {
  slow: (path, signal) => never(signal),
  secret: () => reply(401),
  busy,
  later: () => reply(429, { "retry-after": "30" }),
};

function numbersOf({ login, type = "User", prs, stars, repositories = 1 }, path) {
  if (path === "/search/issues") return Response.json({ total_count: prs, items: [] });
  if (path === "/search/repositories") {
    return repositories ? Response.json({ items: stars ? [{ stargazers_count: stars }] : [] }) : reply(422);
  }
  return Response.json({ login, type, public_repos: repositories });
}

function nameIn({ pathname, searchParams }) {
  if (pathname.startsWith("/users/")) return pathname.split("/")[2];
  return /(?:author|user):(\S+)/.exec(searchParams.get("q"))[1];
}

globalThis.fetch = async (address, { headers, signal }) => {
  const url = new URL(address);
  const hasToken = new Headers(headers).has("authorization");
  console.error(`ASKED ${JSON.stringify({ host: url.hostname, path: url.pathname, token: hasToken })}`);
  const name = nameIn(url).toLowerCase();
  if (Object.hasOwn(SPECIAL, name)) return SPECIAL[name](url.pathname, signal);
  return Object.hasOwn(USERS, name) ? numbersOf(USERS[name], url.pathname) : reply(404);
};
