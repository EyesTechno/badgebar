// What is asked to GitHub about someone. The page and the MCP server share it, each with its own "api":
// it gets a path, and what to keep of the answer.
export const mergedBy = (user) => encodeURIComponent(`author:${user} is:pr is:merged`);

// The path of a profile, and the username in it. GitHub answers 404 only to a profile.
const PROFILE = "users/";
export const userIn = (path) => path.replace(PROFILE, "");

const PER_PAGE = 100;
const MORE_PAGES = [2, 3];

const mergeDates = ({ total_count, items }) => ({
  total: total_count,
  dates: items.map((item) => item.pull_request?.merged_at).filter(Boolean),
});

export function reader({ api, t }) {
  // The stars of the repository that has the most.
  async function mostStars(user) {
    const byStars = `per_page=1&sort=stars&order=desc&q=${encodeURIComponent(`user:${user}`)}`;
    const { items } = await api(`search/repositories?${byStars}`);
    return items[0]?.stargazers_count || 0;
  }

  async function load(user) {
    const profile = await api(PROFILE + user);
    if (profile.type === "Organization") throw new Error(t.organization(profile.login));
    const [pullRequests, stars] = await Promise.all([
      api(`search/issues?per_page=1&q=${mergedBy(user)}`),
      // GitHub answers with an error to a search in the repositories of someone who has none.
      profile.public_repos === 0 ? 0 : mostStars(user),
    ]);
    return { login: profile.login, counts: { "pull-shark": pullRequests.total_count, starstruck: stars } };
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
