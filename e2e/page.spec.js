import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

// GitHub's API is faked, so the tests never touch the network or its request limit.
const USERS = { octocat: { login: "octocat", prs: 20, stars: 5 }, hubot: { login: "hubot", prs: 12, stars: 40 }, monalisa: { login: "monalisa", prs: 420, stars: 0 }, github: { login: "github", type: "Organization", prs: 0, stars: 9000 } };

const fakeApi = (page) =>
  page.route("https://api.github.com/**", (route) => {
    const url = new URL(route.request().url()), q = url.searchParams.get("q") || "";
    const name = url.pathname.startsWith("/users/") ? url.pathname.split("/")[2] : q.match(/(?:author|user):(\S+)/)[1];
    const user = USERS[name.toLowerCase()];
    if (!user) return route.fulfill({ status: 404, json: {} });
    if (url.pathname === "/search/issues") {
      const from = (url.searchParams.get("page") - 1) * 100, size = Number(url.searchParams.get("per_page"));
      const items = Array.from({ length: Math.max(0, Math.min(size, user.prs - from)) }, (_, i) => ({ pull_request: { merged_at: new Date(Date.now() - ((from + i) % 10) * 864e5).toISOString() } }));
      return route.fulfill({ json: { total_count: user.prs, items } });
    }
    if (url.pathname === "/search/repositories") return route.fulfill({ json: { items: [{ stargazers_count: user.stars }] } });
    return route.fulfill({ json: { login: user.login, type: user.type || "User" } });
  });

test.beforeEach(({ page }) => fakeApi(page));

const item = (page, name) => page.getByRole("listitem").filter({ has: page.getByRole("heading", { name }) });

test("shows every achievement before a search", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("listitem")).toHaveCount(8);
});

test("shows the progress of a typed user and links to it", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("GitHub username").fill("@octocat");
  await page.getByRole("button", { name: "See my progress" }).click();
  await expect(page.locator("#status")).toHaveText("Progress for octocat");
  await expect(item(page, "Pull Shark")).toContainText("Bronze unlocked. 15%, at most 108 to go for silver");
  await expect(page).toHaveURL(/\?user=octocat$/);
});

test("keeps the keyboard in place when the demo button goes away", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try it with octocat" }).press("Enter");
  await expect(page.locator("#status")).toHaveText("Progress for octocat");
  await expect(page.locator("#status")).toBeFocused();
});

test("says that the public counts can be lower than the real badges", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#real")).toBeHidden();
  await page.goto("/?user=octocat");
  await expect(page.locator("#real")).toContainText("the real badge can be higher");
  await expect(page.getByRole("link", { name: "See the badges on octocat's GitHub profile" })).toHaveAttribute("href", "https://github.com/octocat");
  await expect(item(page, "Starstruck")).toContainText("at most 11 to go");
  await expect(item(page, "Galaxy Brain")).not.toContainText("at most");
  await page.goto("/?user=nobody");
  await expect(page.locator("#status")).toHaveText("That user does not exist.");
  await expect(page.locator("#real")).toBeHidden();
});

test("does not take a count nobody typed for a zero", async ({ page }) => {
  await page.goto("/?user=octocat");
  const galaxy = item(page, "Galaxy Brain"), count = page.getByLabel("Galaxy Brain count");
  await expect(page.locator("#total")).toHaveText("1 of 8 unlocked, 6 not filled in");
  await expect(galaxy).toContainText("Type your count, or choose the tier on the profile.");
  await expect(galaxy).not.toContainText("0%");
  await expect(galaxy.getByRole("progressbar")).toHaveCount(0);
  await expect(item(page, "YOLO")).toContainText("Tick it if you have it.");
  await galaxy.locator("summary", { hasText: "Goal" }).click();
  await page.getByRole("combobox", { name: "Goal for Galaxy Brain" }).selectOption("Gold (32)");
  await expect(galaxy).toContainText("Goal: gold");
  await expect(galaxy).not.toContainText("to go");
  await count.fill("0");
  await expect(galaxy).toContainText("0%, 2 to go for base");
  await expect(galaxy).toContainText("Goal: 0%, 32 to go for gold");
  await expect(page.locator("#total")).toHaveText("1 of 8 unlocked, 5 not filled in");
  await page.reload();
  await expect(count).toHaveValue("0");
  await count.fill("");
  await expect(galaxy).toContainText("Type your count");
  await page.getByLabel("Hide unlocked").check();
  await expect(galaxy).toBeVisible();
});

