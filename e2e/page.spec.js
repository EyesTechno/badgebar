import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const DAY = 24 * 60 * 60 * 1000;

const LONGEST_NAME = "a-name-with-all-the-39-letters-it-can-x";

// GitHub's API is faked, so the tests never touch the network or its request limit.
const USERS = {
  octocat: { login: "octocat", prs: 20, stars: 5 },
  hubot: { login: "hubot", prs: 12, stars: 40 },
  monalisa: { login: "monalisa", prs: 420, stars: 0 },
  [LONGEST_NAME]: { login: LONGEST_NAME, prs: 1, stars: 0 },
  newcomer: { login: "newcomer", prs: 1, stars: 0, repositories: 0 },
  github: { login: "github", type: "Organization", prs: 0, stars: 9000 },
};

// A page of merged pull requests, over the last 10 days.
function mergedPage({ prs }, query) {
  const size = Number(query.get("per_page"));
  const from = (query.get("page") - 1) * 100;
  const length = Math.max(0, Math.min(size, prs - from));
  const items = Array.from({ length }, (_, i) => {
    const daysAgo = (from + i) % 10;
    return { pull_request: { merged_at: new Date(Date.now() - daysAgo * DAY).toISOString() } };
  });
  return { total_count: prs, items };
}

function answer({ pathname, searchParams }) {
  const name = pathname.startsWith("/users/")
    ? pathname.split("/")[2]
    : searchParams.get("q").match(/(?:author|user):(\S+)/)[1];
  const user = USERS[name.toLowerCase()];
  if (!user) return { status: 404, json: {} };
  if (pathname === "/search/issues") return { json: mergedPage(user, searchParams) };
  const { login, type = "User", stars, repositories = 1 } = user;
  if (pathname === "/search/repositories") {
    return repositories ? { json: { items: [{ stargazers_count: stars }] } } : { status: 422, json: {} };
  }
  return { json: { login, type, public_repos: repositories } };
}

const fakeApi = (page) =>
  page.route("https://api.github.com/**", (route) => route.fulfill(answer(new URL(route.request().url()))));

test.beforeEach(({ page }) => fakeApi(page));

// The parts of the page that most tests use.
const item = (page, name) => page.getByRole("listitem").filter({ has: page.getByRole("heading", { name }) });
const status = (page) => page.locator("#status");
const tierOf = (page, name) => page.getByRole("combobox", { name: `Tier on the profile: ${name}` });
const goalOf = (page, name) => page.getByRole("combobox", { name: `Goal for ${name}` });
const open = (row, summary) => row.locator("summary", { hasText: summary }).click();
const openMove = (page) => page.getByText("Move my counts to another device").click();

async function search(page, name) {
  await page.getByLabel("GitHub username").fill(name);
  await page.getByRole("button", { name: "See my progress" }).click();
}

async function clearData(page) {
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Clear my data" }).click();
}

const stored = (page, key) => page.evaluate((key) => localStorage.getItem(key), key);

// Saves counts of octocat from some days ago: [[days ago, counts], …]
const saveHistory = (page, snapshots) =>
  page.evaluate((snapshots) => {
    const twoDigits = (number) => String(number).padStart(2, "0");
    const history = snapshots.map(([daysAgo, counts]) => {
      const date = new Date();
      date.setDate(date.getDate() - daysAgo);
      const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(twoDigits).join("-");
      return { day, counts };
    });
    localStorage.setItem("badgebar-history:octocat", JSON.stringify(history));
  }, snapshots);

const countsFile = (text) => ({ name: "counts.json", mimeType: "application/json", buffer: Buffer.from(text) });
const loadFile = (page, content) =>
  page.locator("#file").setInputFiles(countsFile(typeof content === "string" ? content : JSON.stringify(content)));

async function downloadFrom(page, button) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: button }).click();
  return download;
}

// The texts of the downloaded image, noted when the page draws them: the width of each one, the most it can take,
// and the size of its letters as a part of the width of the image.
async function imageDrawing(page, button = "Download image") {
  await page.evaluate(() => {
    globalThis.drawn = [];
    const { fillText } = CanvasRenderingContext2D.prototype;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, max) {
      const letters = (parseFloat(this.font.match(/[\d.]+(?=px)/)[0]) * this.getTransform().a) / this.canvas.width;
      globalThis.drawn.push({ text, width: this.measureText(text).width, max, letters });
      return fillText.call(this, text, x, y, max);
    };
  });
  await downloadFrom(page, button);
  return page.evaluate(() => globalThis.drawn);
}

