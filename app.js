import { ACHIEVEMENTS, TIERS, ahead, parseUser, progress, standing } from "./progress.js";
import { conflicts, fromFile, hasCounts, mergeTiers, toFile } from "./counts.js";
import { barChart, lineChart, showDay } from "./chart.js";
import { $, confetti, download, el } from "./dom.js";
import { load, merged } from "./github.js";
import { addDay, dayOf, estimate, mergeHistory, points } from "./history.js";
import { drawCard } from "./image.js";
import { DELAYS, lang, t, TEXTS } from "./i18n.js";
import { forget, isAbout, read, readAll, readAllGoals, readAllHistory, readAllTiers, readGoals, readHistory, readTiers, save, saveGoals, saveHistory, saveTiers } from "./storage.js";
import { timeline } from "./timeline.js";

document.documentElement.lang = lang;
$("lead").textContent = t.lead; $("go").textContent = t.check; $("copy").textContent = t.copy; $("foot").textContent = t.foot;
$("near-text").textContent = t.near; $("hide-text").textContent = t.hide; $("intro").textContent = t.intro; $("demo").textContent = t.demo; $("user").placeholder = t.user; $("rival").placeholder = t.rival; $("rival").setAttribute("aria-label", t.rival); $("user").setAttribute("aria-label", t.user);

// What is known of an achievement: its count, or the start of the tier seen on the profile.
const known = (a) => standing(a.tiers, a.auto ? view.counts[a.id] : view.own[a.id], view.tiers[a.id]);

function total() {
  const amounts = ACHIEVEMENTS.map((a) => known(a).n), done = ACHIEVEMENTS.filter((a, i) => amounts[i] >= a.tiers[0]).length;
  const blank = amounts.filter((n) => n === undefined).length;
  $("total").textContent = t.total(done, ACHIEVEMENTS.length) + (blank ? ", " + t.missingCounts(blank) : "");
}

const isGold = (a, n) => a.tiers.length > 1 && n >= a.tiers.at(-1);

// The tier someone wants to reach: a line with its own small bar, and the list to choose it from.
function goalFor(a, redraw) {
  const fill = el("i"), bar = el("div", { className: "bar thin" }, fill), text = el("p"), line = el("div", { className: "goal" }, text, bar);
  bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-label", t.goalFor(a.name));
  const pick = el("select", { ariaLabel: t.goalFor(a.name) }, el("option", { value: "", textContent: t.goalNone }), ...a.tiers.map((n, i) => el("option", { value: i, textContent: `${t.tiers[TIERS[i]]} (${n.toLocaleString(lang)})` })));
  pick.value = view.goals[a.id] ?? "";
  const draw = (n, most) => {
    const level = view.goals[a.id], p = level === undefined ? null : progress([a.tiers[level]], n);
    line.hidden = !p;
    if (!p) return;
    bar.hidden = n === undefined;
    if (n === undefined) { text.textContent = `${t.goal}: ${t.tiers[TIERS[level]].toLowerCase()}`; return; }
    text.textContent = `${t.goal}: ` + (p.next === null ? t.goalDone(t.tiers[TIERS[level]].toLowerCase()) : t.left(p.percent, p.left, t.tiers[TIERS[level]].toLowerCase(), most));
    fill.style.width = p.percent + "%"; bar.setAttribute("aria-valuenow", p.percent);
  };
  pick.onchange = () => {
    if (pick.value === "") delete view.goals[a.id]; else view.goals[a.id] = +pick.value;
    saveGoals(view.user, view.goals); view.kept = true; record(); showClear(); redraw();
  };
  return { line, choose: el("details", {}, el("summary", { textContent: t.goal }), pick), draw };
}

// The tier the profile shows, for when the count is not known or misses something. It says "Base" for a badge without a number.
function tierFor(a, changed) {
  const name = t.seen, pick = el("select", { ariaLabel: `${name}: ${a.name}` }, el("option", { value: "", textContent: t.blank }), ...a.tiers.map((_, i) => el("option", { value: i, textContent: t.tiers[TIERS[i]] + (i ? ` (x${i + 1})` : "") })));
  pick.value = view.tiers[a.id] ?? "";
  pick.onchange = () => {
    const before = isGold(a, known(a).n);
    if (pick.value === "") delete view.tiers[a.id]; else view.tiers[a.id] = +pick.value;
    saveTiers(view.user, view.tiers); view.kept = true; record(); changed(); total(); showClear();
    if (!before && isGold(a, known(a).n)) confetti();
  };
  return el("label", { className: "seen" }, name + " ", pick);
}

