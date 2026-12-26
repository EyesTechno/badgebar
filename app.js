import { hasCounts } from "./counts.js";
import { $, confetti, download, el } from "./dom.js";
import { load } from "./github.js";
import { addDay, today } from "./history.js";
import { TEXTS, lang, t } from "./i18n.js";
import { drawCard } from "./image.js";
import { addToView, readFile, saveFound, writeFile } from "./move.js";
import { ACHIEVEMENTS, known, parseUser, progress, summary } from "./progress.js";
import { drawReadmeCard, readmeFile, readmeLine } from "./readme-card.js";
import { achievementRow, howTo, isGold } from "./row.js";
import {
  forget,
  isAbout,
  readLastUser,
  saveLanguage,
  saveLastUser,
  savedCounts,
  savedGoals,
  savedHistory,
  savedTiers,
} from "./storage.js";

// What the page knows of the user it shows, or null before the first one:
// - "user" as it was typed, "login" as GitHub writes it, and "rival", the user to compare with or null
// - "counts" are the public ones, and "own" the ones typed here
// - "goals" and "tiers" are the chosen tiers of each achievement, by their index
// - "history" has a snapshot per day, saved only when "isKept"
let view = null;

// Each search has a number, so the answer of an old one is not shown over a new one.
let lastSearch = 0;

const isEmpty = (object) => !Object.keys(object).length;
const hasSaved = ({ own, history, goals, tiers }) =>
  hasCounts(own) || [history, goals, tiers].some((part) => !isEmpty(part));

function writeTexts() {
  document.documentElement.lang = lang;
  const texts = {
    lead: t.lead,
    go: t.check,
    copy: t.copy,
    image: t.image,
    foot: t.foot,
    intro: t.intro,
    demo: t.demo,
    clear: t.clear,
    save: t.save,
    load: t.load,
    "near-text": t.near,
    "hide-text": t.hide,
    "real-text": t.real,
    others: t.others,
    "readme-title": t.readmeTitle,
    "readme-image": t.readmeImage,
    "readme-guide": t.readmeGuide,
    "readme-paste": t.readmePaste,
    "readme-copy": t.readmeCopy,
    "readme-old": t.readmeOld,
    "move-title": t.move,
    "move-how": t.moveHow,
  };
  for (const [id, text] of Object.entries(texts)) $(id).textContent = text;
  for (const id of ["user", "rival"]) {
    $(id).placeholder = t[id];
    $(id).ariaLabel = t[id];
  }
}

function listLanguages() {
  for (const code of Object.keys(TEXTS)) {
    const name = new Intl.DisplayNames(code, { type: "language" }).of(code);
    $("lang").append(el("option", { value: code, lang: code, selected: code === lang, textContent: name }));
  }
  $("lang").ariaLabel = t.language;
}

function showTotal() {
  const { unlocked, unknown } = summary(view);
  const missing = unknown ? ", " + t.missingCounts(unknown) : "";
  $("total").textContent = t.total(unlocked, ACHIEVEMENTS.length) + missing;
}

function showClear() {
  $("clear").hidden = !hasSaved(view);
}

// Saves today's numbers of the users that matter here: typed in the form, or with something saved already.
function record() {
  if (!view.isKept) return;
  view.history = addDay(savedHistory.read(view.user), today(), { ...view.own, ...view.counts });
  savedHistory.save(view.user, view.history);
}

function onEdit() {
  view.isKept = true;
  record();
  showTotal();
  showClear();
}

// The achievements to show, in the order that the person chose.
function wanted() {
  const countOf = (achievement) => known(achievement, view).count ?? 0;
  const closeness = (achievement) => {
    const { next, percent } = progress(achievement.tiers, countOf(achievement));
    return next === null ? -1 : percent;
  };
  const list = ACHIEVEMENTS.filter((one) => !$("hide").checked || countOf(one) < one.tiers[0]);
  return $("near").checked ? list.sort((a, b) => closeness(b) - closeness(a)) : list;
}

function render() {
  $("list").replaceChildren(...wanted().map((achievement) => achievementRow(achievement, view, onEdit)));
  $("real-link").href = "https://github.com/" + view.user;
  $("real-link").textContent = t.profile(view.login);
  $("real").hidden = false;
  showTotal();
  showClear();
}

const isShown = () => !$("options").hidden;

function reset() {
  $("list").replaceChildren();
  for (const id of ["start", "clear", "copy", "image", "readme", "options", "real"]) $(id).hidden = true;
  for (const id of ["total", "status", "readme-status"]) $(id).textContent = "";
  document.title = "BadgeBar";
}

// The page before a search.
function start() {
  lastSearch++;
  reset();
  $("start").hidden = false;
  $("user").value = readLastUser();
  const rows = ACHIEVEMENTS.map((achievement) =>
    el(
      "li",
      {},
      el("h2", { textContent: achievement.name }),
      el("p", { textContent: howTo(achievement) }),
      el("p", { textContent: t.steps(achievement.tiers) }),
    ),
  );
  $("list").replaceChildren(...rows);
}