const imageTexts = async (page) => (await imageDrawing(page)).map(({ text }) => text);

async function savedFile(page) {
  const file = await downloadFrom(page, "Save to a file");
  return readFile(await file.path(), "utf8");
}

test("says what achievements are and shows each one before a search", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#intro")).toContainText("Achievements are badges that GitHub adds to a profile");
  await expect(page.getByRole("listitem")).toHaveCount(8);
});

test("shows the progress of a typed user and links to it", async ({ page }) => {
  await page.goto("/");
  await search(page, "@octocat");
  await expect(status(page)).toHaveText("Progress for octocat");
  await expect(item(page, "Pull Shark")).toContainText("Bronze unlocked. 15%, at most 108 to go for silver");
  await expect(page).toHaveURL(/\?user=octocat$/);
});

test("shows the bars in high contrast", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/?user=octocat");
  const bar = item(page, "Pull Shark").getByRole("progressbar", { name: "Pull Shark", exact: true });
  await expect(bar).toBeVisible();
  const [track, fill] = await bar.evaluate((track) =>
    [track, track.firstElementChild].map((part) => getComputedStyle(part).backgroundColor),
  );
  expect(fill).not.toBe(track);
});

test("keeps the keyboard in place when the demo button goes away", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try it with octocat" }).press("Enter");
  await expect(status(page)).toHaveText("Progress for octocat");
  await expect(status(page)).toBeFocused();
});

test("says that the public counts can be lower than the real badges", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#real")).toBeHidden();
  await page.goto("/?user=octocat");
  await expect(page.locator("#real")).toContainText("the real badge can be higher");
  await expect(page.getByRole("link", { name: "See the badges on octocat's GitHub profile" })).toHaveAttribute(
    "href",
    "https://github.com/octocat",
  );
  await expect(item(page, "Starstruck")).toContainText("at most 11 to go");
  await expect(item(page, "Galaxy Brain")).not.toContainText("at most");
  await page.goto("/?user=nobody");
  await expect(status(page)).toContainText("GitHub has no user called nobody.");
  await expect(page.locator("#real")).toBeHidden();
});

test("says how to find what GitHub's API does not give, also for another person", async ({ page }) => {
  await page.goto("/?user=hubot");
  await expect(page.locator("#real")).toContainText("does not give the other six, for anyone");
  await expect(page.locator("#real")).toContainText("they may be hidden");
  const answers = item(page, "Galaxy Brain").getByRole("link", { name: "Count the accepted answers on GitHub" });
  await expect(answers).toHaveAttribute(
    "href",
    "https://github.com/search?type=discussions&q=answered-by%3Ahubot%20-repo%3Acommunity%2Fcommunity",
  );
});

test("does not take a count nobody typed for a zero", async ({ page }) => {
  await page.goto("/?user=octocat");
  const galaxy = item(page, "Galaxy Brain");
  const count = page.getByLabel("Galaxy Brain count");
  await expect(page.locator("#total")).toHaveText("1 of 8 unlocked, 6 not filled in");
  await expect(galaxy).toContainText("Choose the tier you see on the profile, or type the count.");
  await expect(galaxy).not.toContainText("0%");
  await expect(galaxy.getByRole("progressbar")).toHaveCount(0);
  await expect(item(page, "YOLO")).toContainText("Tick it if the badge is on the profile.");
  await open(galaxy, "Goal");
  await goalOf(page, "Galaxy Brain").selectOption("Gold (32)");
  await expect(galaxy).toContainText("Goal: gold");
  await expect(galaxy).not.toContainText("to go");
  await count.fill("0");
  await expect(galaxy).toContainText("0%, 2 to go for base");
  await expect(galaxy).toContainText("Goal: 0%, 32 to go for gold");
  await expect(page.locator("#total")).toHaveText("1 of 8 unlocked, 5 not filled in");
  await page.reload();
  await expect(count).toHaveValue("0");
  await count.fill("");
  await expect(galaxy).toContainText("Choose the tier you see");
  await page.getByLabel("Hide unlocked").check();
  await expect(galaxy).toBeVisible();
});

