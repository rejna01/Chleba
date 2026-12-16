import { useEffect, useRef, useState } from "react";
import Frame from "../ui/Frame.jsx";
import Note from "../ui/Note.jsx";
import { useDraft } from "../ui/useDraft.js";
import FeatText from "../rules/FeatText.jsx";
import { foundFeats, foundInNotes, needsText } from "../rules/feats.js";
import { MAX_LEVEL } from "../rules/classes.js";
import { useRules } from "../rules/useRules.js";

function Level({ feat, onSave }) {
  const field = useDraft(String(feat.level ?? ""), (text) => {
    const level = text.trim() === "" ? null : Number(text);
    if (level === null || (Number.isInteger(level) && level >= 1 && level <= MAX_LEVEL)) onSave({ level });
  });
  return (
    <label className="sheet-feat-level">
      <span className="sheet-label">Level</span>
      <input inputMode="numeric" aria-label={`Level: ${feat.name}`} {...field} />
    </label>
  );
}

function Remove({ name, onRemove }) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button type="button" className="sheet-add" onClick={() => setAsking(true)}>
        Odebrat
      </button>
    );
  return (
    <div role="alert">
      Opravdu odebrat {name}?{" "}
      <button type="button" className="sheet-add" onClick={onRemove}>
        Ano
      </button>{" "}
      <button type="button" className="sheet-add" onClick={() => setAsking(false)}>
        Ne
      </button>
    </div>
  );
}

function Feat({ feat, index, editable, onFeat }) {
  const [open, setOpen] = useState(false);
  const line = index?.feats?.find((f) => f.name === feat.name && f.source === feat.source);
  const book = index?.books.find((b) => b.code === feat.source)?.name || feat.source;
  const needs = line ? needsText(line) : "";
  return (
    <details className="sheet-feature" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span>{feat.name}</span>
        {feat.level && <small>lvl {feat.level}</small>}
        {feat.note && !open && <em>{feat.note}</em>}
      </summary>
      {open && (
        <>
          <p className="sheet-feature-info">
            {feat.source ? [book, line?.category].filter(Boolean).join(" · ") : "Vlastní"}
            {needs && <span className="sheet-feat-needs">Prerequisite: {needs}</span>}
          </p>
          {feat.source && <FeatText feat={feat} />}
          <Note
            title={feat.source ? "Poznámka" : "Text"}
            label={feat.name}
            value={feat.note || ""}
            editable={editable}
            onSave={(note) => onFeat.edit(feat.id, { note: note.trim() ? note : "" })}
          />
          {editable && (
            <div className="sheet-feat-actions">
              <Level feat={feat} onSave={(part) => onFeat.edit(feat.id, part)} />
              <Remove name={feat.name} onRemove={() => onFeat.remove(feat.id)} />
            </div>
          )}
        </>
      )}
    </details>
  );
}

// The character's feats: the ones picked from the rules data and the player's own.
export function FeatsSection(p) {
  const { index } = useRules(true);
  // with feats in the list only clear choices are offered: a wrong name would stay here forever
  const search = p.feats.length ? foundInNotes : foundFeats;
  const found = index && p.editable ? search(index, p.values, p.feats) : [];
  const box = useRef(null);
  // layout mode measures boxes again after a "load" inside them
  useEffect(() => {
    box.current?.dispatchEvent(new Event("load"));
  }, [index, p.feats]);
  return (
    <Frame title={p.section.title}>
      <div ref={box} className="sheet-features">
        {p.feats.map((feat) => (
          <Feat key={feat.id} feat={feat} index={index} editable={p.editable} onFeat={p.onFeat} />
        ))}
        {!p.feats.length && <p className="sheet-feature-info">Zatím žádné featy.</p>}
        {found.length > 0 && (
          <p className="sheet-feature-info">
            Našel jsem v textu: {found.map((f) => f.name).join(", ")}{" "}
            {p.onAddFeat && (
              <button type="button" className="sheet-add" onClick={p.onAddFeat}>
                Vybrat
              </button>
            )}
          </p>
        )}
        {p.editable && p.onAddFeat && (
          <button type="button" className="sheet-add" onClick={p.onAddFeat}>
            + Feat
          </button>
        )}
      </div>
    </Frame>
  );
}
