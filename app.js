import { ACHIEVEMENTS, TIERS, parseUser, progress } from "./progress.js";
import { conflicts, fromFile, hasCounts, toFile } from "./counts.js";
import { $, confetti, el } from "./dom.js";
import { load } from "./github.js";
import { lang, t, TEXTS } from "./i18n.js";
import { read, readAll, save } from "./storage.js";

document.documentElement.lang = lang;
$("lead").textContent = t.lead; $("go").textContent = t.check; $("copy").textContent = t.copy; $("foot").textContent = t.foot;
$("near-text").textContent = t.near; $("hide-text").textContent = t.hide; $("intro").textContent = t.intro; $("demo").textContent = t.demo; $("user").placeholder = t.user; $("rival").placeholder = t.rival; $("rival").setAttribute("aria-label", t.rival); $("user").setAttribute("aria-label", t.user);

function total(counts, own) {
  const done = ACHIEVEMENTS.filter((a) => (a.auto ? counts[a.id] : own[a.id] || 0) >= a.tiers[0]).length;
  $("total").textContent = t.total(done, ACHIEVEMENTS.length);
}

const isGold = (a, n) => a.tiers.length > 1 && n >= a.tiers.at(-1);

function row(user, a, counts, own, rival) {
  const medal = el("span", { className: "medal", hidden: true, role: "img", ariaLabel: t.tiers.Gold });
  const fill = el("i"), text = el("p"), bar = el("div", { className: "bar" }, fill);
  bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-label", a.name);
  const draw = (n) => {
    const p = progress(a.tiers, n), tier = a.tiers.length > 1;
    bar.classList.toggle("gold", isGold(a, n)); medal.hidden = !isGold(a, n);
    fill.style.width = p.percent + "%"; bar.setAttribute("aria-valuenow", p.percent);
    const has = p.level ? (tier ? t.has(t.tiers[TIERS[p.level - 1]]) : t.unlocked) : "";
    text.textContent = p.next === null ? (tier ? t.all : has) : has + t.left(p.percent, p.left, tier ? t.tiers[TIERS[p.level]].toLowerCase() : "");
  };
  let value;
  if (a.auto) value = el("a", { className: "count", href: a.id === "pull-shark" ? `https://github.com/search?type=pullrequests&q=${encodeURIComponent(`author:${user} is:pr is:merged`)}` : `https://github.com/${user}?tab=repositories&sort=stargazers`, ariaLabel: `${a.name}: ${counts[a.id].toLocaleString(lang)}, GitHub`, textContent: counts[a.id].toLocaleString(lang) });
  else {
    const once = a.tiers.length === 1;
    value = el("input", once ? { type: "checkbox", checked: own[a.id] > 0 } : { type: "number", min: 0, step: 1, inputMode: "numeric", placeholder: "0", value: own[a.id] || "" });
    value.setAttribute("aria-label", once ? a.name : t.count(a.name));
    if (!once) value.onchange = () => { value.value = own[a.id] || ""; };
    value.oninput = () => { const before = isGold(a, own[a.id] || 0); own[a.id] = once ? +value.checked : Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(+value.value || 0))); save(user, own); draw(own[a.id]); total(counts, own); showClear(own); if (!before && isGold(a, own[a.id])) confetti(); };
  }
  draw(a.auto ? counts[a.id] : own[a.id] || 0);
  const versus = el("p", { className: "versus" });
  if (rival && a.auto) {
    const other = rival.counts[a.id], gap = counts[a.id] - other;
    versus.textContent = `vs ${rival.login}: ${other.toLocaleString(lang)} (${gap > 0 ? "+" : ""}${gap.toLocaleString(lang)})`;
  }
  return el("li", {}, el("header", {}, el("div", {}, el("h2", {}, a.name + " ", medal), el("p", { textContent: t.how[a.id] || a.how })), value), bar, text, versus, el("details", {}, el("summary", { textContent: t.tip }), el("p", { textContent: t.tips[a.id] })));
}

for (const code of Object.keys(TEXTS)) $("lang").append(el("option", { value: code, lang: code, selected: code === lang, textContent: new Intl.DisplayNames(code, { type: "language" }).of(code) }));
$("lang").setAttribute("aria-label", t.language);
$("lang").onchange = () => { try { localStorage.setItem("badgebar-lang", $("lang").value); location.reload(); } catch { /* blocked storage */ } };

