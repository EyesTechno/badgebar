import { cleanCounts } from "./counts.js";

// The typed counts, one entry per username in localStorage.
export const read = (user) => { try { return cleanCounts(JSON.parse(localStorage.getItem("badgebar:" + user.toLowerCase()))); } catch { return {}; } };
export const save = (user, data) => { try { localStorage.setItem("badgebar:" + user.toLowerCase(), JSON.stringify(data)); return true; } catch { return false; /* private mode */ } };
export function readAll() {
  const users = {};
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith("badgebar:")) users[key.slice(9)] = read(key.slice(9));
  } catch { /* blocked storage */ }
  return users;
}
