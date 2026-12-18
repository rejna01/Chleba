import Frame from "../ui/Frame.jsx";
import DiamondCount from "../fields/DiamondCount.jsx";
import { useRows } from "./useRows.js";
import { RowButtons, Text, Tick } from "./parts.jsx";
import { AddSpell, PreparedCount, SpellName } from "./SpellName.jsx";

// 2014 saving throws and skills: one line each, proficiency mark, value, name.
export function CheckListSection(p) {
  return (
    <Frame title={p.section.title}>
      {p.section.props.rows.map((r) => (
        <div key={r.value} className="sheet-row sheet-skill">
          <Tick p={p} id={r.mark} label={r.label} />
          <Text p={p} id={r.value} className="sheet-number sheet-skill-value" />
          <span className="sheet-grow">{r.label}</span>
        </div>
      ))}
    </Frame>
  );
}

// One spell level of the 2014 page: number badge, slots (levels 1-9), then the spell rows
// (the old sheet's fixed count, plus any filled ones beyond it, plus "+ row").
export function SpellLevelSection(p) {
  const { level, rows, prefix, total } = p.section.props;
  const list = useRows(p.values, prefix, rows);
  return (
    <Frame title={p.section.title}>
      <div className="sheet-row sheet-level-head">
        <span className="sheet-level-badge">{level}</span>
        {total && (
          <span className="sheet-row sheet-grow">
            <span className="sheet-label">Slots Total / Expended</span>
            <DiamondCount
              totalId={total}
              expendedId={`spellLevel${level}Expended`}
              values={p.values}
              calculated={p.slots[level]}
              offers={p.offers}
              onFill={p.onFill}
              editable={p.editable}
              onSave={p.onSave}
              flash={p.flash}
            />
          </span>
        )}
        {level === 1 && <PreparedCount p={p} />}
      </div>
      {list.rows.map((i) => {
        const id = `${prefix}${i}`;
        return (
          <div key={id} className="sheet-row sheet-spell-row">
            {level > 0 && <Tick p={p} id={`${id}Prepared`} label="Prepared" />}
            <span className="sheet-grow">
              <SpellName p={p} id={id} />
            </span>
          </div>
        );
      })}
      <span className="sheet-row-buttons">
        <RowButtons p={p} list={list} />
        <AddSpell p={p} level={level} />
      </span>
    </Frame>
  );
}
