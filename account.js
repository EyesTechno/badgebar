// What is asked to GitHub about someone. The page and the MCP server share it, each with its own "api": it gets a path, and what to keep of the answer.
export function reader({ api, t }) {
  async function load(user) {
    const profile = await api("users/" + user);
    if (profile.type === "Organization") throw new Error(t.organization(profile.login));
    const [prs, repos] = await Promise.all([
      api(`search/issues?per_page=1&q=${encodeURIComponent(`author:${user} is:pr is:merged`)}`),
      api(`search/repositories?per_page=1&sort=stars&order=desc&q=${encodeURIComponent(`user:${user}`)}`),
    ]);
    return { login: profile.login, counts: { "pull-shark": prs.total_count, starstruck: repos.items[0]?.stargazers_count || 0 } };
  }

  // When each merged pull request was merged. At most 3 requests of 100, the last ones opened first, so there can be more in total.
  async function merged(user) {
    const page = (n) => api(`search/issues?per_page=100&page=${n}&sort=created&order=desc&q=${encodeURIComponent(`author:${user} is:pr is:merged`)}`, (data) => ({ total: data.total_count, dates: data.items.map((item) => item.pull_request?.merged_at).filter(Boolean) }));
    const first = await page(1);
    const rest = await Promise.allSettled([2, 3].filter((n) => first.total > (n - 1) * 100).map(page));
    return { total: first.total, dates: [first, ...rest.map((r) => r.value)].flatMap((p) => p?.dates || []) };
  }
  return { load, merged };
}