test("starts the bars from the tier on the profile", async ({ page }) => {
  await page.goto("/?user=octocat");
  const shark = item(page, "Pull Shark");
  const seen = tierOf(page, "Pull Shark");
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
  await tierOf(page, "Galaxy Brain").selectOption("Bronze (x2)");
  await expect(galaxy).toContainText("Bronze unlocked. 50%, at most 8 to go for silver");
  await expect(page.locator("#total")).toHaveText("2 of 8 unlocked, 5 not filled in");
  await open(galaxy, "Goal");
  await goalOf(page, "Galaxy Brain").selectOption("Gold (32)");
  await expect(galaxy).toContainText("Goal: 25%, at most 24 to go for gold");
  await page.getByLabel("Galaxy Brain count").fill("12");
  await expect(galaxy).toContainText("Bronze unlocked. 75%, 4 to go for silver");
  await expect(galaxy).toContainText("Goal: 37%, 20 to go for gold");

  await clearData(page);
  await expect(seen).toHaveValue("");
  expect(await stored(page, "badgebar-tiers:octocat")).toBeNull();
});

test("explains why a badge can be late only when the count reaches its tier", async ({ page }) => {
  await page.goto("/?user=octocat");
  const late = page.locator("summary:visible", { hasText: "Don't see the" });
  const shark = item(page, "Pull Shark");
  const pair = item(page, "Pair Extraordinaire");
  await expect(late).toHaveText(["Don't see the bronze badge on the profile?"]);
  // With the keyboard: open it, and go through its links.
  await late.press("Enter");
  await expect(shark.getByText("cannot see the badge")).toBeVisible();
  const thread = shark.getByRole("link", { name: "GitHub's thread about the delays" });
  await expect(thread).toHaveAttribute("href", "https://github.com/orgs/community/discussions/203416");
  await expect(shark.getByRole("link", { name: "Profile settings" })).toHaveAttribute(
    "href",
    "https://github.com/settings/profile",
  );
  expect((await thread.boundingBox()).height).toBeGreaterThanOrEqual(40);

  // Whoever sees that tier, or a higher one, has nothing to wait for.
  const seen = tierOf(page, "Pull Shark");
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
  await tierOf(page, "Galaxy Brain").selectOption("Gold (x4)");
  await expect(late).toHaveCount(0);
});

test("says that the link does not have the chosen tiers", async ({ page }) => {
  await page.addInitScript(() => {
    const writeText = async (text) => {
      window.copied = text;
    };
    Object.defineProperty(navigator, "clipboard", { value: { writeText } });
  });
  await page.goto("/?user=octocat");
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(status(page)).toHaveText("Link copied.");
  await tierOf(page, "Pull Shark").selectOption("Gold (x4)");
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(status(page)).toHaveText("Link copied. The tiers you chose stay in this browser and are not in it.");
  expect(await page.evaluate(() => window.copied)).toMatch(/\?user=octocat$/);
});

test("does not estimate a date from a count below the tier on the profile", async ({ page }) => {
  await page.goto("/");
  await saveHistory(page, [
    [20, { "pull-shark": 2 }],
    [10, { "pull-shark": 9 }],
  ]);
  await page.goto("/?user=octocat");
  await expect(item(page, "Pull Shark")).toContainText("Estimate");
  await tierOf(page, "Pull Shark").selectOption("Silver (x3)");
  await expect(item(page, "Pull Shark")).not.toContainText("Estimate");
});

test("moves the tiers to another device and keeps the higher one", async ({ page }) => {
  await page.goto("/?user=octocat");
  await tierOf(page, "Starstruck").selectOption("Silver (x3)");
  await openMove(page);
  const text = await savedFile(page);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await tierOf(page, "Pull Shark").selectOption("Gold (x4)");
  await tierOf(page, "Starstruck").selectOption("Base");
  await openMove(page);
  await loadFile(page, text);
  await expect(page.locator("#move-status")).toHaveText("Counts loaded for octocat.");
  await expect(tierOf(page, "Starstruck")).toHaveValue("2");
  await expect(tierOf(page, "Pull Shark")).toHaveValue("3");
});

test("compares two users from a link", async ({ page }) => {
  await page.goto("/?user=octocat&vs=hubot");
  await expect(item(page, "Pull Shark")).toContainText("vs hubot: 12 (+8)");
  await expect(item(page, "Starstruck")).toContainText("vs hubot: 40 (-35)");
});