test("starts the bars from the tier on the profile", async ({ page }) => {
  await page.goto("/?user=octocat");
  const shark = item(page, "Pull Shark"), seen = page.getByRole("combobox", { name: "Tier on the profile: Pull Shark" });
  await expect(shark).toContainText("Bronze unlocked. 15%, at most 108 to go for silver");
  await seen.focus();
  await seen.selectOption("Silver (x3)");
  await expect(seen).toBeFocused();
  await expect(shark).toContainText("Silver unlocked. 12%, at most 896 to go for gold");
  await expect(shark).toContainText("Counted from the start of silver (128): the exact count is not known.");
  // A lower tier than the public count does not take anything away.
  await seen.selectOption("Base");
  await expect(shark).toContainText("Bronze unlocked. 15%, at most 108 to go for silver");
  await expect(shark).not.toContainText("Counted from");
  await seen.selectOption("Gold (x4)");
  await expect(shark).toContainText("Every tier unlocked.");
  await page.reload();
  await expect(shark).toContainText("Every tier unlocked.");
  await expect(seen).toHaveValue("3");

  // Without a count, the tier is enough.
  const galaxy = item(page, "Galaxy Brain");
  await page.getByRole("combobox", { name: "Tier on the profile: Galaxy Brain" }).selectOption("Bronze (x2)");
  await expect(galaxy).toContainText("Bronze unlocked. 50%, at most 8 to go for silver");
  await expect(page.locator("#total")).toHaveText("2 of 8 unlocked, 5 not filled in");
  await galaxy.locator("summary", { hasText: "Goal" }).click();
  await page.getByRole("combobox", { name: "Goal for Galaxy Brain" }).selectOption("Gold (32)");
  await expect(galaxy).toContainText("Goal: 25%, at most 24 to go for gold");
  await page.getByLabel("Galaxy Brain count").fill("12");
  await expect(galaxy).toContainText("Bronze unlocked. 75%, 4 to go for silver");
  await expect(galaxy).toContainText("Goal: 37%, 20 to go for gold");

  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Clear my data" }).click();
  await expect(seen).toHaveValue("");
  expect(await page.evaluate(() => localStorage.getItem("badgebar-tiers:octocat"))).toBeNull();
});

test("explains why a badge can be late only when the count reaches its tier", async ({ page }) => {
  await page.goto("/?user=octocat");
  const late = page.locator("summary:visible", { hasText: "Don't see the" }), shark = item(page, "Pull Shark"), pair = item(page, "Pair Extraordinaire");
  await expect(late).toHaveText(["Don't see the bronze badge on the profile?"]);
  // With the keyboard: open it, and go through its links.
  await late.press("Enter");
  await expect(shark.getByText("cannot see the badge")).toBeVisible();
  const thread = shark.getByRole("link", { name: "GitHub's thread about the delays" });
  await expect(thread).toHaveAttribute("href", "https://github.com/orgs/community/discussions/203416");
  await expect(shark.getByRole("link", { name: "Profile settings" })).toHaveAttribute("href", "https://github.com/settings/profile");
  expect((await thread.boundingBox()).height).toBeGreaterThanOrEqual(40);

  // Whoever sees that tier, or a higher one, has nothing to wait for.
  const seen = page.getByRole("combobox", { name: "Tier on the profile: Pull Shark" });
  await seen.selectOption("Base");
  await expect(late).toHaveCount(1);
  await seen.selectOption("Bronze (x2)");
  await expect(late).toHaveCount(0);

  await page.getByLabel("Pair Extraordinaire count").fill("1");
  await expect(pair.locator("summary:visible").first()).toHaveText("Don't see the base badge on the profile?");
  await page.getByLabel("Pair Extraordinaire count").fill("10");
  await expect(late).toHaveText(["Don't see the bronze badge on the profile?"]);
  await page.getByLabel("Pair Extraordinaire count").fill("0");
  await expect(late).toHaveCount(0);
  await page.getByRole("checkbox", { name: "YOLO" }).check();
  await page.getByRole("combobox", { name: "Tier on the profile: Galaxy Brain" }).selectOption("Gold (x4)");
  await expect(late).toHaveCount(0);
});

