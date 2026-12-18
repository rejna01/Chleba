import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import Page from "../Players.module.css";
import Styles from "./Create.module.css";
import Abilities from "./Abilities.jsx";
import PickPanel from "./PickPanel.jsx";
import Skills from "./Skills.jsx";
import Summary from "./Summary.jsx";
import { NameBoxes } from "../Forms.jsx";
import { isAddress, openLink, playerLink, suggestAddress } from "../address.js";
import { ask, playerPath } from "../api.js";
import BooksPanel from "../../sheet/rules/BooksPanel.jsx";
import FeatChoice from "../../sheet/rules/FeatChoice.jsx";
import RulesState from "../../sheet/rules/RulesState.jsx";
import { tickedBooks } from "../../sheet/rules/books.js";
import { readFeats } from "../../sheet/rules/featList.js";
import { useClassDetails } from "../../sheet/rules/useClassDetails.js";
import { useRules } from "../../sheet/rules/useRules.js";
import Panel from "../../sheet/ui/Panel.jsx";
import { EMPTY, change, featChoices, isEmpty, readDraft } from "./draft.js";
import { createFields, proficiencyText } from "./fields.js";
import { scoresProblem } from "./scores.js";
import { useOrigins } from "./useOrigins.js";

// ---- the draft stays in this browser until it is created or thrown away
const keyOf = (player) => `newCharacter:${player.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase()}`;
function kept(player) {
  try {
    return readDraft(localStorage.getItem(keyOf(player)));
  } catch {
    return null;
  }
}
function keep(player, draft) {
  try {
    if (!draft || isEmpty(draft)) localStorage.removeItem(keyOf(player));
    else localStorage.setItem(keyOf(player), JSON.stringify(draft));
  } catch {
    /* private mode: it lasts as long as the page */
  }
}

export default function CreatePage() {
  const { name } = useParams();
  return <Create key={name} player={name} />;
}

