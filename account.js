// What is asked to GitHub about someone. The page and the MCP server share it, each with its own "api":
// it gets a path, and what to keep of the answer.
export const mergedBy = (user) => encodeURIComponent(`author:${user} is:pr is:merged`);

const PER_PAGE = 100;
const MORE_PAGES = [2, 3];

const mergeDates = ({ total_count, items }) => ({
  total: total_count,
  dates: items.map((item) => item.pull_request?.merged_at).filter(Boolean),
});

export function reader({ api, t }) {
  async function load(user) {
    const profile = await api("users/" + user);
    if (profile.type === "Organization") throw new Error(t.organization(profile.login));
    const byStars = `per_page=1&sort=stars&order=desc&q=${encodeURIComponent(`user:${user}`)}`;
    const [pullRequests, repositories] = await Promise.all([
      api(`search/issues?per_page=1&q=${mergedBy(user)}`),
      api(`search/repositories?${byStars}`),
    ]);
    return {
      login: profile.login,
      counts: {
        "pull-shark": pullRequests.total_count,
        starstruck: repositories.items[0]?.stargazers_count || 0,
      },
    };
  }

  // When each merged pull request was merged. At most 3 requests of 100, the last ones opened first,
  // so there can be more in total.
  async function merged(user) {
    const readPage = (page) => {
      const order = `per_page=${PER_PAGE}&page=${page}&sort=created&order=desc`;
      return api(`search/issues?${order}&q=${mergedBy(user)}`, mergeDates);
    };
    const first = await readPage(1);
    const pages = MORE_PAGES.filter((page) => first.total > (page - 1) * PER_PAGE);
    const rest = await Promise.allSettled(pages.map(readPage));
    return { total: first.total, dates: [first, ...rest.map(({ value }) => value)].flatMap((one) => one?.dates || []) };
  }

  return { load, merged };
}
