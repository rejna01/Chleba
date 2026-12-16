import { useEffect, useRef, useState } from "react";
import Frame from "../ui/Frame.jsx";
import Entries from "../rules/Entries.jsx";
import RulesState from "../rules/RulesState.jsx";
import { useRules } from "../rules/useRules.js";
import { useClassDetails } from "../rules/useClassDetails.js";
import { tickedBooks } from "../rules/books.js";
import { currentClasses } from "../rules/classes.js";
import { featureLevels, needsSubclass } from "../rules/features.js";

// What the player picked or wants to remember; saved when they leave the field or it goes away.
function Note({ label, value, editable, onSave }) {
  const [draft, setDraft] = useState(null);
  const unsaved = useRef(null);
  const change = (text) => {
    setDraft(text);
    unsaved.current = text === null || text === value ? null : () => onSave(text);
  };
  useEffect(
    () => () => {
      const save = unsaved.current;
      save?.();
    },
    [],
  );
  if (!editable) return value ? <p className="sheet-feature-note">{value}</p> : null;
  const text = draft ?? value;
  return (
    <label className="sheet-feature-note">
      <span className="sheet-label">Co sis vybral / poznámka</span>
      <textarea
        rows={text.split("\n").length}
        aria-label={`Poznámka: ${label}`}
        value={text}
        onChange={(e) => change(e.target.value)}
        onBlur={() => {
          unsaved.current?.();
          change(null);
        }}
      />
    </label>
  );
}

function Feature({ item, note, bookName, editable, onNote }) {
  const [open, setOpen] = useState(false);
  const marks = [item.optional && "volitelné", item.book && bookName(item.book)].filter(Boolean).join(" · ");
  return (
    <details className="sheet-feature" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span>{item.name}</span>
        {marks && <small>{marks}</small>}
        {note ? !open && <em>{note}</em> : item.choose && editable && <small className="sheet-feature-pick">vyber</small>}
      </summary>
      {open && (
        <>
          <Entries entries={item.entries} />
          <Note label={item.name} value={note} editable={editable} onSave={onNote} />
        </>
      )}
    </details>
  );
}

function ClassFeatures({ p, pick, detail, heading, ahead, index }) {
  const title = heading && (
    <h4 className="sheet-feature-class">
      {pick.name} {pick.level}
      {pick.sub && ` · ${pick.sub}`}
    </h4>
  );
  if (detail === "unknown")
    return (
      <>
        {title}
        <p className="sheet-feature-info">{pick.name} není v datech pravidel.</p>
      </>
    );
  const levels = featureLevels(detail, pick, index && tickedBooks(p.values, index));
  const bookName = (code) => index?.books.find((b) => b.code === code)?.name || code;
  return (
    <>
      {title}
      {needsSubclass(detail, pick) && (
        <p className="sheet-feature-info">
          {pick.sub ? `${pick.sub} není v datech pravidel.` : "Vyber podtřídu, ať se tu ukážou i její schopnosti."}
        </p>
      )}
      {levels
        .filter((l) => ahead || !l.ahead)
        .map((l) => (
          <div key={l.level} className="sheet-feature-level" data-ahead={l.ahead || undefined}>
            <span className="sheet-label">Level {l.level}</span>
            <div>
              {l.items.map((item) => (
                <Feature
                  key={item.id}
                  item={item}
                  note={p.notes[item.id] || ""}
                  bookName={bookName}
                  editable={p.editable}
                  onNote={(text) => p.onNote(item.id, text)}
                />
              ))}
            </div>
          </div>
        ))}
    </>
  );
}

// Class and subclass features up to the character's level, from the rules data.
export function FeaturesSection(p) {
  const [ahead, setAhead] = useState(false);
  const picks = currentClasses(p.values);
  const { details, state, retry } = useClassDetails(picks || []);
  const { index } = useRules(Boolean(picks));
  const box = useRef(null);
  // layout mode measures boxes again after a "load" inside them
  useEffect(() => {
    box.current?.dispatchEvent(new Event("load"));
  }, [state, index, ahead]);

  let content;
  if (!picks)
    content = (
      <>
        <p className="sheet-feature-info">Vyber povolání, ať se tu ukážou schopnosti.</p>
        {p.editable && p.onPickClass && (
          <button type="button" className="sheet-add" onClick={p.onPickClass}>
            Vybrat povolání
          </button>
        )}
      </>
    );
  else if (state !== "ready") content = <RulesState rules={{ state, retry }} />;
  else
    content = (
      <>
        {picks.map((pick, i) => (
          <ClassFeatures
            key={`${i}|${pick.name}|${pick.source}`}
            p={p}
            pick={pick}
            detail={details[i]}
            heading={picks.length > 1}
            ahead={ahead}
            index={index}
          />
        ))}
        {picks.some((pick, i) => details[i] !== "unknown" && pick.level < 20) && (
          <button type="button" className="sheet-add" onClick={() => setAhead(!ahead)}>
            {ahead ? "Skrýt další levely" : "Ukázat další levely"}
          </button>
        )}
      </>
    );
  return (
    <Frame title={p.section.title}>
      <div ref={box} className="sheet-features">
        {content}
      </div>
    </Frame>
  );
}
