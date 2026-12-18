import { useMemo } from "react";
import { clearRow, cellId, forgetsWeapon, weaponRow } from "../weapons/rows.js";
import { useWeapons } from "../weapons/useWeapons.js";
import Frame from "../ui/Frame.jsx";
import { useRows } from "./useRows.js";
import { RowButtons, Text } from "./parts.jsx";

const WEAPON_COLUMNS = {
  name: { prefix: "weaponName", head: "Name", width: "32%", tooltips: true },
  atk: { prefix: "weaponAttackBonus", head: "Atk Bonus / DC", width: "16%", cell: "hit" },
  damage: { prefix: "weaponDamage", head: "Damage & Type", width: "24%", cell: "damage" },
  notes: { prefix: "weaponNotes", head: "Notes" },
};

// A calculated value the player can take with one click, beside the old one in the cell.
function Offer({ id, text, before, onState }) {
  return (
    <button
      type="button"
      className="sheet-mini sheet-offer"
      aria-label={`Použít vypočítané: ${text}`}
      title={`Použít vypočítané: ${text}`}
      onClick={() => onState((values) => (values[id] === before ? { [id]: text } : {}))}
    >
      ↻ {text}
    </button>
  );
}

export function WeaponsSection(p) {
  const { rawValues: values, turn, state, feats, offers, onWeapon } = p;
  const { old2014, onState } = state;
  const names = p.section.props?.columns ?? ["name", "atk", "damage", "notes"];
  const columns = names.map((c) => WEAPON_COLUMNS[c]);
  const after = p.section.props?.after;
  const list = useRows(p.values, columns.map((c) => c.prefix), p.section.props?.minRows ?? 3);
  const nameOf = (i) => (values[cellId("name", i)] ?? "").toString().trim();
  const { data } = useWeapons({ needed: list.rows.some(nameOf), values, old2014, feats, turn, spells: p.spells });
  const last = list.rows.length;
  const rows = useMemo(() => (data ? Array.from({ length: last }, (_, at) => weaponRow(at + 1, data)) : []), [data, last]);
  const notes = names.includes("notes");

  // a row emptied of its name or given another weapon starts anew
  const saveName = (i) => (id, text) => {
    p.onSave(id, text);
    if (onState && forgetsWeapon(i, text, data ?? { values, weapons: [], items: [] })) onState(clearRow(i));
  };

  const cell = (c, i) => {
    const id = `${c.prefix}${i}`;
    const row = rows[i - 1];
    const tooltips = !!c.tooltips;
    if (c.prefix === "weaponName")
      return (
        <div className="sheet-weapon-name">
          <Text p={p} id={id} tooltips={tooltips} onSave={saveName(i)} />
          {offers && onWeapon && nameOf(i) && (onState || row?.found) && (
            <button type="button" className="sheet-mini" aria-label={`Zbraň: ${nameOf(i)}`} title="Zbraň: z čeho se počítá" onClick={() => onWeapon({ row: i, notes })}>
              ⚔
            </button>
          )}
        </div>
      );
    const offered = c.cell && offers && onState && row?.offers[c.cell];
    return (
      <>
        <Text p={p} id={id} tooltips={tooltips} placeholder={(c.cell && row?.[c.cell]) || undefined} />
        {offered && <Offer id={id} text={offered} before={values[id]} onState={onState} />}
      </>
    );
  };

  return (
    <Frame title={p.section.title}>
      <table className="sheet-table sheet-weapons">
        <colgroup>
          {columns.map((c) => (
            <col key={c.prefix} style={c.width ? { width: c.width } : undefined} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.prefix}>{c.head}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {list.rows.map((i) => (
            <tr key={i}>
              {columns.map((c) => (
                <td key={c.prefix}>{cell(c, i)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <span className="sheet-row-buttons">
        <RowButtons p={p} list={list} />
        {onState && onWeapon && (
          <button type="button" className="sheet-add" onClick={() => onWeapon({ row: null, notes })}>
            + Zbraň
          </button>
        )}
      </span>
      {after && <Text p={p} id={after} tooltips />}
    </Frame>
  );
}