test("goes back to the previous user and to the start", async ({ page }) => {
  await page.goto("/");
  for (const name of ["octocat", "hubot"]) {
    await search(page, name);
    await expect(status(page)).toHaveText("Progress for " + name);
  }
  await page.goBack();
  await expect(status(page)).toHaveText("Progress for octocat");
  await expect(page.getByLabel("GitHub username")).toHaveValue("octocat");
  await page.goBack();
  await expect(page.getByRole("button", { name: "Try it with octocat" })).toBeVisible();
  await expect(status(page)).toBeEmpty();
  await page.goForward();
  await expect(status(page)).toHaveText("Progress for octocat");
});

test("keeps the typed counts and clears them", async ({ page }) => {
  await page.goto("/?user=octocat");
  await page.getByLabel("Galaxy Brain count").fill("8");
  await expect(item(page, "Galaxy Brain")).toContainText("Bronze unlocked");
  await page.reload();
  await expect(page.getByLabel("Galaxy Brain count")).toHaveValue("8");
  await clearData(page);
  await expect(page.getByLabel("Galaxy Brain count")).toHaveValue("");
});

test("moves the typed counts to another device", async ({ page }) => {
  await page.goto("/?user=octocat");
  await page.getByLabel("Galaxy Brain count").fill("8");
  await openMove(page);
  const text = await savedFile(page);

  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByLabel("Galaxy Brain count")).toHaveValue("");
  await openMove(page);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Load a file" }).click();
  await (await chooser).setFiles(countsFile(text));
  await expect(page.locator("#move-status")).toHaveText("Counts loaded for octocat.");
  await expect(page.getByLabel("Galaxy Brain count")).toHaveValue("8");
});

test("moves the history to another device", async ({ page }) => {
  await page.goto("/?user=octocat");
  await openMove(page);
  await loadFile(page, {
    badgebar: 1,
    counts: {},
    history: { octocat: [{ day: "2026-01-05", counts: { "pull-shark": 4 } }] },
  });
  await expect(page.locator("#move-status")).toHaveText("Counts loaded for octocat.");
  await open(item(page, "Pull Shark"), "History");
  await expect(item(page, "Pull Shark").getByRole("img", { name: /^From 4 on Jan 5, 2026 to 20 on / })).toBeVisible();
});

test("loads the file of someone with a long history of many users", async ({ page }) => {
  await page.goto("/");
  await openMove(page);
  const days = Array.from({ length: 365 }, (_, i) => ({
    day: new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10),
    counts: { "pull-shark": i, starstruck: i, pair: i, "galaxy-brain": i },
  }));
  const users = Array.from({ length: 40 }, (_, i) => ["user" + i, days]);
  const text = JSON.stringify({ badgebar: 1, counts: {}, history: Object.fromEntries(users) });
  expect(text.length).toBeGreaterThan(1e6);
  await loadFile(page, text);
  await expect(page.locator("#move-status")).toContainText("Counts loaded for user0");
});

test("loads the file of a user named like a part of JavaScript", async ({ page }) => {
  await page.goto("/");
  await openMove(page);
  await loadFile(page, { badgebar: 1, counts: { constructor: { pair: 3 } } });
  await expect(page.locator("#move-status")).toHaveText("Counts loaded for constructor.");
  expect(await stored(page, "badgebar:constructor")).toBe('{"pair":3}');
});

test("asks before a file replaces counts", async ({ page }) => {
  await page.goto("/?user=octocat");
  await page.getByLabel("Galaxy Brain count").fill("8");
  await openMove(page);
  const file = { badgebar: 1, counts: { octocat: { "galaxy-brain": 2, pair: 5 } } };
  page.once("dialog", (dialog) => dialog.dismiss());
  await loadFile(page, file);
  await expect(page.locator("#file")).toHaveValue("");
  await expect(page.getByLabel("Galaxy Brain count")).toHaveValue("8");
  await expect(page.getByLabel("Pair Extraordinaire count")).toHaveValue("");
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toContain("octocat");
    dialog.accept();
  });
  await loadFile(page, file);
  await expect(page.getByLabel("Galaxy Brain count")).toHaveValue("2");
  await expect(page.getByLabel("Pair Extraordinaire count")).toHaveValue("5");
});