test("says that the link does not have the chosen tiers", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: async (text) => { window.copied = text; } } }));
  await page.goto("/?user=octocat");
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.locator("#status")).toHaveText("Link copied.");
  await page.getByRole("combobox", { name: "Tier on the profile: Pull Shark" }).selectOption("Gold (x4)");
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.locator("#status")).toHaveText("Link copied. The tiers you chose stay in this browser and are not in it.");
  expect(await page.evaluate(() => window.copied)).toMatch(/\?user=octocat$/);
});

test("does not estimate a date from a count below the tier on the profile", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const day = (back) => { const d = new Date(); d.setDate(d.getDate() - back); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };
    localStorage.setItem("badgebar-history:octocat", JSON.stringify([{ day: day(20), counts: { "pull-shark": 2 } }, { day: day(10), counts: { "pull-shark": 9 } }]));
  });
  await page.goto("/?user=octocat");
  await expect(item(page, "Pull Shark")).toContainText("Estimate");
  await page.getByRole("combobox", { name: "Tier on the profile: Pull Shark" }).selectOption("Silver (x3)");
  await expect(item(page, "Pull Shark")).not.toContainText("Estimate");
});

test("moves the tiers to another device and keeps the higher one", async ({ page }) => {
  await page.goto("/?user=octocat");
  await page.getByRole("combobox", { name: "Tier on the profile: Starstruck" }).selectOption("Silver (x3)");
  await page.getByText("Move my counts to another device").click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save to a file" }).click();
  const text = await readFile(await (await download).path(), "utf8");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole("combobox", { name: "Tier on the profile: Pull Shark" }).selectOption("Gold (x4)");
  await page.getByRole("combobox", { name: "Tier on the profile: Starstruck" }).selectOption("Base");
  await page.getByText("Move my counts to another device").click();
  await loadFile(page, text);
  await expect(page.locator("#move-status")).toHaveText("Counts loaded for octocat.");
  await expect(page.getByRole("combobox", { name: "Tier on the profile: Starstruck" })).toHaveValue("2");
  await expect(page.getByRole("combobox", { name: "Tier on the profile: Pull Shark" })).toHaveValue("3");
});

test("compares two users from a link", async ({ page }) => {
  await page.goto("/?user=octocat&vs=hubot");
  await expect(item(page, "Pull Shark")).toContainText("vs hubot: 12 (+8)");
  await expect(item(page, "Starstruck")).toContainText("vs hubot: 40 (-35)");
});

test("goes back to the previous user and to the start", async ({ page }) => {
  await page.goto("/");
  for (const name of ["octocat", "hubot"]) {
    await page.getByLabel("GitHub username").fill(name);
    await page.getByRole("button", { name: "See my progress" }).click();
    await expect(page.locator("#status")).toHaveText("Progress for " + name);
  }
  await page.goBack();
  await expect(page.locator("#status")).toHaveText("Progress for octocat");
  await expect(page.getByLabel("GitHub username")).toHaveValue("octocat");
  await page.goBack();
  await expect(page.getByRole("button", { name: "Try it with octocat" })).toBeVisible();
  await expect(page.locator("#status")).toBeEmpty();
  await page.goForward();
  await expect(page.locator("#status")).toHaveText("Progress for octocat");
});

test("keeps the typed counts and clears them", async ({ page }) => {
  await page.goto("/?user=octocat");
  await page.getByLabel("Galaxy Brain count").fill("8");
  await expect(item(page, "Galaxy Brain")).toContainText("Bronze unlocked");
  await page.reload();
  await expect(page.getByLabel("Galaxy Brain count")).toHaveValue("8");
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Clear my data" }).click();
  await expect(page.getByLabel("Galaxy Brain count")).toHaveValue("");
});

const loadFile = async (page, text) => page.locator("#file").setInputFiles({ name: "counts.json", mimeType: "application/json", buffer: Buffer.from(text) });

test("moves the typed counts to another device", async ({ page }) => {
  await page.goto("/?user=octocat");
  await page.getByLabel("Galaxy Brain count").fill("8");
  await page.getByText("Move my counts to another device").click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save to a file" }).click();
  const text = await readFile(await (await download).path(), "utf8");

  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByLabel("Galaxy Brain count")).toHaveValue("");
  await page.getByText("Move my counts to another device").click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Load a file" }).click();
  await (await chooser).setFiles({ name: "counts.json", mimeType: "application/json", buffer: Buffer.from(text) });
  await expect(page.locator("#move-status")).toHaveText("Counts loaded for octocat.");
  await expect(page.getByLabel("Galaxy Brain count")).toHaveValue("8");
});

