import { test, expect } from "@playwright/test";

// GitHub's API is faked, so the tests never touch the network or its request limit.
const USERS = { octocat: { login: "octocat", prs: 20, stars: 5 }, hubot: { login: "hubot", prs: 12, stars: 40 } };

test.beforeEach(async ({ page }) => {
  await page.route("https://api.github.com/**", (route) => {
    const url = new URL(route.request().url()), q = url.searchParams.get("q") || "";
    const name = url.pathname.startsWith("/users/") ? url.pathname.split("/")[2] : q.match(/(?:author|user):(\S+)/)[1];
    const user = USERS[name.toLowerCase()];
    if (!user) return route.fulfill({ status: 404, json: {} });
    if (url.pathname === "/search/issues") return route.fulfill({ json: { total_count: user.prs } });
    if (url.pathname === "/search/repositories") return route.fulfill({ json: { items: [{ stargazers_count: user.stars }] } });
    return route.fulfill({ json: { login: user.login } });
  });
});

const item = (page, name) => page.getByRole("listitem").filter({ has: page.getByRole("heading", { name }) });

test("shows every achievement before a search", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("listitem")).toHaveCount(8);
});

test("shows the progress of a typed user and links to it", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("GitHub username").fill("@octocat");
  await page.getByRole("button", { name: "See my progress" }).click();
  await expect(page.getByRole("status")).toHaveText("Progress for octocat");
  await expect(item(page, "Pull Shark")).toContainText("Bronze unlocked. 15%, 108 to go for silver");
  await expect(page).toHaveURL(/\?user=octocat$/);
});

test("compares two users from a link", async ({ page }) => {
  await page.goto("/?user=octocat&vs=hubot");
  await expect(item(page, "Pull Shark")).toContainText("vs hubot: 12 (+8)");
  await expect(item(page, "Starstruck")).toContainText("vs hubot: 40 (-35)");
});

test("keeps the typed counts and clears them", async ({ page }) => {
  await page.goto("/?user=octocat");
  await page.getByLabel("Galaxy Brain count").fill("8");
  await expect(item(page, "Galaxy Brain")).toContainText("Bronze unlocked");
  await page.reload();
  await expect(page.getByLabel("Galaxy Brain count")).toHaveValue("8");
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Clear my counts" }).click();
  await expect(page.getByLabel("Galaxy Brain count")).toHaveValue("0");
});

test("hides the unlocked achievements", async ({ page }) => {
  await page.goto("/?user=octocat");
  await page.getByLabel("Hide unlocked").check();
  await expect(item(page, "Pull Shark")).toHaveCount(0);
  await expect(page.getByRole("listitem")).toHaveCount(7);
});

test("explains invalid and missing users", async ({ page }) => {
  await page.goto("/?user=not--valid");
  await expect(page.getByRole("status")).toHaveText("Type a valid GitHub username.");
  await page.goto("/?user=nobody");
  await expect(page.getByRole("status")).toHaveText("That user does not exist.");
});

test("changes the language and remembers it", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Language").selectOption("es");
  await expect(page.getByRole("button", { name: "Ver mi progreso" })).toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
});

test("never scrolls sideways", async ({ page }) => {
  for (const code of ["en", "es", "fr", "it", "pt"]) {
    await page.goto("/?user=octocat&vs=hubot");
    await page.locator("#lang").selectOption(code);
    await expect(page.locator("html")).toHaveAttribute("lang", code);
    await expect(page.getByRole("listitem")).toHaveCount(8);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});
