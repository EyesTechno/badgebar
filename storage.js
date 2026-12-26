import { cleanCounts, cleanTiers } from "./counts.js";
import { cleanHistory, today } from "./history.js";

// What the browser keeps. It can be blocked or full, so nothing here throws.
const LAST_USER = "badgebar-last";
const LANGUAGE = "badgebar-lang";

const attempt = (action, fallback) => {
  try {
    return action();
  } catch {
    return fallback;
  }
};

const getText = (key) => attempt(() => localStorage.getItem(key), null);
const setText = (key, text) =>
  attempt(() => {
    localStorage.setItem(key, text);
    return true;
  }, false);

// One entry per username. What is read goes through "clean", because anything can be there.
function entries(prefix, clean) {
  const keyOf = (user) => prefix + user.toLowerCase();
  const read = (user) => clean(attempt(() => JSON.parse(localStorage.getItem(keyOf(user))), null));
  return {
    keyOf,
    read,
    save: (user, data) => setText(keyOf(user), JSON.stringify(data)),
    readAll() {
      const keys = attempt(() => Object.keys(localStorage), []).filter((key) => key.startsWith(prefix));
      const users = keys.map((key) => key.slice(prefix.length));
      return Object.fromEntries(users.map((user) => [user, read(user)]));
    },
  };
}

export const savedCounts = entries("badgebar:", cleanCounts);
export const savedHistory = entries("badgebar-history:", (data) => cleanHistory(data, today()));
export const savedGoals = entries("badgebar-goals:", cleanTiers);
export const savedTiers = entries("badgebar-tiers:", cleanTiers);

const keysOf = (user) => [savedCounts, savedHistory, savedGoals, savedTiers].map(({ keyOf }) => keyOf(user));

export const forget = (user) =>
  attempt(() => {
    for (const key of keysOf(user)) localStorage.removeItem(key);
  });

// Whether a "storage" event is about this user. Without a key, everything was cleared.
export const isAbout = (key, user) => key === null || keysOf(user).includes(key);

export const readLastUser = () => getText(LAST_USER) || "";
export const saveLastUser = (login) => setText(LAST_USER, login);
export const saveLanguage = (code) => setText(LANGUAGE, code);
