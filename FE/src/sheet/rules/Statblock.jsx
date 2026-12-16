import { useState } from "react";
import Entries from "./Entries.jsx";
import { parseText } from "./text.js";

const plain = (text) => parseText(text).map((p) => p.text).join("");

function Fold({ section }) {
  const [open, setOpen] = useState(section.title === "Actions" || section.title === "Text");
  return (
    <details className="sheet-feature" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{section.title}</summary>
      {open && <Entries entries={section.entries} />}
    </details>
  );
}

const hitPoints = ({ max, text }) => (max === null ? plain(text) : `${max}${text ? ` (${text})` : ""}`);

// One creature (from statblock.js). `ac`, `hp` and `choice` replace the plain values with fields.
export default function Statblock({ s, ac, hp, choice }) {
  const info = [s.subtitle, s.cr && `CR ${s.cr}`, s.pb && `PB ${s.pb}`].filter(Boolean).join(" · ");
  return (
    <div className="sheet-statblock">
      {(info || choice) && (
        <div className="sheet-statblock-info">
          <span>{info}</span>
          {choice}
        </div>
      )}
      <div className="sheet-statblock-main">
        {ac || (
          <span>
            <b>AC</b> {plain(s.ac.text)}
          </span>
        )}
        {hp || (
          <span>
            <b>HP</b> {hitPoints(s.hp)}
          </span>
        )}
        {s.speed && (
          <span>
            <b>Speed</b> {plain(s.speed)}
          </span>
        )}
      </div>
      {s.scores.length > 0 && (
        <div className="sheet-statblock-scores">
          {s.scores.map((a) => (
            <span key={a.name}>
              <b>{a.name}</b> {a.score} {a.bonus && `(${a.bonus})`}
            </span>
          ))}
        </div>
      )}
      {s.details.map((d) => (
        <p key={d.name} className="sheet-statblock-line">
          <b>{d.name}</b> {plain(d.text)}
        </p>
      ))}
      {s.sections.map((section) => (
        <Fold key={section.title} section={section} />
      ))}
    </div>
  );
}