function Create({ player }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [draft, setDraft] = useState(() => {
    const before = kept(player) || EMPTY;
    return state?.id ? { ...before, id: state.id } : before;
  });
  const [panel, setPanel] = useState(null); // "cls" | "species" | "background" | { feat: the group }
  const [books, setBooks] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState(null); // { text, created?, address? }
  const [list, setList] = useState(null); // the answer about the player
  const busy = useRef(false);
  const address = useRef(null);
  const set = (part, value) => setDraft((d) => change(d, part, value));

  // the address it came with is in the draft now; after a reload the player's own one stays
  useEffect(() => {
    if (state?.id) navigate(".", { replace: true, state: null });
  }, [state, navigate]);
  useEffect(() => keep(player, draft), [player, draft]);
  useEffect(() => {
    let current = true;
    ask("GET", playerPath(player)).then((r) => current && setList(r));
    return () => {
      current = false;
    };
  }, [player]);

  // only once the page isn't locked any more: nothing in a locked one takes the focus
  useEffect(() => {
    if (problem?.address && !saving) address.current?.focus();
  }, [problem, saving]);

  const rules = useRules(true);
  const { index } = rules;
  const origins = useOrigins();
  const picks = useMemo(() => (draft.cls ? [draft.cls] : []), [draft.cls]);
  const classes = useClassDetails(picks);
  const detail = picks.length && typeof classes.details[0] === "object" ? classes.details[0] : null;
  const find = (pick, all) => pick && (pick.own ? pick : all?.find((x) => x.name === pick.name && x.source === pick.source) || { name: pick.name, own: true });
  const data = { detail, species: find(draft.species, origins.data?.species), background: find(draft.background, origins.data?.backgrounds) };

  const back = playerLink(player);
  const frame = (children) => (
    <main className={`${Page.page} ${Styles.page}`}>
      <h1>Nová postava</h1>
      {children}
    </main>
  );
  const way = (text, link = "Zpátky na postavy") => frame(
    <>
      <p>{text}</p>
      <Link to={back}>{link}</Link>
    </>,
  );
  if (list?.data?.missing) return way(`Hráč ${player} ještě neexistuje.`, "Založit ho");
  if (rules.state === "missing" || origins.state === "missing") return way("Data pravidel pro tvorbu postavy na serveru nejsou. Prázdný deník vytvořit jde.");
  if (rules.state !== "ready" || origins.state !== "ready") {
    const waiting = rules.state !== "ready" ? rules : origins;
    return frame(<RulesState rules={waiting} />);
  }

  const made = createFields({ draft, index, data });
  const id = draft.id ?? suggestAddress(draft.name);
  const ticked = tickedBooks({ _books: draft.books }, index);
  const bookName = (code) => index.books.find((b) => b.code === code)?.name || code;
  const classReady = !draft.cls || Boolean(detail);
  const ready = draft.name.trim() && isAddress(id) && !scoresProblem(draft.method, draft.scores) && classReady;
  const speciesTitle = draft.edition === "2014" ? "Race" : "Species";
  const feats = featChoices(draft, data, index);

  const finish = (made) => {
    keep(player, null);
    navigate(openLink(made, list?.data?.newSheet));
  };
  // whether an attempt without an answer created it after all
  const arrived = async (tried) => {
    const now = await ask("GET", playerPath(player));
    const there = now.ok && now.data.characters.some((c) => c.id === tried);
    if (there) setProblem({ text: `Postava ${tried} už je vytvořená, jen nepřišla odpověď.`, created: tried });
    return there;
  };
  const create = async () => {
    if (busy.current || !ready) return;
    busy.current = true;
    setSaving(true);
    const known = problem?.created && problem.created !== id; // told already: this one is another character
    setProblem(null);
    const r = draft.tried && !known && (await arrived(draft.tried)) ? null : await ask("POST", `${playerPath(player)}/characters`, { id, characterName: draft.name, fields: made.fields });
    if (r?.ok) {
      keep(player, null);
      navigate(openLink(id, r.data.newSheet));
      return;
    }
    if (r) {
      // one that was in the list before isn't from this attempt
      const ours = r.status === 0 && list?.ok && !list.data.characters.some((c) => c.id === id);
      if (ours) set("tried", id);
      if (!ours || !(await arrived(id))) setProblem({ text: r.error, address: r.status === 409 });
    }
    busy.current = false;
    setSaving(false);
  };

  const step = (n, title, pick, kind) => (
    <section>
      <h2>
        {n} {title}
      </h2>
      <div className={Page.line}>
        <span className={Page.grow}>
          {pick ? (
            <>
              <b>{pick.name}</b> <small>{pick.own ? "vlastní" : bookName(pick.source)}</small>
            </>
          ) : (
            <span className={Styles.note}>Nevybráno</span>
          )}
        </span>
        {pick && (
          <button type="button" aria-label={`${title}: zrušit výběr`} onClick={() => set(kind, null)}>
            ×
          </button>
        )}
        <button type="button" aria-label={`${title}: ${pick ? "změnit" : "vybrat"}`} onClick={() => setPanel(kind)}>
          {pick ? "Změnit" : "Vybrat"}
        </button>
      </div>
    </section>
  );

  const text = draft.profText ?? proficiencyText(draft, data);
  return frame(
    <div inert={saving} aria-busy={saving}>
      <div className={Page.form}>
        <NameBoxes name={draft.name} id={id} onName={(name) => set("name", name)} onId={(value) => set("id", value)} addressRef={address} />
      </div>
      <fieldset className={Styles.group}>
        <legend>Pravidla</legend>
        <div className={Page.row}>
          {["2024", "2014"].map((edition) => (
            <label key={edition}>
              <input type="radio" name="edition" checked={draft.edition === edition} onChange={() => set("edition", edition)} /> {edition}
            </label>
          ))}
        </div>
        <small>{draft.edition === "2024" ? "Bonusy k abilities dává background." : "Bonusy k abilities dává race."} Nabízet se budou nejdřív věci z téhle edice.</small>
      </fieldset>

      {step(1, "Class", draft.cls, "cls")}
      {draft.cls && !detail && <RulesState rules={classes.state === "ready" ? { state: "missing" } : classes} />}
      {step(2, speciesTitle, draft.species, "species")}
      {step(3, "Background", draft.background, "background")}
      {(feats.fixed.length > 0 || feats.groups.length > 0) && (
        <section>
          <h2>Feat</h2>
          {feats.fixed.map((f) => (
            <p key={f.name}>
              <b>{f.name}</b> {f.note && `(${f.note})`}
            </p>
          ))}
          {feats.groups.map((g) => (
            <div key={g.id} className={Page.line}>
              <span className={Page.grow}>{g.picked ? <b>{g.picked.name}</b> : <span className={Styles.note}>{g.category ? `${g.category} feat podle výběru` : "Feat podle výběru"}</span>}</span>
              <button type="button" aria-label={`Feat: ${g.picked ? "změnit" : "vybrat"}`} onClick={() => setPanel({ feat: g })}>
                {g.picked ? "Změnit" : "Vybrat"}
              </button>
            </div>
          ))}
        </section>
      )}

      <section>
        <h2>4 Abilities</h2>
        <Abilities draft={draft} data={data} onChange={set} />
      </section>
      <section>
        <h2>5 Skills</h2>
        <Skills draft={draft} data={data} onDraft={setDraft} />
      </section>
      <section>
        <h2>6 Souhrn</h2>
        <label className={Styles.text}>
          Jazyky a proficiencies
          <textarea rows={5} maxLength={5000} value={text} onChange={(e) => set("profText", e.target.value)} />
        </label>
        {draft.profText !== null && draft.profText !== proficiencyText(draft, data) && (
          <button type="button" onClick={() => set("profText", null)}>
            Vrátit text podle výběru
          </button>
        )}
        <Summary made={made} data={data} />
      </section>

      {problem && (
        <div role="alert">
          <p className={problem.created ? undefined : Page.error}>{problem.text}</p>
          {problem.created && (
            <button type="button" className={Page.main} onClick={() => finish(problem.created)}>
              Otevřít deník
            </button>
          )}
        </div>
      )}
      <div className={Page.row}>
        <button type="button" className={Page.main} disabled={!ready} onClick={create}>
          {saving ? "Vytvářím…" : "Vytvořit"}
        </button>
        <button type="button" onClick={() => (isEmpty(draft) ? navigate(back) : setLeaving(true))}>
          Zrušit
        </button>
        {!draft.name.trim() && <small>Nahoře chybí jméno.</small>}
      </div>
      {leaving && (
        <div className={Page.row} role="alert">
          Zahodit rozdělanou postavu?
          <button
            type="button"
            className={Page.danger}
            onClick={() => {
              keep(player, null);
              navigate(back);
            }}
          >
            Zahodit
          </button>
          <button type="button" onClick={() => setLeaving(false)}>
            Nechat
          </button>
        </div>
      )}

      {typeof panel === "string" && (
        <PickPanel
          key={panel}
          kind={panel}
          title={panel === "cls" ? "Class" : panel === "species" ? speciesTitle : "Background"}
          list={panel === "cls" ? index.classes : panel === "species" ? origins.data.species : origins.data.backgrounds}
          ticked={ticked}
          edition={draft.edition}
          bookName={bookName}
          onPick={(pick) => {
            set(panel, pick);
            setPanel(null);
          }}
          onBooks={() => setBooks(true)}
          onClose={() => setPanel(null)}
        />
      )}
      {panel?.feat && (
        <Panel title="Feat" onClose={() => setPanel(null)}>
          <FeatChoice
            index={index}
            values={{ ...made.fields, _books: draft.books }}
            feats={readFeats(made.fields._feats)}
            action="Vybrat"
            start={panel.feat.category}
            without="Ability Score Improvement"
            inText={false}
            onAdd={(f) => {
              set("feats", { ...draft.feats, [panel.feat.id]: { name: f.name, source: f.source } });
              setPanel(null);
            }}
            onBooks={() => setBooks(true)}
          />
        </Panel>
      )}
      {books && <BooksPanel rules={rules} values={{ _books: draft.books }} editable onSave={(_, value) => set("books", value || null)} onClose={() => setBooks(false)} />}
    </div>,
  );
}