test("moves the history to another device", async ({ page }) => {
  await page.goto("/?user=octocat");
  await page.getByText("Move my counts to another device").click();
  await loadFile(page, JSON.stringify({ badgebar: 1, counts: {}, history: { octocat: [{ day: "2026-01-05", counts: { "pull-shark": 4 } }] } }));
  await expect(page.locator("#move-status")).toHaveText("Counts loaded for octocat.");
  await item(page, "Pull Shark").locator("summary", { hasText: "History" }).click();
  await expect(item(page, "Pull Shark").getByRole("img", { name: /^From 4 on Jan 5, 2026 to 20 on / })).toBeVisible();
});

test("loads the file of someone with a long history of many users", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Move my counts to another device").click();
  const days = Array.from({ length: 365 }, (_, i) => ({ day: new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10), counts: { "pull-shark": i, starstruck: i, pair: i, "galaxy-brain": i } }));
  const text = JSON.stringify({ badgebar: 1, counts: {}, history: Object.fromEntries(Array.from({ length: 40 }, (_, i) => ["user" + i, days])) });
  expect(text.length).toBeGreaterThan(1e6);
  await loadFile(page, text);
  await expect(page.locator("#move-status")).toContainText("Counts loaded for user0");
});

test("loads the file of a user named like a part of JavaScript", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Move my counts to another device").click();
  await loadFile(page, JSON.stringify({ badgebar: 1, counts: { constructor: { pair: 3 } } }));
  await expect(page.locator("#move-status")).toHaveText("Counts loaded for constructor.");
  expect(await page.evaluate(() => localStorage.getItem("badgebar:constructor"))).toBe('{"pair":3}');
});

test("asks before a file replaces counts", async ({ page }) => {
  await page.goto("/?user=octocat");
  await page.getByLabel("Galaxy Brain count").fill("8");
  await page.getByText("Move my counts to another device").click();
  const text = JSON.stringify({ badgebar: 1, counts: { octocat: { "galaxy-brain": 2, pair: 5 } } });
  page.once("dialog", (dialog) => dialog.dismiss());
  await loadFile(page, text);
  await expect(page.locator("#file")).toHaveValue("");
  await expect(page.getByLabel("Galaxy Brain count")).toHaveValue("8");
  await expect(page.getByLabel("Pair Extraordinaire count")).toHaveValue("");
  page.once("dialog", (dialog) => { expect(dialog.message()).toContain("octocat"); dialog.accept(); });
  await loadFile(page, text);
  await expect(page.getByLabel("Galaxy Brain count")).toHaveValue("2");
  await expect(page.getByLabel("Pair Extraordinaire count")).toHaveValue("5");
});

test("survives broken files and broken saved counts", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("badgebar:octocat", '{"pair":"<b>","galaxy-brain":2,"nope":1}'));
  await page.goto("/?user=octocat");
  await expect(page.getByLabel("Pair Extraordinaire count")).toHaveValue("");
  await page.getByText("Move my counts to another device").click();
  await loadFile(page, "{ not json");
  await expect(page.locator("#move-status")).toHaveText("That file has no BadgeBar counts.");
  await expect(page.getByLabel("Galaxy Brain count")).toHaveValue("2");
  await loadFile(page, JSON.stringify({ badgebar: 1, counts: { octocat: { yolo: 1, pair: -4, nope: 3 } } }));
  await expect(page.locator("#move-status")).toHaveText("Counts loaded for octocat. Some values were not valid and were left out.");
  await expect(page.getByRole("checkbox", { name: "YOLO" })).toBeChecked();
  await expect(page.getByLabel("Pair Extraordinaire count")).toHaveValue("");
});

test("draws the history of the saved days", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const day = (back) => { const d = new Date(); d.setDate(d.getDate() - back); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };
    localStorage.setItem("badgebar-history:octocat", JSON.stringify([{ day: day(9), counts: { "pull-shark": 4 } }, { day: day(3), counts: { "pull-shark": 9 } }]));
  });
  await page.goto("/?user=octocat");
  await item(page, "Pull Shark").locator("summary", { hasText: "History" }).click();
  await expect(item(page, "Pull Shark").getByRole("img", { name: /^From 4 on .* to 20 on / })).toBeVisible();
  await expect(item(page, "Pull Shark").locator("circle")).toHaveCount(3);
  await item(page, "Starstruck").locator("summary", { hasText: "History" }).click();
  await expect(item(page, "Starstruck")).toContainText("History starts on");
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Clear my data" }).click();
  await expect(item(page, "Pull Shark").locator("summary", { hasText: "History" })).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem("badgebar-history:octocat"))).toBeNull();
});

