// Loaded before the MCP server in its tests, in place of the network. It says on stderr what was asked.
const USERS = { octocat: { login: "octocat", prs: 20, stars: 5 }, monalisa: { login: "monalisa", prs: 2000, stars: 0 }, github: { login: "github", type: "Organization" } };
const seconds = () => Math.floor(Date.now() / 1000);

globalThis.fetch = async (address, { headers, signal }) => {
  const url = new URL(address), q = url.searchParams.get("q") ?? "", name = url.pathname.startsWith("/users/") ? url.pathname.split("/")[2] : /(?:author|user):(\S+)/.exec(q)[1];
  console.error(`ASKED ${JSON.stringify({ host: url.hostname, path: url.pathname, token: new Headers(headers).get("authorization") !== null })}`);
  if (name === "slow") return new Promise((done, fail) => { const timer = setTimeout(done, 60000); signal.addEventListener("abort", () => { clearTimeout(timer); fail(signal.reason); }); });
  if (name === "secret") return Response.json({}, { status: 401 });
  if (name === "busy") return url.pathname.startsWith("/search/") ? Response.json({}, { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(seconds() + 50) } }) : Response.json({ login: "busy", type: "User" });
  if (name === "later") return Response.json({}, { status: 429, headers: { "retry-after": "30" } });
  const user = USERS[name.toLowerCase()];
  if (!user) return Response.json({}, { status: 404 });
  if (url.pathname === "/search/issues") return Response.json({ total_count: user.prs, items: [] });
  if (url.pathname === "/search/repositories") return Response.json({ items: user.stars ? [{ stargazers_count: user.stars }] : [] });
  return Response.json({ login: user.login, type: user.type ?? "User" });
};
