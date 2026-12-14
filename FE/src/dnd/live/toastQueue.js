// Pure list logic for the DM toasts (no React here, so it can be unit-tested).

export const MERGE_MS = 2000;
export const TTL_MS = 5000;

export function addNotice(list, notice) {
  if (list.some((n) => n.id === notice.id)) return list;

  if (!notice.sticky && notice.field) {
    for (let i = list.length - 1; i >= 0; i--) {
      const item = list[i];
      if (item.kind !== notice.kind || item.field !== notice.field) continue;
      if (item.sticky || notice.createdAt - item.createdAt > MERGE_MS) break;
      const text =
        notice.kind === "hp"
          ? `DM: ${notice.label} ${item.from} → ${notice.to}`
          : notice.text;
      const merged = { ...notice, id: item.id, from: item.from, text };
      return list.map((n, j) => (j === i ? merged : n));
    }
  }

  return [...list, notice];
}

export function removeNotice(list, id) {
  return list.filter((n) => n.id !== id);
}

export function expiredIds(list, now) {
  return list.filter((n) => !n.sticky && now - n.createdAt >= TTL_MS).map((n) => n.id);
}