test("keeps history only for users typed in the form or with counts", async ({ page }) => {
  const saved = () => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("badgebar-history:")));
  await page.goto("/?user=octocat");
  await expect(page.locator("#status")).toHaveText("Progress for octocat");
  expect(await saved()).toEqual([]);
  await page.getByLabel("GitHub username").fill("hubot");
  await page.getByRole("button", { name: "See my progress" }).click();
  await expect(page.locator("#status")).toHaveText("Progress for hubot");
  expect(await saved()).toEqual(["badgebar-history:hubot"]);
});

test("estimates the next tier, or the goal, from the saved days", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const day = (back) => { const d = new Date(); d.setDate(d.getDate() - back); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };
    localStorage.setItem("badgebar-history:octocat", JSON.stringify([{ day: day(20), counts: { "pull-shark": 2, starstruck: 5 } }, { day: day(10), counts: { "pull-shark": 9, starstruck: 5 } }]));
  });
  await page.goto("/?user=octocat");
  await expect(item(page, "Pull Shark")).toContainText("Estimate at the pace of the last 30 days: silver, ");
  await expect(item(page, "Starstruck")).not.toContainText("Estimate");
  await item(page, "Pull Shark").locator("summary", { hasText: "Goal" }).click();
  await page.getByRole("combobox", { name: "Goal for Pull Shark" }).selectOption("Silver (128)");
  await expect(item(page, "Pull Shark")).toContainText("last 30 days: silver, ");
  await page.getByRole("combobox", { name: "Goal for Pull Shark" }).selectOption("Gold (1,024)");
  await expect(item(page, "Pull Shark")).not.toContainText("Estimate");
});

test("shows the progress towards a chosen goal and remembers it", async ({ page }) => {
  await page.goto("/?user=octocat");
  await item(page, "Pull Shark").locator("summary", { hasText: "Goal" }).click();
  await page.getByRole("combobox", { name: "Goal for Pull Shark" }).selectOption("Gold (1,024)");
  await expect(item(page, "Pull Shark")).toContainText("Goal: 1%, at most 1,004 to go for gold");
  await page.reload();
  await expect(item(page, "Pull Shark")).toContainText("Goal: 1%, at most 1,004 to go for gold");
  await item(page, "Galaxy Brain").locator("summary", { hasText: "Goal" }).click();
  await page.getByRole("combobox", { name: "Goal for Galaxy Brain" }).selectOption("Bronze (8)");
  await page.getByLabel("Galaxy Brain count").fill("8");
  await expect(item(page, "Galaxy Brain")).toContainText("Goal: bronze reached!");
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Clear my data" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Goal: " })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("badgebar-goals:octocat"))).toBeNull();
});

test("loads the merged pull requests only when asked", async ({ page }) => {
  const asked = [];
  page.on("request", (request) => { if (request.url().includes("per_page=100")) asked.push(request.url()); });
  await page.goto("/?user=octocat");
  const open = () => item(page, "Pull Shark").locator("summary", { hasText: "Merged over time" }).click();
  await expect(page.locator("#status")).toHaveText("Progress for octocat");
  expect(asked).toHaveLength(0);
  await open();
  await expect(item(page, "Pull Shark")).toContainText("Each bar is a day.");
  await expect(item(page, "Pull Shark")).not.toContainText("Only the last");
  await expect(item(page, "Pull Shark").locator(".chart g")).toHaveCount(10);
  expect(asked).toHaveLength(1);

  await page.goto("/?user=monalisa");
  await open();
  await expect(item(page, "Pull Shark")).toContainText("Only the last 300 of 420 are counted");
  expect(asked).toHaveLength(4);
  await page.reload();
  await open();
  await expect(item(page, "Pull Shark")).toContainText("Only the last 300 of 420 are counted");
  expect(asked).toHaveLength(4);
});

test("downloads an image of the progress", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Download image" })).toBeHidden();
  await page.goto("/?user=octocat");
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download image" }).click();
  const file = await waiting, png = await readFile(await file.path());
  expect(file.suggestedFilename()).toBe("badgebar-octocat.png");
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
});

