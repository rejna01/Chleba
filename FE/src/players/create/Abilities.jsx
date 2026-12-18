import Page from "../Players.module.css";
import Styles from "./Create.module.css";
import { ABILITIES } from "../../sheet/abilities.js";
import { bonusPlaces, bonusSource, bonuses } from "./draft.js";
import { HIGHEST, LOWEST, STANDARD, assign, pointsLeft, scoreOf, scoresProblem, withBonus } from "./scores.js";

const METHODS = [["standard", "Standard array"], ["points", "Point buy"], ["own", "Vlastní"]];
const POINTS = Array.from({ length: HIGHEST - LOWEST + 1 }, (_, i) => String(LOWEST + i));
const signed = (n) => (n < 0 ? `−${-n}` : `+${n}`);
const shortOf = (id) => id.toUpperCase();
const described = ({ fixed, choose }) =>
  [...Object.entries(fixed).map(([id, n]) => `${signed(n)} ${shortOf(id)}`), ...choose.map(({ amounts }) => `${amounts.map(signed).join(", ")} podle výběru`)].join(", ");

function Score({ ability, draft, onScores }) {
  const { method, scores } = draft;
  const id = ability.id.slice(0, 3);
  const label = `${ability.short} před bonusem`;
  if (method === "own") return <input aria-label={label} inputMode="numeric" maxLength={2} value={scores[id] || ""} onChange={(e) => onScores({ ...scores, [id]: e.target.value })} />;
  const standard = method === "standard";
  return (
    <select aria-label={label} value={scores[id] || ""} onChange={(e) => onScores(standard ? assign(scores, id, e.target.value) : { ...scores, [id]: e.target.value })}>
      {standard && <option value="">–</option>}
      {(standard ? STANDARD.map(String) : POINTS).map((n) => (
        <option key={n} disabled={!standard && n !== scores[id] && pointsLeft({ ...scores, [id]: n }) < 0}>
          {n}
        </option>
      ))}
    </select>
  );
}

function Bonuses({ draft, data, onChange }) {
  const { alternatives, part, free } = bonusSource(draft, data);
  const places = bonusPlaces(draft, data);
  const at = alternatives[draft.bonus.at] ? draft.bonus.at : 0;
  const from = part === "species" ? "race" : "background";
  if (!alternatives.length) return <p className={Styles.note}>{`Bonusy dává ${from}. Nejdřív ho vyber.`}</p>;
  return (
    <fieldset className={Styles.group}>
      <legend>
        Bonusy: {data[part].name}
        {free && " (v datech nejsou, vyber si)"}
      </legend>
      {alternatives.length > 1 ? (
        <div className={Page.row}>
          {alternatives.map((a, i) => (
            <label key={i}>
              <input type="radio" name="bonus" checked={at === i} onChange={() => onChange({ at: i, picks: {} })} /> {described(a)}
            </label>
          ))}
        </div>
      ) : (
        <p>{described(alternatives[0])}</p>
      )}
      <div className={Page.row}>
        {places.map((p) => (
          <label key={p.key}>
            {signed(p.amount)}{" "}
            <select aria-label={`Bonus ${signed(p.amount)}, ${p.key.split(":")[1] * 1 + 1}. v pořadí`} value={p.picked} onChange={(e) => onChange({ at, picks: { ...draft.bonus.picks, [p.key]: e.target.value } })}>
              <option value="">Vyber</option>
              {p.from
                .filter((id) => id === p.picked || !places.some((o) => o.group === p.group && o.picked === id))
                .map((id) => (
                  <option key={id} value={id}>
                    {shortOf(id)}
                  </option>
                ))}
            </select>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function Abilities({ draft, data, onChange }) {
  const extra = bonuses(draft, data);
  const problem = scoresProblem(draft.method, draft.scores);
  return (
    <>
      <div className={Page.row}>
        {METHODS.map(([method, label]) => (
          <button key={method} type="button" aria-pressed={draft.method === method} onClick={() => draft.method !== method && onChange("method", method)}>
            {label}
          </button>
        ))}
        {draft.method === "points" && <span>Zbývá bodů: {pointsLeft(draft.scores)}</span>}
      </div>
      <ul className={Styles.abilities}>
        {ABILITIES.map((a) => {
          const id = a.id.slice(0, 3);
          const score = withBonus(scoreOf(draft.scores, id), extra[id] || 0);
          return (
            <li key={id}>
              <b>{a.short}</b>
              <Score ability={a} draft={draft} onScores={(scores) => onChange("scores", scores)} />
              <small>{extra[id] ? signed(extra[id]) : " "}</small>
              <span>{score === null ? "–" : `${score} (${signed(Math.floor((score - 10) / 2))})`}</span>
            </li>
          );
        })}
      </ul>
      {problem && (
        <p role="alert" className={Page.error}>
          {problem}
        </p>
      )}
      <Bonuses draft={draft} data={data} onChange={(bonus) => onChange("bonus", bonus)} />
    </>
  );
}