const showClear = (own) => { $("clear").hidden = !hasCounts(own); };
$("clear").textContent = t.clear;
$("clear").onclick = () => {
  if (!confirm(t.clearAsk)) return;
  save(view.user, view.own = {});
  render();
  $("user").focus();
};

let view = null;
function render() {
  const { user, counts, own, rival } = view, amount = (a) => (a.auto ? counts[a.id] : own[a.id] || 0);
  const list = ACHIEVEMENTS.filter((a) => !$("hide").checked || amount(a) < a.tiers[0]);
  const rank = (a) => { const p = progress(a.tiers, amount(a)); return p.next === null ? -1 : p.percent; };
  if ($("near").checked) list.sort((a, b) => rank(b) - rank(a));
  $("list").replaceChildren(...list.map((a) => row(user, a, counts, own, rival)));
  total(counts, own);
  showClear(own);
}
$("near").onchange = $("hide").onchange = render;

function reset() {
  $("list").replaceChildren(); $("start").hidden = $("clear").hidden = $("copy").hidden = $("options").hidden = true;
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
async function check(input, other = "", add = true) {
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
    const own = read(user);
    view = { user, counts, own, rival };
    render();
    if (ACHIEVEMENTS.some((a) => isGold(a, a.auto ? counts[a.id] : own[a.id] || 0))) confetti();
    const link = "?user=" + user + (rival ? "&vs=" + rival.login : "");
    if (link !== location.search) history[add ? "pushState" : "replaceState"](null, "", link);
    $("copy").hidden = $("options").hidden = false;
    return login;
  } catch (e) { if (id === run) $("status").textContent = e.message; }
}
// Only a typed username is remembered, not the demo or a shared link.
$("form").onsubmit = async (e) => {
  e.preventDefault();
  const login = await check($("user").value, $("rival").value);
  if (login) try { localStorage.setItem("badgebar-last", login); } catch { /* blocked storage */ }
};
$("copy").onclick = async () => {
  try { await navigator.clipboard.writeText(location.href); $("status").textContent = t.copied; }
  catch { $("status").textContent = t.blocked; }
};

$("move-title").textContent = t.move; $("move-how").textContent = t.moveHow; $("save").textContent = t.save; $("load").textContent = t.load;
function savedUsers() {
  const users = readAll();
  if (view) users[view.user.toLowerCase()] = view.own;
  return Object.fromEntries(Object.entries(users).filter(([, own]) => hasCounts(own)));
}
$("save").onclick = () => {
  const users = savedUsers();
  $("move-status").textContent = Object.keys(users).length ? "" : t.none;
  if (!Object.keys(users).length) return;
  const url = URL.createObjectURL(new Blob([toFile(users)], { type: "application/json" }));
  el("a", { href: url, download: "badgebar-counts.json" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};
$("load").onclick = () => $("file").click();
$("file").onchange = async () => {
  const file = $("file").files[0];
  if (!file) return;
  const found = file.size < 1e6 ? fromFile(await file.text().catch(() => "")) : null;
  $("file").value = "";
  if (!found) { $("move-status").textContent = t.badFile; return; }
  const saved = savedUsers(), changed = conflicts(saved, found.users), names = Object.keys(found.users);
  $("move-status").textContent = "";
  if (changed.length && !confirm(t.loadAsk(changed.join(", ")))) return;
  const kept = names.map((user) => save(user, { ...saved[user], ...found.users[user] })).every(Boolean);
  if (view) { view.own = { ...view.own, ...found.users[view.user.toLowerCase()] }; if (!$("options").hidden) render(); }
  $("move-status").textContent = kept ? t.loaded(names.join(", ")) + (found.skipped ? " " + t.skipped : "") : t.notSaved;
};

// Another tab changed the counts of this user: show them, so the next edit here does not undo them.
addEventListener("storage", (e) => {
  if (!view || (e.key !== null && e.key !== "badgebar:" + view.user.toLowerCase())) return;
  view.own = read(view.user);
  if (!$("options").hidden) render();
});

// Shows what the address says, when the page opens and with the browser's back and forward buttons.
function open() {
  const query = new URLSearchParams(location.search), user = query.get("user") || "", rival = query.get("vs") || "";
  $("user").value = user; $("rival").value = rival;
  if (user) check(user, rival, false);
  else start();
}
addEventListener("popstate", open);
open();