// Loaded only when it is opened, because it takes up to 3 more requests from GitHub's limit.
function mergedOverTime(user) {
  const body = el("div"), box = el("details", {}, el("summary", { textContent: t.merged }), body);
  body.setAttribute("role", "status");
  let done = false;
  box.ontoggle = async () => {
    if (!box.open || done) return;
    done = true;
    body.textContent = t.checking;
    try {
      const { total, dates } = await merged(user), data = timeline(dates, new Date());
      if (!data) { body.textContent = t.failed; done = false; return; }
      body.replaceChildren(barChart(data), el("p", { textContent: t.bars[data.unit] + (dates.length < total ? " " + t.partial(dates.length.toLocaleString(lang), total.toLocaleString(lang)) : "") }));
    } catch (e) { body.textContent = e.message; done = false; }
  };
  return box;
}

// Why a badge can be missing on the profile. The page cannot see badges, so it asks.
function lateFor(a) {
  const ask = el("summary"), box = el("details", {}, ask, el("p", { textContent: t.lateWhy }), el("a", { href: DELAYS, textContent: t.lateThread }), " ", el("a", { href: "https://github.com/settings/profile", textContent: t.lateSettings }));
  const draw = () => {
    const count = a.auto ? view.counts[a.id] : view.own[a.id];
    box.hidden = !ahead(a.tiers, count, view.tiers[a.id]);
    if (!box.hidden) ask.textContent = t.late(t.tiers[TIERS[progress(a.tiers, count).level - 1]].toLowerCase());
  };
  return { box, draw };
}

function row(user, a, counts, own, rival) {
  const medal = el("span", { className: "medal", hidden: true, role: "img", ariaLabel: t.tiers.Gold });
  const fill = el("i"), text = el("p"), bar = el("div", { className: "bar" }, fill);
  bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-label", a.name);
  const line = el("div"), trend = el("details", {}, el("summary", { textContent: t.history }), line);
  const goal = a.tiers.length > 1 ? goalFor(a, () => draw()) : null, guess = el("p"), from = el("p"), late = lateFor(a);
  const draw = () => {
    const { n, floor } = known(a), most = a.auto || floor;
    goal?.draw(n, most); late.draw();
    const days = a.tiers.length > 1 ? points(view.history, a.id) : [];
    trend.hidden = !days.length; line.replaceChildren(...(days.length ? lineChart(days) : []));
    // Towards the goal if there is one still to reach, or else the next tier.
    const chosen = view.goals[a.id], level = n < a.tiers[chosen] ? chosen : a.tiers.findIndex((tier) => n < tier), day = days.length && level >= 0 && !floor ? estimate(days, a.tiers[level]) : null;
    guess.hidden = !day; guess.textContent = day ? t.estimate(t.tiers[TIERS[level]].toLowerCase(), showDay(day)) : "";
    const p = progress(a.tiers, n), tier = a.tiers.length > 1;
    from.hidden = !floor || p.next === null; from.textContent = floor ? t.from(t.tiers[TIERS[p.level - 1]].toLowerCase(), n.toLocaleString(lang)) : "";
    bar.hidden = n === undefined;
    bar.classList.toggle("gold", isGold(a, n)); medal.hidden = !isGold(a, n);
    // A count nobody typed is not a zero.
    if (n === undefined) { text.textContent = tier ? t.unknown : t.unticked; return; }
    fill.style.width = p.percent + "%"; bar.setAttribute("aria-valuenow", p.percent);
    const has = p.level ? (tier ? t.has(t.tiers[TIERS[p.level - 1]]) : t.unlocked) : "";
    text.textContent = p.next === null ? (tier ? t.all : has) : has + t.left(p.percent, p.left, tier ? t.tiers[TIERS[p.level]].toLowerCase() : "", most);
  };
  let value;
  if (a.auto) value = el("a", { className: "count", href: a.id === "pull-shark" ? `https://github.com/search?type=pullrequests&q=${encodeURIComponent(`author:${user} is:pr is:merged`)}` : `https://github.com/${user}?tab=repositories&sort=stargazers`, ariaLabel: `${a.name}: ${counts[a.id].toLocaleString(lang)}, GitHub`, textContent: counts[a.id].toLocaleString(lang) });
  else {
    const once = a.tiers.length === 1;
    value = el("input", once ? { type: "checkbox", checked: own[a.id] > 0 } : { type: "number", min: 0, step: 1, inputMode: "numeric", value: own[a.id] ?? "" });
    value.setAttribute("aria-label", once ? a.name : t.count(a.name));
    if (!once) value.onchange = () => { value.value = own[a.id] ?? ""; };
    value.oninput = () => { const before = isGold(a, known(a).n); if (!once && value.value === "") delete own[a.id]; else own[a.id] = once ? +value.checked : Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(+value.value || 0))); save(user, own); view.kept = true; record(); draw(); total(); showClear(); if (!before && isGold(a, known(a).n)) confetti(); };
  }
  draw();
  const versus = el("p", { className: "versus" });
  if (rival && a.auto) {
    const other = rival.counts[a.id], gap = counts[a.id] - other;
    versus.textContent = `vs ${rival.login}: ${other.toLocaleString(lang)} (${gap > 0 ? "+" : ""}${gap.toLocaleString(lang)})`;
  }
  return el("li", {}, el("header", {}, el("div", {}, el("h2", {}, a.name + " ", medal), el("p", { textContent: t.how[a.id] || a.how })), value), bar, text, from, ...(goal ? [tierFor(a, () => draw()), goal.line] : []), guess, versus, late.box, el("details", {}, el("summary", { textContent: t.tip }), el("p", { textContent: t.tips[a.id] })), ...(goal ? [goal.choose] : []), trend, ...(a.id === "pull-shark" && counts[a.id] ? [mergedOverTime(user)] : []));
}

