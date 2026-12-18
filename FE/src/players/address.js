// Addresses of characters and players, and the player of this browser.

const KEY = "player";
const PLAIN = { ß: "ss", ł: "l", Ł: "L", ø: "o", Ø: "O", đ: "d", Đ: "D", æ: "ae", Æ: "AE" };

export const suggestAddress = (name) =>
  name
    .normalize("NFD")
    .replace(/[ßłŁøØđĐæÆ]/g, (c) => PLAIN[c])
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, 40);

export const isAddress = (id) => /^[A-Za-z0-9_-]{1,120}$/.test(id);

// "https://…/Obr?sheet=new" or just "Obr"
export function addressFrom(text) {
  const last = text.trim().replace(/[?#].*$/, "").split("/").filter(Boolean).at(-1) ?? "";
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

export const openLink = (id, newSheet) => `/${encodeURIComponent(id)}${newSheet ? "?sheet=new" : ""}`;
export const playerLink = (name) => `/player/${encodeURIComponent(name)}`;

export function rememberedPlayer() {
  try {
    return localStorage.getItem(KEY) || null;
  } catch {
    return null;
  }
}

export function rememberPlayer(name) {
  try {
    localStorage.setItem(KEY, name);
  } catch {
    /* private mode: the name is asked again */
  }
}

export const homeLink = () => (rememberedPlayer() ? playerLink(rememberedPlayer()) : "/");
