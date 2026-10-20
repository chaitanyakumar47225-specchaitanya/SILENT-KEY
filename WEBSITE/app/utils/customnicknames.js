/**
 * Silent Key — Private Client-Side Contact Nickname / Alias Manager
 * Allows users to assign custom nicknames to other users.
 * 100% PRIVATE: Stored locally on this device/browser only.
 * Never transmitted to servers or visible to the other user.
 */

const STORAGE_KEY = "silentKeyPrivateAliases";

export function getAllCustomNicknames() {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function getCustomNickname(identifier) {
  if (!identifier) return "";
  const all = getAllCustomNicknames();
  return all[identifier] || "";
}

export function setCustomNickname(identifier, alias) {
  if (!identifier) return;
  const all = getAllCustomNicknames();
  const clean = (alias || "").trim();
  if (clean) {
    all[identifier] = clean;
  } else {
    delete all[identifier];
  }
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("silentkey:aliases-updated", { detail: { identifier, alias: clean } }));
  }
  return clean;
}

export function removeCustomNickname(identifier) {
  if (!identifier) return;
  const all = getAllCustomNicknames();
  delete all[identifier];
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("silentkey:aliases-updated", { detail: { identifier, alias: "" } }));
  }
}

export function getEffectiveNickname(userProfile, fallback = "Anonymous") {
  if (!userProfile) return fallback;
  const alias = getCustomNickname(userProfile.skid) || getCustomNickname(userProfile.uid);
  if (alias) return alias;
  return userProfile.nickname || fallback;
}

export default {
  getAllCustomNicknames,
  getCustomNickname,
  setCustomNickname,
  removeCustomNickname,
  getEffectiveNickname
};