for (const code of Object.keys(TEXTS)) $("lang").append(el("option", { value: code, lang: code, selected: code === lang, textContent: new Intl.DisplayNames(code, { type: "language" }).of(code) }));
$("lang").setAttribute("aria-label", t.language);
$("lang").onchange = () => { try { localStorage.setItem("badgebar-lang", $("lang").value); location.reload(); } catch { /* blocked storage */ } };

const showClear = () => { $("clear").hidden = !hasCounts(view.own) && !view.history.length && !Object.keys(view.goals).length && !Object.keys(view.tiers).length; };
$("clear").textContent = t.clear;
$("clear").onclick = () => {
  if (!confirm(t.clearAsk)) return;
  forget(view.user);
  Object.assign(view, { own: {}, history: [], goals: {}, tiers: {}, kept: false });
  render();
  $("user").focus();
};

let view = null;

// Saves today's numbers of the users that matter here: typed in the form, or with counts or history already.
function record() {
  if (!view.kept) return;
  view.history = addDay(readHistory(view.user), dayOf(new Date()), { ...view.own, ...view.counts });
  saveHistory(view.user, view.history);
}

function render() {
  const { user, counts, own, rival } = view, amount = (a) => known(a).n ?? 0;
  const list = ACHIEVEMENTS.filter((a) => !$("hide").checked || amount(a) < a.tiers[0]);
  const rank = (a) => { const p = progress(a.tiers, amount(a)); return p.next === null ? -1 : p.percent; };
  if ($("near").checked) list.sort((a, b) => rank(b) - rank(a));
  $("list").replaceChildren(...list.map((a) => row(user, a, counts, own, rival)));
  total();
  $("real-link").href = "https://github.com/" + user; $("real-link").textContent = t.profile(view.login); $("real").hidden = false;
  showClear();
}
$("real-text").textContent = t.real;
$("near").onchange = $("hide").onchange = render;

function reset() {
  $("list").replaceChildren(); $("start").hidden = $("clear").hidden = $("copy").hidden = $("image").hidden = $("options").hidden = $("real").hidden = true;
  $("total").textContent = $("status").textContent = ""; document.title = "BadgeBar";
}

function start() {
  run++;
  reset();
  $("start").hidden = false;
  try { $("user").value = localStorage.getItem("badgebar-last") || ""; } catch { /* blocked storage */ }
  $("list").replaceChildren(...ACHIEVEMENTS.map((a) => el("li", {}, el("h2", { textContent: a.name }), el("p", { textContent: t.how[a.id] || a.how }), el("p", { textContent: t.steps(a.tiers) }))));
}
$("demo").onclick = () => { $("user").value = "octocat"; check("octocat"); $("status").focus(); };