test("survives broken files and broken saved counts", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("badgebar:octocat", '{"pair":"<b>","galaxy-brain":2,"nope":1}'));
  await page.goto("/?user=octocat");
  await expect(page.getByLabel("Pair Extraordinaire count")).toHaveValue("");
  await openMove(page);
  await loadFile(page, "{ not json");
  await expect(page.locator("#move-status")).toHaveText("That file has no BadgeBar counts.");
  await expect(page.getByLabel("Galaxy Brain count")).toHaveValue("2");
  await loadFile(page, { badgebar: 1, counts: { octocat: { yolo: 1, pair: -4, nope: 3 } } });
  await expect(page.locator("#move-status")).toHaveText(
    "Counts loaded for octocat. Some values were not valid and were left out.",
  );
  await expect(page.getByRole("checkbox", { name: "YOLO" })).toBeChecked();
  await expect(page.getByLabel("Pair Extraordinaire count")).toHaveValue("");
});

test("draws the history of the saved days", async ({ page }) => {
  await page.goto("/");
  await saveHistory(page, [
    [9, { "pull-shark": 4 }],
    [3, { "pull-shark": 9 }],
  ]);
  await page.goto("/?user=octocat");
  await open(item(page, "Pull Shark"), "History");
  await expect(item(page, "Pull Shark").getByRole("img", { name: /^From 4 on .* to 20 on / })).toBeVisible();
  await expect(item(page, "Pull Shark").locator("circle")).toHaveCount(3);
  await open(item(page, "Starstruck"), "History");
  await expect(item(page, "Starstruck")).toContainText("History starts on");
  await clearData(page);
  await expect(item(page, "Pull Shark").locator("summary", { hasText: "History" })).toBeHidden();
  expect(await stored(page, "badgebar-history:octocat")).toBeNull();
});

test("keeps history only for users typed in the form or with counts", async ({ page }) => {
  const saved = () =>
    page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("badgebar-history:")));
  await page.goto("/?user=octocat");
  await expect(status(page)).toHaveText("Progress for octocat");
  expect(await saved()).toEqual([]);
  await search(page, "hubot");
  await expect(status(page)).toHaveText("Progress for hubot");
  expect(await saved()).toEqual(["badgebar-history:hubot"]);
});

test("estimates the next tier, or the goal, from the saved days", async ({ page }) => {
  await page.goto("/");
  await saveHistory(page, [
    [20, { "pull-shark": 2, starstruck: 5 }],
    [10, { "pull-shark": 9, starstruck: 5 }],
  ]);
  await page.goto("/?user=octocat");
  await expect(item(page, "Pull Shark")).toContainText("Estimate at the pace of the last 30 days: silver, ");
  await expect(item(page, "Starstruck")).not.toContainText("Estimate");
  await open(item(page, "Pull Shark"), "Goal");
  await goalOf(page, "Pull Shark").selectOption("Silver (128)");
  await expect(item(page, "Pull Shark")).toContainText("last 30 days: silver, ");
  await goalOf(page, "Pull Shark").selectOption("Gold (1,024)");
  await expect(item(page, "Pull Shark")).not.toContainText("Estimate");
});

test("shows the progress towards a chosen goal and remembers it", async ({ page }) => {
  await page.goto("/?user=octocat");
  await open(item(page, "Pull Shark"), "Goal");
  await goalOf(page, "Pull Shark").selectOption("Gold (1,024)");
  await expect(item(page, "Pull Shark")).toContainText("Goal: 1%, at most 1,004 to go for gold");
  await page.reload();
  await expect(item(page, "Pull Shark")).toContainText("Goal: 1%, at most 1,004 to go for gold");
  await open(item(page, "Galaxy Brain"), "Goal");
  await goalOf(page, "Galaxy Brain").selectOption("Bronze (8)");
  await page.getByLabel("Galaxy Brain count").fill("8");
  await expect(item(page, "Galaxy Brain")).toContainText("Goal: bronze reached!");
  await clearData(page);
  await expect(page.getByRole("listitem").filter({ hasText: "Goal: " })).toHaveCount(0);
  expect(await stored(page, "badgebar-goals:octocat")).toBeNull();
});

test("loads the merged pull requests only when asked", async ({ page }) => {
  const asked = [];
  page.on("request", (request) => {
    if (request.url().includes("per_page=100")) asked.push(request.url());
  });
  await page.goto("/?user=octocat");
  const shark = item(page, "Pull Shark");
  await expect(status(page)).toHaveText("Progress for octocat");
  expect(asked).toHaveLength(0);
  await open(shark, "Merged over time");
  await expect(shark).toContainText("Each bar is a day.");
  await expect(shark).not.toContainText("Only the last");
  await expect(shark.locator(".chart g")).toHaveCount(10);
  expect(asked).toHaveLength(1);

  await page.goto("/?user=monalisa");
  await open(shark, "Merged over time");
  await expect(shark).toContainText("Only the last 300 of 420 are counted");
  expect(asked).toHaveLength(4);
  await page.reload();
  await open(shark, "Merged over time");
  await expect(shark).toContainText("Only the last 300 of 420 are counted");
  expect(asked).toHaveLength(4);
});