test("shows the count it saved when a typed one is not valid", async ({ page }) => {
  await page.goto("/?user=octocat");
  const count = page.getByLabel("Galaxy Brain count");
  await count.click();
  await page.keyboard.type("8.7");
  await count.blur();
  await expect(count).toHaveValue("8");
  await count.fill("-5");
  await count.blur();
  await expect(count).toHaveValue("0");
  await expect(item(page, "Galaxy Brain")).toContainText("0%, 2 to go");
});

test("two tabs do not undo each other's counts", async ({ page, context }) => {
  const other = await context.newPage();
  await fakeApi(other);
  for (const tab of [page, other]) {
    await tab.goto("/?user=octocat");
    await expect(tab.getByRole("listitem")).toHaveCount(8);
  }
  await page.getByLabel("Galaxy Brain count").fill("8");
  await expect(other.getByLabel("Galaxy Brain count")).toHaveValue("8");
  await other.getByLabel("Pair Extraordinaire count").fill("3");
  await page.reload();
  await expect(page.getByLabel("Galaxy Brain count")).toHaveValue("8");
  await expect(page.getByLabel("Pair Extraordinaire count")).toHaveValue("3");
});

test("hides the unlocked achievements", async ({ page }) => {
  await page.goto("/?user=octocat");
  await page.getByLabel("Hide unlocked").check();
  await expect(item(page, "Pull Shark")).toHaveCount(0);
  await expect(page.getByRole("listitem")).toHaveCount(7);
});

test("explains invalid and missing users", async ({ page }) => {
  await page.goto("/?user=not_valid");
  await expect(page.locator("#status")).toHaveText("Type a valid GitHub username.");
  await page.goto("/?user=nobody");
  await expect(page.locator("#status")).toHaveText("That user does not exist.");
});

test("explains that organizations have no achievements", async ({ page }) => {
  for (const link of ["/?user=github", "/?user=octocat&vs=github"]) {
    await page.goto(link);
    await expect(page.locator("#status")).toHaveText("github is an organization. Only people have achievements.");
    await expect(page.getByRole("listitem")).toHaveCount(0);
  }
});

test("says a time to retry when GitHub will answer again", async ({ page }) => {
  // Half past a minute: that minute is too early, the next one is not.
  const reset = Math.floor(Date.now() / 6e4) * 60 + 150, cors = { "access-control-allow-origin": "*", "access-control-expose-headers": "X-RateLimit-Reset, X-RateLimit-Remaining, Retry-After" };
  let headers = { "x-ratelimit-reset": String(reset), "x-ratelimit-remaining": "0" };
  await page.route("https://api.github.com/**", (route) => route.fulfill({ status: 403, headers: { ...cors, ...headers }, json: {} }));
  const clock = (seconds) => page.evaluate((ms) => new Date(ms).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" }), seconds * 1000);
  await page.goto("/?user=octocat");
  await expect(page.locator("#status")).toHaveText(`GitHub's request limit was reached. Try again at ${await clock(reset + 30)}.`);
  // Too many requests at once: requests are left, and the reset of the hour says nothing about when to retry.
  headers = { "x-ratelimit-reset": String(reset + 3000), "x-ratelimit-remaining": "40" };
  await page.reload();
  await expect(page.locator("#status")).toHaveText("GitHub's request limit was reached. Try again later.");
  headers["retry-after"] = "600";
  const before = Date.now() / 1000;
  await page.reload();
  await expect(page.locator("#status")).toContainText("Try again at");
  const minutes = [before, Date.now() / 1000].map((s) => Math.ceil((s + 600) / 60) * 60);
  expect(await Promise.all(minutes.map(clock))).toContain((await page.locator("#status").textContent()).match(/at (.*)\.$/)[1]);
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
    await item(page, "Pull Shark").locator("summary:visible").first().click();
    await expect(page.locator('a[href$="/discussions/203416"]:visible')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test("has no accessibility problems that can be checked automatically", async ({ page }) => {
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByRole("listitem")).toHaveCount(8);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.goto("/?user=octocat&vs=hubot");
    await page.getByLabel("Galaxy Brain count").fill("8");
    for (const section of await page.locator("summary:visible").all()) await section.click();
    await expect(item(page, "Pull Shark")).toContainText("Each bar is a day.");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
});
