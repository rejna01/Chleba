// The conversation with the DM: what counts as unread, and how times are written.

export const REACTIONS = { u: "👍", d: "👎", q: "❓" };
export const REACTION_LABELS = { u: "Palec nahoru", d: "Palec dolů", q: "Nerozumím" };

const unreadOnes = (messages) => messages.filter((m) => m.f === "dm" && !m.sn);
export const unread = (messages) => unreadOnes(messages).length;
export const unreadIds = (messages) => unreadOnes(messages).map((m) => m.i);

const two = (n) => String(n).padStart(2, "0");

// "18:03" today, "17. 12. 18:03" earlier this year, with the year before that
export function timeText(at, now = Date.now()) {
  const d = new Date(at);
  const today = new Date(now);
  const time = `${two(d.getHours())}:${two(d.getMinutes())}`;
  if (d.toDateString() === today.toDateString()) return time;
  const year = d.getFullYear() === today.getFullYear() ? "" : ` ${d.getFullYear()}`;
  return `${d.getDate()}. ${d.getMonth() + 1}.${year} ${time}`;
}