let run = 0;
async function check(input, other = "", { add = true, typed = false } = {}) {
  const user = parseUser(input), second = parseUser(other), id = ++run;
  reset();
  if (!user || (other.trim() && !second)) { $("status").textContent = t.invalid; return; }
  $("status").textContent = t.checking;
  try {
    const { login, counts } = await load(user);
    const rival = second && second.toLowerCase() !== user.toLowerCase() ? await load(second) : null;
    if (id !== run) return;
    $("status").textContent = t.progress(login);
    document.title = login + (rival ? " vs " + rival.login : "") + " | BadgeBar";
    // Only a typed username is remembered, not the demo or a shared link.
    if (typed) try { localStorage.setItem("badgebar-last", login); } catch { /* blocked storage */ }
    const own = read(user), past = readHistory(user), goals = readGoals(user), tiers = readTiers(user);
    view = { user, login, counts, own, rival, history: past, goals, tiers, kept: typed || hasCounts(own) || past.length > 0 || Object.keys(goals).length > 0 || Object.keys(tiers).length > 0 };
    record();
    render();
    if (ACHIEVEMENTS.some((a) => isGold(a, known(a).n))) confetti();
    const link = "?user=" + user + (rival ? "&vs=" + rival.login : "");
    if (link !== location.search) history[add ? "pushState" : "replaceState"](null, "", link);
    $("copy").hidden = $("image").hidden = $("options").hidden = false;
  } catch (e) { if (id === run) $("status").textContent = e.message; }
}
$("form").onsubmit = (e) => { e.preventDefault(); check($("user").value, $("rival").value, { typed: true }); };
$("image").textContent = t.image;
$("image").onclick = () => {
  const card = drawCard({ login: view.login, known, dark: matchMedia("(prefers-color-scheme: dark)").matches });
  card.toBlob((blob) => { if (blob) download(blob, `badgebar-${view.login}.png`); });
};
$("copy").onclick = async () => {
  try { await navigator.clipboard.writeText(location.href); $("status").textContent = t.copied + (Object.keys(view.tiers).length ? " " + t.notInLink : ""); }
  catch { $("status").textContent = t.blocked; }
};

$("move-title").textContent = t.move; $("move-how").textContent = t.moveHow; $("save").textContent = t.save; $("load").textContent = t.load;
function savedUsers() {
  const users = readAll();
  if (view) users[view.user.toLowerCase()] = view.own;
  return Object.fromEntries(Object.entries(users).filter(([, own]) => hasCounts(own)));
}
$("save").onclick = () => {
  const users = savedUsers(), past = readAllHistory(), goals = readAllGoals(), tiers = readAllTiers(), any = [users, past, goals, tiers].some((x) => Object.keys(x).length);
  $("move-status").textContent = any ? "" : t.none;
  if (!any) return;
  download(new Blob([toFile(users, past, goals, tiers)], { type: "application/json" }), "badgebar-counts.json");
};
$("load").onclick = () => $("file").click();
$("file").onchange = async () => {
  const file = $("file").files[0];
  if (!file) return;
  const found = file.size < 2e7 ? fromFile(await file.text().catch(() => ""), dayOf(new Date())) : null;
  $("file").value = "";
  if (!found) { $("move-status").textContent = t.badFile; return; }
  const saved = savedUsers(), changed = conflicts(saved, found.users), names = [...new Set([found.users, found.history, found.goals, found.tiers].flatMap(Object.keys))];
  $("move-status").textContent = "";
  if (changed.length && !confirm(t.loadAsk(changed.join(", ")))) return;
  // Days and goals that are already here stay as they are.
  // Object.hasOwn, because "constructor" is a real username and every object has one.
  const kept = names.map((user) => [
    !Object.hasOwn(found.users, user) || save(user, { ...saved[user], ...found.users[user] }),
    !Object.hasOwn(found.history, user) || saveHistory(user, mergeHistory(readHistory(user), found.history[user])),
    !Object.hasOwn(found.goals, user) || saveGoals(user, { ...found.goals[user], ...readGoals(user) }),
    !Object.hasOwn(found.tiers, user) || saveTiers(user, mergeTiers(readTiers(user), found.tiers[user])),
  ].every(Boolean)).every(Boolean);
  if (view) { view.own = { ...view.own, ...found.users[view.user.toLowerCase()] }; view.goals = { ...found.goals[view.user.toLowerCase()], ...view.goals }; view.tiers = mergeTiers(view.tiers, found.tiers[view.user.toLowerCase()]); view.kept ||= names.includes(view.user.toLowerCase()); record(); if (!$("options").hidden) render(); }
  $("move-status").textContent = kept ? t.loaded(names.join(", ")) + (found.skipped ? " " + t.skipped : "") : t.notSaved;
};

// Another tab changed the counts of this user: show them, so the next edit here does not undo them.
addEventListener("storage", (e) => {
  if (!view || !isAbout(e.key, view.user)) return;
  view.own = read(view.user); view.history = readHistory(view.user); view.goals = readGoals(view.user); view.tiers = readTiers(view.user);
  if (!$("options").hidden) render();
});

// Shows what the address says, when the page opens and with the browser's back and forward buttons.
function open() {
  const query = new URLSearchParams(location.search), user = query.get("user") || "", rival = query.get("vs") || "";
  $("user").value = user; $("rival").value = rival;
  if (user) check(user, rival, { add: false });
  else start();
}
addEventListener("popstate", open);
open();
