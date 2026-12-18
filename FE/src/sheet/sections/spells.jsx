import Frame from "../ui/Frame.jsx";
import DiamondCount from "../fields/DiamondCount.jsx";
import { useRows } from "./useRows.js";
import { shown } from "../spells/details.js";
import { recogniseSpell } from "../spells/names.js";
import { RowButtons, Text, Tick } from "./parts.jsx";
import { AddSpell, PreparedCount, SpellName } from "./SpellName.jsx";

const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
// levels 7 and 9 were stored with a lowercase "total" by the old sheet
const totalId = (l) => (l === 7 || l === 9 ? `spellLevel${l}total` : `spellLevel${l}Total`);

export function SpellSlotsSection(p) {
  return (
    <Frame title={p.section.title}>
      <div className="sheet-slot-grid">
        {LEVELS.map((l) => (
          <div key={l} className="sheet-row">
            <span className="sheet-label">Level {l}</span>
            <DiamondCount
              totalId={totalId(l)}
              expendedId={`spellLevel${l}Expended`}
              values={p.values}
              calculated={p.slots[l]}
              offers={p.offers}
              onFill={p.onFill}
              editable={p.editable}
              onSave={p.onSave}
              flash={p.flash}
            />
          </div>
        ))}
      </div>
    </Frame>
  );
}

function SpellGroup({ p, title, level, prefix, minRows, prepared }) {
  const list = useRows(p.values, prefix, minRows);
  return (
    <>
      <tr className="sheet-group">
        <th colSpan={6}>
          {title}
          <RowButtons p={p} list={list} /> <AddSpell p={p} level={level} />
        </th>
      </tr>
      {list.rows.map((i) => {
        const id = `${prefix}${i}`;
        // what the spell's data says about the cells nothing is stored in
        const known = shown(p.rawValues, id, recogniseSpell(p.rawValues[id], p.spells.book));
        return (
          <tr key={id}>
            <td>{prepared ? <Tick p={p} id={`${id}Prepared`} label="Prepared" /> : null}</td>
            <td><SpellName p={p} id={id} /></td>
            <td><Text p={p} id={`${id}CastingTime`} placeholder={known[`${id}CastingTime`]} /></td>
            <td><Text p={p} id={`${id}Range`} placeholder={known[`${id}Range`]} /></td>
            <td className="sheet-crm">
              <Tick p={p} id={`${id}Concentration`} label="Concentration" calculated={known[`${id}Concentration`]} />
              <Tick p={p} id={`${id}Ritual`} label="Ritual" calculated={known[`${id}Ritual`]} />
              <Tick p={p} id={`${id}Material`} label="Material" calculated={known[`${id}Material`]} />
            </td>
            <td><Text p={p} id={`${id}Notes`} placeholder={known[`${id}Notes`]} /></td>
          </tr>
        );
      })}
    </>
  );
}

export function SpellsSection(p) {
  return (
    <Frame title={p.section.title} corner={<PreparedCount p={p} className="sheet-corner" />}>
      <table className="sheet-table sheet-spells">
        <colgroup>
          <col style={{ width: "6%" }} />
          <col style={{ width: "30%" }} />
          <col style={{ width: "13%" }} />
          <col style={{ width: "13%" }} />
          <col style={{ width: "13%" }} />
          <col />
        </colgroup>
        <thead>
          <tr>
            <th title="Prepared">P</th>
            <th>Name</th>
            <th>Casting Time</th>
            <th>Range</th>
            <th>C · R · M</th>
            <th>Notes</th>
          </tr>
        </thead>
        <tbody>
          <SpellGroup p={p} title="Cantrips" level={0} prefix="cantrips" minRows={3} prepared={false} />
          {LEVELS.map((l) => (
            <SpellGroup key={l} p={p} title={`Level ${l}`} level={l} prefix={`spellLevel${l}Spells`} minRows={1} prepared />
          ))}
        </tbody>
      </table>
    </Frame>
  );
}