test("downloads an image of the progress", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Download image" })).toBeHidden();
  await page.goto("/?user=octocat");
  const file = await downloadFrom(page, "Download image");
  const png = await readFile(await file.path());
  expect(file.suggestedFilename()).toBe("badgebar-octocat.png");
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
});

test("gives an image for a README that can be read on a phone", async ({ page }) => {
  // What GitHub leaves for the README of a profile on a phone of 360 px.
  const readmeWidth = 278;
  const smallestLetters = 12;
  await page.goto("/");
  await expect(page.locator("#readme")).toBeHidden();
  await page.goto("/?user=octocat");
  await open(page.locator("#readme"), "Put it in the README of my profile");
  const drawing = await imageDrawing(page, "Download the README image");
  const texts = drawing.map(({ text }) => text);
  expect(texts).toEqual(expect.arrayContaining(["octocat", "1 of 8 unlocked", "Pull Shark", "Finishing Touch"]));
  expect(texts).toContain("eyestechno.github.io/badgebar");
  for (const { text, letters } of drawing) {
    expect(letters * readmeWidth, text).toBeGreaterThanOrEqual(smallestLetters);
  }
});

test("gives the text that shows that image in a README", async ({ page }) => {
  await page.addInitScript(() => {
    const writeText = () => Promise.reject(new Error("blocked"));
    Object.defineProperty(navigator, "clipboard", { value: { writeText } });
  });
  await page.goto("/?user=octocat");
  const section = page.locator("#readme");
  await open(section, "Put it in the README of my profile");
  await expect(section).toContainText("to your repository octocat/octocat");
  const file = await downloadFrom(page, "Download the README image");
  const line = page.getByLabel("Paste this in its README.md:");
  const image = `<img src="${file.suggestedFilename()}" width="360" alt="My GitHub achievements">`;
  await expect(line).toHaveValue(`<a href="https://eyestechno.github.io/badgebar/?user=octocat">${image}</a>`);

  // Whoever cannot use the button finds the text already selected.
  await section.getByRole("button", { name: "Copy the text" }).click();
  await expect(section).toContainText("copy the selected text");
  expect(await line.evaluate((field) => field.selectionEnd - field.selectionStart)).toBeGreaterThan(100);
});

test("says on the image the day of its numbers", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-26T12:00:00Z"));
  await page.goto("/?user=octocat");
  await expect(status(page)).toHaveText("Progress for octocat");
  expect(await imageTexts(page)).toContain("Dec 26, 2026 · eyestechno.github.io/badgebar");
});

test("writes a long name smaller on the image, without squeezing its letters", async ({ page }) => {
  await page.goto("/?user=" + LONGEST_NAME);
  await expect(status(page)).toHaveText("Progress for " + LONGEST_NAME);
  const name = (await imageDrawing(page)).find(({ text }) => text === LONGEST_NAME);
  expect(name.width).toBeLessThanOrEqual(name.max);
});

