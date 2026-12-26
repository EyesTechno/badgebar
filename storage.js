import { cleanCounts, cleanGoals } from "./counts.js";
import { cleanHistory, dayOf } from "./history.js";

// What the browser keeps: the typed counts, the history, the goals and the tiers seen on the profile, one entry of each per username.
const COUNTS = "badgebar:", HISTORY = "badgebar-history:", GOALS = "badgebar-goals:", SEEN = "badgebar-tiers:";
const get = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const set = (key, data) => { try { localStorage.setItem(key, JSON.stringify(data)); return true; } catch { return false; /* private mode or full */ } };
const all = (prefix, read) => {
  try { return Object.fromEntries(Object.keys(localStorage).filter((key) => key.startsWith(prefix)).map((key) => [key.slice(prefix.length), read(key.slice(prefix.length))])); } catch { return {}; }
};

export const read = (user) => cleanCounts(get(COUNTS + user.toLowerCase()));
export const save = (user, data) => set(COUNTS + user.toLowerCase(), data);
export const readAll = () => all(COUNTS, read);

export const readHistory = (user) => cleanHistory(get(HISTORY + user.toLowerCase()), dayOf(new Date()));
export const saveHistory = (user, data) => set(HISTORY + user.toLowerCase(), data);
export const readAllHistory = () => all(HISTORY, readHistory);

export const readGoals = (user) => cleanGoals(get(GOALS + user.toLowerCase()));
export const saveGoals = (user, data) => set(GOALS + user.toLowerCase(), data);
export const readAllGoals = () => all(GOALS, readGoals);

export const readTiers = (user) => cleanGoals(get(SEEN + user.toLowerCase()));
export const saveTiers = (user, data) => set(SEEN + user.toLowerCase(), data);
export const readAllTiers = () => all(SEEN, readTiers);

const keys = (user) => [COUNTS, HISTORY, GOALS, SEEN].map((prefix) => prefix + user.toLowerCase());
export const forget = (user) => { try { for (const key of keys(user)) localStorage.removeItem(key); } catch { /* blocked storage */ } };
export const isAbout = (key, user) => key === null || keys(user).includes(key);
