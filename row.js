// The row of an achievement on the page.
//
// Most of it changes when the person types or chooses something. Each of those parts is a function that returns
// its elements and "draw", which shows what is known now. "view" is what the page knows of the user, in app.js.
import { mergedBy } from "./account.js";
import { barChart, lineChart } from "./chart.js";
import { confetti, el } from "./dom.js";
import { showDay, showNumber, tierInText, tierName } from "./format.js";
import { merged } from "./github.js";
import { estimate, points } from "./history.js";
import { DELAYS, t } from "./i18n.js";
import { hasTiers, isLate, known, progress } from "./progress.js";
import { savedCounts, savedGoals, savedTiers } from "./storage.js";
import { timeline } from "./timeline.js";

export const isGold = (achievement, view) =>
  hasTiers(achievement) && known(achievement, view).count >= achievement.tiers.at(-1);

export const howTo = (achievement) => t.how[achievement.id] || achievement.how;

// Something that is shown when it is opened.
const details = (summary, ...content) => el("details", {}, el("summary", { textContent: summary }), ...content);

function progressBar(label, className) {
  const fill = el("i");
  const bar = el("div", { className, role: "progressbar", ariaLabel: label }, fill);
  const show = (percent) => {
    fill.style.width = percent + "%";
    bar.ariaValueNow = percent;
  };
  return { bar, show };
}

// The public count, with a link to where it comes from.
function countLink({ id, name }, { user, counts }) {
  const href =
    id === "pull-shark"
      ? `https://github.com/search?type=pullrequests&q=${mergedBy(user)}`
      : `https://github.com/${user}?tab=repositories&sort=stargazers`;
  const count = showNumber(counts[id]);
  return el("a", { className: "count", href, ariaLabel: `${name}: ${count}, GitHub`, textContent: count });
}

function tickBox({ id, name }, view, edit) {
  const box = el("input", { type: "checkbox", checked: view.own[id] > 0, ariaLabel: name });
  box.oninput = () =>
    edit(() => {
      view.own[id] = Number(box.checked);
      savedCounts.save(view.user, view.own);
    });
  return box;
}

const toCount = (text) => Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(Number(text) || 0)));

function countBox({ id, name }, view, edit) {
  const saved = () => view.own[id] ?? "";
  const box = el("input", { type: "number", min: 0, step: 1, inputMode: "numeric", value: saved() });
  box.ariaLabel = t.count(name);
  box.oninput = () =>
    edit(() => {
      // A count nobody typed is not a zero.
      if (box.value === "") delete view.own[id];
      else view.own[id] = toCount(box.value);
      savedCounts.save(view.user, view.own);
    });
  // What was typed may not be what was saved, as with "8.7".
  box.onchange = () => {
    box.value = saved();
  };
  return box;
}

function valueOf(achievement, view, edit) {
  if (achievement.auto) return countLink(achievement, view);
  return hasTiers(achievement) ? countBox(achievement, view, edit) : tickBox(achievement, view, edit);
}

function progressText(achievement, { count, isAtMost }) {
  const { level, next, left, percent } = progress(achievement.tiers, count);
  if (!hasTiers(achievement)) return next === null ? t.unlocked : t.left(percent, left, "", isAtMost);
  if (next === null) return t.all;
  const unlocked = level ? t.has(tierName(level - 1)) : "";
  return unlocked + t.left(percent, left, tierInText(level), isAtMost);
}

// GitHub's page of the accepted answers of a user. The API does not count them without a login.
// The ones in GitHub's own forum do not count for the badge.
function answersLink(user) {
  const query = encodeURIComponent(`answered-by:${user} -repo:community/community`);
  return el("a", { href: `https://github.com/search?type=discussions&q=${query}`, textContent: t.answers });
}

function progressPart(achievement, view) {
  const { bar, show } = progressBar(achievement.name, "bar");
  const text = el("p");
  const start = el("p");

  const draw = (now) => {
    const { count, isFloor } = now;
    const { level, next, percent } = progress(achievement.tiers, count);
    start.hidden = !isFloor || next === null;
    start.textContent = isFloor ? t.from(tierInText(level - 1), showNumber(count)) : "";
    bar.classList.toggle("gold", isGold(achievement, view));
    bar.hidden = count === undefined;
    if (count === undefined) {
      text.textContent = hasTiers(achievement) ? t.unknown : t.unticked;
      return;
    }
    show(percent);
    text.textContent = progressText(achievement, now);
  };
  return { nodes: [bar, text, start], draw };
}

// A list of the tiers of an achievement. What is chosen is kept in a part of the view: "goals" or "tiers".
function tierList(achievement, { chosen, label, none, describe, onChoose }) {
  const options = achievement.tiers.map((_, level) => el("option", { value: level, textContent: describe(level) }));
  const list = el("select", { ariaLabel: label }, el("option", { value: "", textContent: none }), ...options);
  list.value = chosen[achievement.id] ?? "";
  list.onchange = () =>
    onChoose(() => {
      if (list.value === "") delete chosen[achievement.id];
      else chosen[achievement.id] = Number(list.value);
    });
  return list;
}

// The tier the profile shows, for when the count is not known or misses something.
// It says "Base" for a badge without a number.
function profileTier(achievement, view, edit) {
  const list = tierList(achievement, {
    chosen: view.tiers,
    label: `${t.seen}: ${achievement.name}`,
    none: t.blank,
    describe: (level) => tierName(level) + (level ? ` (x${level + 1})` : ""),
    onChoose: (choose) =>
      edit(() => {
        choose();
        savedTiers.save(view.user, view.tiers);
      }),
  });
  return el("label", { className: "seen" }, t.seen + " ", list);
}