test("marks on the image only what was filled in by hand", async ({ page }) => {
  const legend = "* Filled in by hand, not checked with GitHub";
  await page.goto("/?user=octocat");
  await expect(status(page)).toHaveText("Progress for octocat");
  const untouched = await imageTexts(page);
  expect(untouched).toContain("Galaxy Brain");
  expect(untouched).not.toContain(legend);

  await page.getByLabel("Galaxy Brain count").fill("5");
  await tierOf(page, "Starstruck").selectOption("Base");
  const filled = await imageTexts(page);
  expect(filled).toEqual(expect.arrayContaining(["Galaxy Brain *", "Starstruck *", "Pull Shark", "YOLO", legend]));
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
  // What one tab saves takes a moment to reach the other.
  await expect(page.getByLabel("Pair Extraordinaire count")).toHaveValue("3");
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

test("shows the progress of someone without repositories", async ({ page }) => {
  await page.goto("/?user=newcomer");
  await expect(status(page)).toHaveText("Progress for newcomer");
  await expect(item(page, "Pull Shark")).toContainText("50%, at most 1 to go for base");
  await expect(item(page, "Starstruck")).toContainText("0%, at most 16 to go for base");
});

test("explains invalid and missing users", async ({ page }) => {
  const whatItIs = "It is what follows github.com/ in the address of the profile, without spaces or accents.";
  await page.goto("/");
  for (const name of ["Linus Torvalds", "José", "Мария", "山田太郎", "not_valid"]) {
    await search(page, name);
    await expect(status(page)).toHaveText(`${name} is not a GitHub username. ${whatItIs}`);
  }
  await search(page, "");
  await expect(status(page)).toHaveText("Type a GitHub username.");
  await page.goto("/?user=nobody");
  await expect(status(page)).toContainText("GitHub has no user called nobody.");
});

test("says which of two names is not a username", async ({ page }) => {
  await page.goto("/?user=octocat&vs=José");
  await expect(status(page)).toContainText("José is not a GitHub username.");
});

test("fits a very long name that is not a username", async ({ page }) => {
  await page.goto("/?user=" + "x".repeat(200));
  await expect(status(page)).toContainText("is not a GitHub username.");
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(extra).toBeLessThanOrEqual(0);
});

test("says which of two users is missing, and that a name can change", async ({ page }) => {
  await page.goto("/?user=octocat&vs=nobody");
  await expect(status(page)).toHaveText(
    "GitHub has no user called nobody. If the account changed its name, use the new one.",
  );
});

test("explains that organizations have no achievements", async ({ page }) => {
  for (const link of ["/?user=github", "/?user=octocat&vs=github"]) {
    await page.goto(link);
    await expect(status(page)).toHaveText("github is an organization. Only people have achievements.");
    await expect(page.getByRole("listitem")).toHaveCount(0);
  }
});

test("says to check the connection when an answer is cut short", async ({ page }) => {
  await page.route("https://api.github.com/**", (route) => route.fulfill({ body: '{"login": "octo' }));
  await page.goto("/?user=octocat");
  await expect(status(page)).toHaveText("Could not reach GitHub. Check your connection.");
});

test("says a time to retry when GitHub will answer again", async ({ page }) => {
  let limit;
  const cors = {
    "access-control-allow-origin": "*",
    "access-control-expose-headers": "X-RateLimit-Reset, X-RateLimit-Remaining, Retry-After",
  };
  await page.route("https://api.github.com/**", (route) =>
    route.fulfill({ status: 403, headers: { ...cors, ...limit }, json: {} }),
  );
  const clock = (seconds) =>
    page.evaluate((time) => {
      return new Date(time).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" });
    }, seconds * 1000);

  // Half past a minute: that minute is too early, the next one is not.
  const reset = Math.floor(Date.now() / 60000) * 60 + 150;
  limit = { "x-ratelimit-reset": String(reset), "x-ratelimit-remaining": "0" };
  await page.goto("/?user=octocat");
  const time = await clock(reset + 30);
  await expect(status(page)).toHaveText(`GitHub's request limit was reached. Try again at ${time}.`);

  // Too many requests at once: requests are left, and the reset of the hour says nothing about when to retry.
  limit = { "x-ratelimit-reset": String(reset + 3000), "x-ratelimit-remaining": "40" };
  await page.reload();
  await expect(status(page)).toHaveText("GitHub's request limit was reached. Try again later.");

  limit["retry-after"] = "600";
  const nextMinute = () => Math.ceil((Date.now() / 1000 + 600) / 60) * 60;
  const before = nextMinute();
  await page.reload();
  await expect(status(page)).toContainText("Try again at");
  const after = nextMinute();
  const [, shown] = (await status(page).textContent()).match(/at (.*)\.$/);
  expect([await clock(before), await clock(after)]).toContain(shown);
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
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(extra).toBeLessThanOrEqual(0);
  }
});

test("has no accessibility problems that can be checked automatically", async ({ page }) => {
  const problems = async () => (await new AxeBuilder({ page }).analyze()).violations;
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByRole("listitem")).toHaveCount(8);
    expect(await problems()).toEqual([]);
    await page.goto("/?user=octocat&vs=hubot");
    await page.getByLabel("Galaxy Brain count").fill("8");
    for (const section of await page.locator("summary:visible").all()) await section.click();
    await expect(item(page, "Pull Shark")).toContainText("Each bar is a day.");
    expect(await problems()).toEqual([]);
  }
});
