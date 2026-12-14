import { useState } from "react";
import Frame from "../ui/Frame.jsx";
import DiamondCount from "../fields/DiamondCount.jsx";
import { listSlots } from "../values.js";
import { Text, Tick } from "./parts.jsx";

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

function SpellGroup({ p, title, prefix, minRows, prepared }) {
  const [extra, setExtra] = useState(0);
  const rows = listSlots(p.values, prefix, minRows);
  const all = [...rows, ...Array.from({ length: extra }, (_, i) => rows.length + i + 1)];
  return (
    <>
      <tr className="sheet-group">
        <th colSpan={6}>
          {title}
          {p.editable && (
            <button type="button" className="sheet-add" onClick={() => setExtra((n) => n + 1)}>
              + row
            </button>
          )}
        </th>
      </tr>
      {all.map((i) => {
        const id = `${prefix}${i}`;
        return (
          <tr key={id}>
            <td>{prepared ? <Tick p={p} id={`${id}Prepared`} label="Prepared" /> : null}</td>
            <td><Text p={p} id={id} tooltips /></td>
            <td><Text p={p} id={`${id}CastingTime`} /></td>
            <td><Text p={p} id={`${id}Range`} /></td>
            <td className="sheet-crm">
              <Tick p={p} id={`${id}Concentration`} label="Concentration" />
              <Tick p={p} id={`${id}Ritual`} label="Ritual" />
              <Tick p={p} id={`${id}Material`} label="Material" />
            </td>
            <td><Text p={p} id={`${id}Notes`} /></td>
          </tr>
        );
      })}
    </>
  );
}

export function SpellsSection(p) {
  return (
    <Frame title={p.section.title}>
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
          <SpellGroup p={p} title="Cantrips" prefix="cantrips" minRows={3} prepared={false} />
          {LEVELS.map((l) => (
            <SpellGroup key={l} p={p} title={`Level ${l}`} prefix={`spellLevel${l}Spells`} minRows={1} prepared />
          ))}
        </tbody>
      </table>
    </Frame>
  );
}
