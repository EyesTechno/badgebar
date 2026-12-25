import { cleanCounts } from "./counts.js";
import { cleanHistory, dayOf } from "./history.js";

// What the browser keeps: the typed counts and the history, one entry of each per username.
const COUNTS = "badgebar:", HISTORY = "badgebar-history:";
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

export const forget = (user) => { try { for (const prefix of [COUNTS, HISTORY]) localStorage.removeItem(prefix + user.toLowerCase()); } catch { /* blocked storage */ } };
export const isAbout = (key, user) => key === null || key === COUNTS + user.toLowerCase() || key === HISTORY + user.toLowerCase();