// The tier someone wants to reach: a line with its own small bar, and the list to choose it from.
function goalPart(achievement, view, edit) {
  const label = t.goalFor(achievement.name);
  const { bar, show } = progressBar(label, "bar thin");
  const text = el("p");
  const line = el("div", { className: "goal" }, text, bar);
  const list = tierList(achievement, {
    chosen: view.goals,
    label,
    none: t.goalNone,
    describe: (level) => `${tierName(level)} (${showNumber(achievement.tiers[level])})`,
    onChoose: (choose) =>
      edit(() => {
        choose();
        savedGoals.save(view.user, view.goals);
      }),
  });

  const draw = ({ count, isAtMost }) => {
    const level = view.goals[achievement.id];
    line.hidden = level === undefined;
    if (line.hidden) return;
    const tier = tierInText(level);
    bar.hidden = count === undefined;
    if (count === undefined) {
      text.textContent = `${t.goal}: ${tier}`;
      return;
    }
    const { next, left, percent } = progress([achievement.tiers[level]], count);
    text.textContent = `${t.goal}: ${next === null ? t.goalDone(tier) : t.left(percent, left, tier, isAtMost)}`;
    show(percent);
  };
  return { line, choice: details(t.goal, list), draw };
}

// The saved days, and when the next tier would come at their pace.
function historyPart(achievement, view) {
  const chart = el("div");
  const trend = details(t.history, chart);
  const guess = el("p");

  // Towards the goal if there is one still to reach, or else the next tier.
  const nextLevel = (count) => {
    const goal = view.goals[achievement.id];
    return count < achievement.tiers[goal] ? goal : achievement.tiers.findIndex((tier) => count < tier);
  };
  const draw = ({ count, isFloor }) => {
    const days = hasTiers(achievement) ? points(view.history, achievement.id) : [];
    trend.hidden = !days.length;
    chart.replaceChildren(...(days.length ? lineChart(days) : []));

    const level = nextLevel(count);
    const canEstimate = days.length && level >= 0 && !isFloor;
    const day = canEstimate ? estimate(days, achievement.tiers[level]) : null;
    guess.hidden = !day;
    guess.textContent = day ? t.estimate(tierInText(level), showDay(day)) : "";
  };
  return { trend, guess, draw };
}

// Why a badge can be missing on the profile. The page cannot see badges, so it asks.
function latePart(achievement, view) {
  const question = el("summary");
  const thread = el("a", { href: DELAYS, textContent: t.lateThread });
  const settings = el("a", { href: "https://github.com/settings/profile", textContent: t.lateSettings });
  const box = el("details", {}, question, el("p", { textContent: t.lateWhy }), thread, " ", settings);
  const draw = ({ count }) => {
    box.hidden = !isLate(achievement, view);
    if (box.hidden) return;
    const { level } = progress(achievement.tiers, count);
    question.textContent = t.late(tierInText(level - 1));
  };
  return { box, draw };
}

function versus({ id, auto }, { counts, rival }) {
  const line = el("p", { className: "versus" });
  if (rival && auto) {
    const other = rival.counts[id];
    const gap = counts[id] - other;
    const sign = gap > 0 ? "+" : "";
    line.textContent = `vs ${rival.login}: ${showNumber(other)} (${sign}${showNumber(gap)})`;
  }
  return line;
}

function mergedChart({ total, dates }) {
  const data = timeline(dates, new Date());
  if (!data) throw new Error(t.failed);
  const partial = dates.length < total ? " " + t.partial(showNumber(dates.length), showNumber(total)) : "";
  return [barChart(data), el("p", { textContent: t.bars[data.unit] + partial })];
}

// Loaded only when it is opened, because it takes up to 3 more requests from GitHub's limit.
function mergedOverTime(user) {
  const body = el("div", { role: "status" });
  const box = details(t.merged, body);
  let isAsked = false;
  box.ontoggle = async () => {
    if (!box.open || isAsked) return;
    isAsked = true;
    body.textContent = t.checking;
    try {
      body.replaceChildren(...mergedChart(await merged(user)));
    } catch (error) {
      body.textContent = error.message;
      isAsked = false;
    }
  };
  return box;
}

function titleOf(achievement, medal) {
  const name = el("h2", {}, achievement.name + " ", medal);
  return el("div", {}, name, el("p", { textContent: howTo(achievement) }));
}

// "onEdit" keeps an edit and updates the rest of the page.
export function achievementRow(achievement, view, onEdit) {
  const edit = (change) => {
    const wasGold = isGold(achievement, view);
    change();
    onEdit();
    draw();
    if (!wasGold && isGold(achievement, view)) confetti();
  };

  const medal = el("span", { className: "medal", hidden: true, role: "img", ariaLabel: t.tiers.Gold });
  const bar = progressPart(achievement, view);
  const goal = hasTiers(achievement) ? goalPart(achievement, view, edit) : null;
  const history = historyPart(achievement, view);
  const late = latePart(achievement, view);
  const answers = achievement.id === "galaxy-brain" ? [answersLink(view.user)] : [];
  const hasMerged = achievement.id === "pull-shark" && view.counts[achievement.id] > 0;

  function draw() {
    const now = known(achievement, view);
    for (const part of [bar, goal, history, late]) part?.draw(now);
    medal.hidden = !isGold(achievement, view);
  }
  draw();

  return el(
    "li",
    {},
    el("header", {}, titleOf(achievement, medal), valueOf(achievement, view, edit)),
    ...bar.nodes,
    ...answers,
    ...(goal ? [profileTier(achievement, view, edit), goal.line] : []),
    history.guess,
    versus(achievement, view),
    late.box,
    details(t.tip, el("p", { textContent: t.tips[achievement.id] })),
    ...(goal ? [goal.choice] : []),
    history.trend,
    ...(hasMerged ? [mergedOverTime(view.user)] : []),
  );
}
