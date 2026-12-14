// DM Screen inventory: items the DM manages live in the hidden `_inventory`
// field; the player's `equipment` text is shown read-only and never written.

const QTY = /^(.*?)\s*(?:[x×]\s*(\d+)|\((\d+)\))\s*$/i;

function parseEquipment(text) {
  if (text == null) return [];
  return String(text)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(QTY);
      if (m && m[1]) return { n: m[1].trim(), q: parseInt(m[2] || m[3], 10) };
      return { n: line, q: 1 };
    });
}

function buildInv(hidden, equipmentText) {
  return [
    ...(hidden || []).map((item) => ({ ...item })),
    ...parseEquipment(equipmentText).map((item, i) => ({
      ...item,
      iid: "eq" + i,
      ro: true,
    })),
  ];
}

function isEquipmentLine(item) {
  return item.ro === true || String(item.iid || "").startsWith("eq");
}

function diffInventory(hidden, snapInv, newInv, newIid) {
  const snapById = new Map(
    (snapInv || []).filter((i) => i.iid && !isEquipmentLine(i)).map((i) => [i.iid, i]),
  );
  const newById = new Map(
    (newInv || []).filter((i) => i.iid && !isEquipmentLine(i)).map((i) => [i.iid, i]),
  );
  const events = [];
  const next = [];

  for (const item of hidden || []) {
    const before = snapById.get(item.iid);
    const after = newById.get(item.iid);
    if (before && !after) {
      events.push({ type: "remove", n: item.n });
      continue;
    }
    if (before && after && after.q !== before.q) {
      const q = parseInt(after.q, 10) || 0;
      if (q <= 0) {
        events.push({ type: "remove", n: item.n });
        continue;
      }
      events.push({ type: "qty", n: item.n, from: item.q, to: q });
      next.push({ ...item, q });
      continue;
    }
    next.push(item);
  }

  for (const item of newInv || []) {
    if (item.iid) continue;
    const added = { iid: newIid(), n: item.n, q: parseInt(item.q, 10) || 1 };
    for (const key of ["k", "kd", "t"]) if (item[key] !== undefined) added[key] = item[key];
    next.push(added);
    events.push({ type: "add", n: added.n, q: added.q });
  }

  return { hidden: events.length ? next : hidden, events };
}

module.exports = { parseEquipment, buildInv, diffInventory };
