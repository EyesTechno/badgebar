// Numbers, days and tiers as the page writes them, in its language.
import { toDate } from "./history.js";
import { lang, t } from "./i18n.js";
import { TIERS } from "./progress.js";

export const showNumber = (number) => number.toLocaleString(lang);

export const showDate = (date, parts = { day: "numeric", month: "short", year: "numeric" }) =>
  date.toLocaleDateString(lang, { ...parts, timeZone: "UTC" });
export const showDay = (day) => showDate(toDate(day));

// A tier by its index, on its own and in the middle of a sentence.
export const tierName = (index) => t.tiers[TIERS[index]];
export const tierInText = (index) => tierName(index).toLowerCase();