function readSaved(user) {
  return {
    own: savedCounts.read(user),
    history: savedHistory.read(user),
    goals: savedGoals.read(user),
    tiers: savedTiers.read(user),
  };
}

function show(user, { login, counts }, rival, { isTyped }) {
  $("status").textContent = t.progress(login);
  document.title = login + (rival ? " vs " + rival.login : "") + " | BadgeBar";
  // Only a typed username is remembered, not the demo or a shared link.
  if (isTyped) saveLastUser(login);

  const saved = readSaved(user);
  view = { user, login, counts, rival, ...saved, isKept: isTyped || hasSaved(saved) };
  record();
  render();
  if (ACHIEVEMENTS.some((achievement) => isGold(achievement, view))) confetti();
  $("readme-upload").textContent = t.readmeUpload(login);
  $("readme-line").value = readmeLine(login);
  for (const id of ["copy", "image", "readme", "options"]) $(id).hidden = false;
}

function updateAddress(user, rival, { isNew }) {
  const link = "?user=" + user + (rival ? "&vs=" + rival.login : "");
  if (link === location.search) return;
  if (isNew) history.pushState(null, "", link);
  else history.replaceState(null, "", link);
}

// What is wrong with the usernames in the form, or "" when both can be searched. The second one is optional.
function problemWith(input, otherInput) {
  if (!input.trim()) return t.empty;
  const wrong = [input, otherInput].map((name) => name.trim()).find((name) => name && !parseUser(name));
  return wrong ? t.invalid(wrong) : "";
}

async function search(input, otherInput = "", { isNew = true, isTyped = false } = {}) {
  const user = parseUser(input);
  const other = parseUser(otherInput);
  const id = ++lastSearch;
  reset();
  const problem = problemWith(input, otherInput);
  $("status").textContent = problem || t.checking;
  if (problem) return;
  try {
    const found = await load(user);
    const rival = other && other.toLowerCase() !== user.toLowerCase() ? await load(other) : null;
    if (id !== lastSearch) return;
    show(user, found, rival, { isTyped });
    updateAddress(user, rival, { isNew });
  } catch (error) {
    if (id === lastSearch) $("status").textContent = error.message;
  }
}

// Shows what the address says, when the page opens and with the browser's back and forward buttons.
function open() {
  const query = new URLSearchParams(location.search);
  const user = query.get("user") || "";
  const rival = query.get("vs") || "";
  $("user").value = user;
  $("rival").value = rival;
  if (user) search(user, rival, { isNew: false });
  else start();
}

$("form").onsubmit = (event) => {
  event.preventDefault();
  search($("user").value, $("rival").value, { isTyped: true });
};

$("demo").onclick = () => {
  $("user").value = "octocat";
  search("octocat");
  $("status").focus();
};

$("near").onchange = render;
$("hide").onchange = render;

$("lang").onchange = () => {
  if (saveLanguage($("lang").value)) location.reload();
};

$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $("status").textContent = t.copied + (isEmpty(view.tiers) ? "" : " " + t.notInLink);
  } catch {
    $("status").textContent = t.blocked;
  }
};

function downloadImage(draw, name) {
  const { matches: dark } = matchMedia("(prefers-color-scheme: dark)");
  draw(view, { dark }).toBlob((blob) => {
    if (blob) download(blob, name);
  });
}

$("image").onclick = () => downloadImage(drawCard, `badgebar-${view.login}.png`);
$("readme-image").onclick = () => downloadImage(drawReadmeCard, readmeFile(view.login));

$("readme-copy").onclick = async () => {
  const line = $("readme-line");
  try {
    await navigator.clipboard.writeText(line.value);
    $("readme-status").textContent = t.readmeCopied;
  } catch {
    line.select();
    $("readme-status").textContent = t.readmeBlocked;
  }
};

$("clear").onclick = () => {
  if (!confirm(t.clearAsk)) return;
  forget(view.user);
  Object.assign(view, { own: {}, history: [], goals: {}, tiers: {}, isKept: false });
  render();
  $("user").focus();
};

$("save").onclick = () => {
  const file = writeFile(view);
  $("move-status").textContent = file ? "" : t.none;
  if (file) download(file, "badgebar-counts.json");
};

$("load").onclick = () => $("file").click();

$("file").onchange = async () => {
  const file = $("file").files[0];
  if (!file) return;
  const found = await readFile(file, view);
  $("file").value = "";
  $("move-status").textContent = found ? "" : t.badFile;
  if (!found) return;
  if (found.replaced.length && !confirm(t.loadAsk(found.replaced.join(", ")))) return;

  const isSaved = saveFound(found, view);
  if (view) {
    addToView(found, view);
    record();
    if (isShown()) render();
  }
  const loaded = t.loaded(found.names.join(", ")) + (found.skipped ? " " + t.skipped : "");
  $("move-status").textContent = isSaved ? loaded : t.notSaved;
};

// Another tab changed the counts of this user: show them, so the next edit here does not undo them.
addEventListener("storage", (event) => {
  if (!view || !isAbout(event.key, view.user)) return;
  Object.assign(view, readSaved(view.user));
  if (isShown()) render();
});

addEventListener("popstate", open);

writeTexts();
listLanguages();
open();
