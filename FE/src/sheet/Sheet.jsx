import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { homeLink } from "../players/address.js";
import { checkGone } from "../players/gone.js";
import Styles from "./Sheet.module.css";
import "./looks/index.js";
import ViewsPanel from "./ViewsPanel.jsx";
import PageBar from "./PageBar.jsx";
import LayoutBar from "./LayoutBar.jsx";
import LayoutBox from "./LayoutBox.jsx";
import PanelStyles from "./ViewsPanel.module.css";
import LayoutStyles from "./Layout.module.css";
import { SECTIONS } from "./sections/registry.js";
import { SECTION_COMPONENTS } from "./sections/index.js";
import { displayView, saveArranged } from "./views.js";
import { useViews } from "./useViews.js";
import { useFittingRows, GAP, ROW } from "./useFittingRows.js";
import { cleanPages, hideSection, listTitle, moveToPage, pagesToStore } from "./editPages.js";
import { DEFAULT_LAYOUTS } from "./layouts/index.js";
import { lastFieldPage, readingOrder, resolvePage, pagesForFields, unplacedFields } from "./pages.js";
import { loadValues, mergeLoaded } from "./load.js";
import { COLUMNS } from "./arrange.js";
import { saveMany } from "./saveMany.js";
import { addCounter, correct, editCounter, removeCounter, setUsed } from "./rules/counters.js";
import { newId } from "./rules/newId.js";
import { currentClasses } from "./rules/classes.js";
import { useAutomatic } from "./rules/useAutomatic.js";
import { useChanges } from "./rules/useChanges.js";
import { useCompanions } from "./rules/useCompanions.js";
import { editCompanion, removeCompanion } from "./rules/companionList.js";
import { useFeats } from "./rules/useFeats.js";
import { useNotes } from "./rules/useNotes.js";
import { useRules } from "./rules/useRules.js";
import BooksPanel from "./rules/BooksPanel.jsx";
import ClassPanel from "./rules/ClassPanel.jsx";
import CompanionEditPanel from "./rules/CompanionEditPanel.jsx";
import CompanionPanel from "./rules/CompanionPanel.jsx";
import CounterPanel from "./rules/CounterPanel.jsx";
import FeatPanel from "./rules/FeatPanel.jsx";
import LevelUpPanel from "./rules/LevelUpPanel.jsx";
import RestPanel from "./rules/RestPanel.jsx";
import { canLevelUp } from "./rules/levelUp.js";
import { RESTED } from "./rules/rest.js";
import { lastLevelUp } from "./rules/levelUps.js";
import { TABS } from "./cheat/cheatList.js";
import CheatSheet from "./cheat/CheatSheet.jsx";
import { remember, remembered } from "./cheat/remembered.js";
import { emanations } from "./emanations/emanations.js";
import FormAlert from "./forms/FormAlert.jsx";
import FormsPanel from "./forms/FormsPanel.jsx";
import { druidOf } from "./forms/druid.js";
import { formEnds } from "./forms/forms.js";
import { readForms } from "./forms/stored.js";
import OtherFields from "./OtherFields.jsx";
import PreparedPanel from "./spells/PreparedPanel.jsx";
import SpellPanel from "./spells/SpellPanel.jsx";
import SpellSearch from "./spells/SpellSearch.jsx";
import { SpellTip } from "./spells/SpellText.jsx";
import { recogniseSpell } from "./spells/names.js";
import { preparedCount } from "./spells/prepared.js";
import { freeCasts } from "./spells/rows.js";
import { useSpells } from "./spells/useSpells.js";
import WeaponPanel from "./weapons/WeaponPanel.jsx";
import ConcentrationAlert from "./state/ConcentrationAlert.jsx";
import CoinsPanel from "./coins/CoinsPanel.jsx";
import { readWallets } from "./coins/wallets.js";
import HpPanel from "./state/HpPanel.jsx";
import ConditionText from "./state/RuleText.jsx";
import StateBar from "./state/StateBar.jsx";
import StatePanel from "./state/StatePanel.jsx";
import { readConcentration } from "./state/conditions.js";
import { concentrationSpells, spellsOnSheet } from "./state/spells.js";
import { useSheetState } from "./state/useSheetState.js";
import { calculate } from "./calculate.js";
import { classSaves, withClassSplit } from "./classLevel.js";
import Tools from "../dnd/Tools.jsx";
import Tooltip from "../dnd/tooltips/Tooltip.jsx";
import DmToasts from "../dnd/live/DmToasts.jsx";
import ChatButton from "./chat/ChatButton.jsx";
import ChatWindow from "./chat/ChatWindow.jsx";
import { useChat } from "./chat/useChat.js";
import { useLiveCharacter } from "../dnd/live/useLiveCharacter.js";
import { SPELL_MATCHERS } from "../dnd/fields/spellMatcher";
import { ITEM_MATCHERS } from "../dnd/fields/itemMatcher";
import { FEAT_MATCHERS } from "../dnd/fields/featMatcher";
import { BACKGROUND_MATCHERS } from "../dnd/fields/backgroundMatcher";
import { RACE_MATCHERS } from "../dnd/fields/raceMatcher";

const FLASH_MS = 1500;
const MATCHERS = [...SPELL_MATCHERS, ...ITEM_MATCHERS, ...FEAT_MATCHERS, ...BACKGROUND_MATCHERS, ...RACE_MATCHERS];
const RACES = RACE_MATCHERS.map((m) => m.entity);
const SPELL_OR_WEAPON = /^(cantrips|spellLevel\dSpells|weaponName)\d+$/;

// below 761 px the sheet is one column, so there is nothing to arrange
const WIDE = "(min-width: 761px)";
const onWideChange = (tell) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", tell);
  return () => query.removeEventListener("change", tell);
};
const isWide = () => window.matchMedia(WIDE).matches;

// what the player changed on a calculated resource
const correctionOf = ({ max, rest, rules }) => ({ ...(max !== rules.max && { max }), ...(rest !== rules.rest && { rest }) });

const samePages = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const countSaved = (counts, id) => {
  counts.current[id] = (counts.current[id] || 0) + 1;
};

// The new character sheet: the character's view (look + pages of sections) drawn as HTML.
export default function Sheet() {
  const { char } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [values, setValues] = useState(null);
  const [failed, setFailed] = useState(false);
  const [editable, setEditable] = useState(true);
  const [flash, setFlash] = useState(() => new Set());
  const [marked, setMarked] = useState(() => new Set());
  const [entity, setEntity] = useState(null);
  const [viewsOpen, setViewsOpen] = useState(false);
  const [classOpen, setClassOpen] = useState(false);
  const [featOpen, setFeatOpen] = useState(false);
  const [levelUpOpen, setLevelUpOpen] = useState(false);
  const [companionOpen, setCompanionOpen] = useState(false);
  const [companion, setCompanion] = useState(null); // the companion being changed: { companion, ac, hp }
  const [counter, setCounter] = useState(null); // the resource being changed, {} for a new one
  const [cheatTab, setCheatTab] = useState(null); // the open tab of the cheat sheet
  const [turnUsed, setTurnUsed] = useState({ action: false, bonus: false, reaction: false });
  const [hpOpen, setHpOpen] = useState(false);
  const [stateOpen, setStateOpen] = useState(false);
  const [condition, setCondition] = useState(null); // whose rules text is shown
  const [formsOpen, setFormsOpen] = useState(false);
  const [rest, setRest] = useState(null); // the rest being prepared: "short" or "long"
  const [weapon, setWeapon] = useState(null); // the weapon row being set: { row, notes }, `row` null for a new one
  const [spellWindow, setSpellWindow] = useState(null); // { search: level }, { name: text of a row } or { count: true }
  const [coins, setCoins] = useState(null); // { start: the wallet to open }
  const [keptForm, setKeptForm] = useState(""); // a form and what would end it, when the player answered "Nechat"
  const [booksOpen, setBooksOpen] = useState(false); // may be open over another window
  const [chatOpen, setChatOpen] = useState(false);
  const rules = useRules(classOpen || featOpen || companionOpen || booksOpen || levelUpOpen || formsOpen || Boolean(weapon || spellWindow));
  // layout mode: { view (as stored), look, base, start, pages }; saved only by "Hotovo"
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [moved, setMoved] = useState(null); // the box last sent to another page: { title, page }
  const [target, setTarget] = useState(null); // where a dragged box would go
  const wide = useSyncExternalStore(onWideChange, isWide);

  const newestRef = useRef(values); // also what was stored since the last render
  const savedHere = useRef({}); // how many times, see mergeLoaded
  // a failed load shows an error, never an empty (and saveable) sheet
  const load = useCallback(() => {
    let current = true;
    const before = { ...savedHere.current };
    loadValues(char).then((r) => {
      if (!current) return;
      setFailed(!r.ok);
      const savedMeanwhile = Object.keys(savedHere.current).filter((id) => savedHere.current[id] !== before[id]);
      if (r.ok) setValues((shown) => mergeLoaded(shown, r.values, savedMeanwhile));
    });
    return () => {
      current = false;
    };
  }, [char]);
  useEffect(load, [load]);

  const storedHere = (id, raw) => {
    countSaved(savedHere, id);
    newestRef.current = { ...newestRef.current, [id]: raw };
    setValues((prev) => ({ ...prev, [id]: raw }));
  };
  const onViewsStored = useCallback((raw) => storedHere("_layout", raw), []);
  const onNotesStored = useCallback((raw) => storedHere("_choices", raw), []);
  const onFeatsStored = useCallback((raw) => storedHere("_feats", raw), []);
  const onUsedStored = useCallback((raw) => storedHere("_used", raw), []);
  const onCountersStored = useCallback((raw) => storedHere("_counters", raw), []);
  const onCompanionsStored = useCallback((raw) => storedHere("_companions", raw), []);
  const onCheatStored = useCallback((raw) => storedHere("_cheatSheet", raw), []);
  const onStateStored = useCallback((stored) => {
    for (const id of Object.keys(stored)) countSaved(savedHere, id);
    setValues((prev) => ({ ...prev, ...stored }));
  }, []);
  const running = useRef(new Set()); // saves of single fields on their way
  const used = useChanges({
    char,
    field: "_used",
    raw: values?._used,
    onStored: onUsedStored,
    failed: "Použití se nepodařilo uložit. Zkusím to znovu s dalším klepnutím.",
  });
  const usedSettled = used.settled;
  const companions = useCompanions(char, values?._companions, onCompanionsStored);
  const companionsSettled = companions.settled;
  const settled = useCallback(
    () => Promise.allSettled([...running.current, usedSettled(), companionsSettled()]),
    [usedSettled, companionsSettled],
  );
  const state = useSheetState({ char, values, newestRef, settled, onStored: onStateStored, onUnsure: load });
  const notes = useNotes(char, values?._choices, onNotesStored);
  const feats = useFeats(char, values?._feats, onFeatsStored);
  const counters = useChanges({
    char,
    field: "_counters",
    raw: values?._counters,
    onStored: onCountersStored,
    failed: "Počítadlo se nepodařilo uložit. Zkusím to znovu s další změnou.",
  });
  const cheat = useChanges({
    char,
    field: "_cheatSheet",
    raw: values?._cheatSheet,
    onStored: onCheatStored,
    failed: "Tahák se nepodařilo uložit. Zkusím to znovu s další změnou.",
  });
  const now = useMemo(() => ({ ...values, _used: used.text, _counters: counters.text }), [values, used.text, counters.text]);
  const automatic = useAutomatic(now, feats.feats);
  const hasSpells = useMemo(() => Object.entries(values || {}).some(([id, v]) => SPELL_OR_WEAPON.test(id) && String(v ?? "").trim()), [values]);
  const spellData = useSpells({ needed: hasSpells || Boolean(spellWindow || weapon), old2014: automatic.old2014 });
  const spells = useMemo(() => spellsOnSheet(values || {}, spellData.matchers.rows, spellData.book), [values, spellData.matchers, spellData.book]);
  const { picks, details, index } = automatic.turn;
  const auras = useMemo(() => {
    if (!values) return [];
    const { spell } = readConcentration(values); // it may also be one that isn't on the sheet
    const held = { name: spell, spell: recogniseSpell(spell, spellData.book) };
    return emanations({ values, picks, details, index, feats: feats.feats, spells: [...spells, held] });
  }, [values, picks, details, index, feats.feats, spells, spellData.book]);
  const matchers = useMemo(() => [...MATCHERS, ...spellData.matchers.texts], [spellData.matchers]);
  const views = useViews(char, values?._layout, onViewsStored);
  const saved = useMemo(() => {
    const shown = displayView(views.state);
    return { ...shown, pages: cleanPages(shown.pages) };
  }, [views.state]);
  const view = draft ? { ...saved, id: draft.view.id, look: draft.look, pages: draft.pages } : saved;
  // pages that only got the rows their contents need count (and are stored) as they were
  const draftPages = draft && draft.pages.map((p) => draft.untouched.get(p) || p);
  const changed = Boolean(draft) && !samePages(draftPages, draft.start);
  useEffect(() => {
    if (!changed) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed]);
  // marks belong to the pages of the view they were made in
  const [markedView, setMarkedView] = useState(view.id);
  if (markedView !== view.id) {
    setMarkedView(view.id);
    setMarked(new Set());
  }
  const page = resolvePage(view.pages, params.get("page"));
  const grid = useRef(null);
  useFittingRows(grid, draft && page?.type === "sheet" ? page.sections : null, values, (sections) =>
    setDraft((d) => {
      const now = d?.pages.find((p) => p.sections === page.sections);
      if (!now) return d;
      const grown = { ...now, sections };
      const original = d.untouched.get(now);
      return {
        ...d,
        pages: d.pages.map((p) => (p === now ? grown : p)),
        untouched: original ? new Map(d.untouched).set(grown, original) : d.untouched,
      };
    }),
  );
  const pageRef = useRef(page?.id);
  useEffect(() => {
    pageRef.current = page?.id;
  }, [page?.id]);

  const send = useCallback(
    (id, value, more) => {
      const request = fetch(`/api/fields`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: char, nameOfField: id, value, ...more }),
      }).then(checkGone);
      running.current.add(request);
      const done = () => running.current.delete(request);
      request.then(done, done);
      return request;
    },
    [char],
  );
  const onSave = useCallback(
    (id, value) => {
      setValues((prev) => ({ ...prev, [id]: value }));
      send(id, value).catch(console.error);
    },
    [send],
  );
  // a calculated value for an empty field; if another device filled it meanwhile, that one stays
  const onFill = async (id, value) => {
    setValues((prev) => ({ ...prev, [id]: value }));
    try {
      const res = await send(id, value, { ifEmpty: true });
      if (res.status !== 409) return;
      const { current } = await res.json();
      setValues((prev) => ({ ...prev, [id]: current }));
    } catch (err) {
      console.error(err);
    }
  };
  // shown only once the server has it; resolves to whether it was stored
  const onStore = async (id, value) => {
    const stored = await send(id, value).then((res) => res.ok, () => false);
    if (stored) setValues((prev) => ({ ...prev, [id]: value }));
    return stored;
  };

  // several fields at once; after a conflict the sheet shows what the server has
  const onStoreMany = async (changes) => {
    const result = await saveMany({ char, changes });
    const stored = result.ok ? Object.fromEntries(changes.map((c) => [c.nameOfField, c.value])) : result.current;
    for (const id of Object.keys(stored || {})) countSaved(savedHere, id);
    if (stored) setValues((prev) => ({ ...prev, ...stored }));
    return result;
  };

  const { fromDm } = state;
  // DM changes: set locally only (saving would write them back), flash them, mark other pages
  const onFields = useCallback(
    (changed) => {
      setValues((prev) => (prev ? { ...prev, ...changed } : prev));
      fromDm(changed);
      const ids = Object.keys(changed);
      setFlash((prev) => new Set([...prev, ...ids]));
      setTimeout(() => {
        setFlash((prev) => {
          const next = new Set(prev);
          ids.forEach((id) => next.delete(id));
          return next;
        });
      }, FLASH_MS);
      const elsewhere = [...pagesForFields(view.pages, ids)].filter((id) => id !== pageRef.current);
      if (elsewhere.length) setMarked((prev) => new Set([...prev, ...elsewhere]));
    },
    [view.pages, fromDm],
  );
  const chat = useChat(char);
  const { notices, dismiss } = useLiveCharacter(char, { onFields, onReconnect: load, onMessages: chat.reload });

  const openPage = (id) => {
    setMarked((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    const next = new URLSearchParams(params);
    next.set("page", id);
    setParams(next, { replace: true });
  };

  const setPages = (pages) => {
    setMoved(null);
    setDraft((d) => ({ ...d, pages }));
  };
  const asTheyWere = (pages) => new Map(pages.map((p) => [p, p]));
  const resetPages = () => {
    const pages = cleanPages(DEFAULT_LAYOUTS[draft.base].pages);
    setMoved(null);
    setDraft((d) => ({ ...d, pages, untouched: asTheyWere(pages) }));
  };
  // the player stays on the page, to move more boxes
  const sendToPage = (key, title, id) => {
    setPages(moveToPage(view.pages, key, id));
    setMoved({ title, page: id });
  };
  const startLayout = () => {
    setTarget(null);
    setMoved(null);
    setDraft({
      view: views.state.views.find((v) => v.id === saved.id),
      look: saved.look,
      base: saved.base,
      start: saved.pages,
      pages: saved.pages,
      untouched: asTheyWere(saved.pages),
    });
  };
  const finishLayout = async () => {
    if (changed) {
      setSaving(true);
      const pages = pagesToStore(draft.base, draftPages);
      const ok = await views.change((s) => saveArranged(s, draft.view, pages, new Date().toISOString()));
      setSaving(false);
      if (!ok) return; // the message shows and the arrangement stays on screen
    }
    setDraft(null);
  };
  const cancelLayout = () => {
    views.clearError();
    setDraft(null);
  };

  const switchTo = (which) => {
    const next = new URLSearchParams(params);
    next.set("sheet", which);
    setParams(next);
  };

  if (!values)
    return (
      <div className="sheet-root" data-look={view.look}>
        {failed ? (
          <div className={Styles.empty}>
            Deník se nepodařilo načíst.{" "}
            <button type="button" className="sheet-add" onClick={load}>
              Zkusit znovu
            </button>
          </div>
        ) : (
          "Loading…"
        )}
      </div>
    );
  const rowCount = page?.type === "sheet" ? Math.max(1, ...page.sections.map((s) => s.y + s.h)) : 1;
  const others = page && lastFieldPage(view.pages)?.id === page.id ? unplacedFields(values, view.pages) : [];

  const saveField = (id, value) => {
    const isClass = id === "classAndLevel" || id === "level";
    Object.entries(isClass ? classSaves(values, id, value) : { [id]: value }).forEach(([k, v]) => onSave(k, v));
  };
  const openCheat = (tab) => {
    remember("tab", tab);
    setCheatTab(tab);
  };
  const onState = editable && !draft ? state.change : undefined;
  const druid = druidOf(automatic.turn.picks, automatic.turn.details);
  const { form } = readForms(values._wildShape);
  const formResource = druid ? automatic.resources.list.find((r) => r.id === druid.resource) : null;
  const closeSpells = () => {
    setSpellWindow(null);
    state.clearError(); // it was said in the window
  };
  const onForms = draft ? undefined : () => setFormsOpen(true);
  const onTaken = () => {
    setFormsOpen(false);
    openCheat("form");
  };
  const forms = { values, druid, resource: formResource, onState, onTaken };
  const preparedBy = {
    values,
    book: spellData.book,
    picks: automatic.turn.picks,
    details: automatic.turn.details,
    feats: feats.feats,
    index: automatic.turn.index,
    races: RACES,
    resources: automatic.resources.list,
  };
  const prepared = preparedCount(preparedBy);
  const openSpell = spellWindow?.name ? recogniseSpell(spellWindow.name, spellData.book) : null;
  const openCounter = spellWindow?.name ? freeCasts(automatic.resources.list, spellWindow.name, openSpell) : null;
  const stateProps = { values, old2014: automatic.old2014, spells: concentrationSpells(spells), auras, onState, onText: draft ? undefined : setCondition };
  const sectionProps = {
    state: stateProps,
    forms,
    onForms,
    onWeapon: draft ? undefined : setWeapon,
    spells: {
      book: spellData.book,
      lines: spellData.lines,
      matchers: spellData.matchers.rows,
      count: prepared,
      ...(!draft && { onOpen: (name) => setSpellWindow({ name }), onCount: () => setSpellWindow({ count: true }) }),
      ...(onState && { onSearch: (search) => setSpellWindow({ search }) }),
    },
    coins: { ...readWallets(values), ...(onState && { onOpen: (start) => setCoins({ start }) }) },
    onHp: onState && (() => setHpOpen(true)),
    onRest: onState && setRest,
    values: withClassSplit(values),
    rawValues: values,
    editable,
    onSave: saveField,
    flash,
    charId: char,
    matchers,
    onEntity: setEntity,
    notes: notes.notes,
    onNote: notes.save,
    onPickClass: draft ? undefined : () => setClassOpen(true),
    onLevelUp: draft ? undefined : () => setLevelUpOpen(true),
    levelUpProblem: canLevelUp(values) || lastLevelUp(values) ? "" : currentClasses(values) ? "Level 20 je nejvyšší" : "Nejdřív vyber povolání",
    feats: feats.feats,
    onFeat: feats,
    onAddFeat: draft ? undefined : () => setFeatOpen(true),
    companions: companions.companions,
    onCompanion: companions,
    onAddCompanion: draft ? undefined : () => setCompanionOpen(true),
    onEditCompanion: draft ? undefined : setCompanion,
    turn: automatic.turn,
    slots: automatic.slots,
    offers: !draft,
    onFill,
    resources: automatic.resources,
    onUse: (id, n) => used.save(setUsed(id, n)),
    onCounter: draft ? undefined : setCounter,
    onShow: (r) => counters.save(correct(r.id, correctionOf(r))),
  };

  const stateWindow = hpOpen || stateOpen || formsOpen || rest || weapon || spellWindow || coins; // its own messages show in it, the sheet is behind it
  const alerts = [views, notes, feats, companions, used, ...(spellWindow ? [] : [counters]), ...(cheatTab ? [] : [cheat]), ...(stateWindow ? [] : [state])].filter((a) => a.error);
  const stateError = state.error && (
    <p role="alert" className={PanelStyles.error}>
      {state.error}
    </p>
  );
  const formEnd = form && formEnds(values, druid ? druid.old2014 : automatic.old2014);
  if (keptForm && !formEnd) setKeptForm(""); // it passed, so the next time counts again
  const formKey = `${form?.id || form?.name}|${formEnd}`;
  const reminder = (
    <>
      {formEnd && formKey !== keptForm && (
        <FormAlert form={form} reason={formEnd} editable={editable} onState={state.change} onKeep={() => setKeptForm(formKey)} />
      )}
      <ConcentrationAlert
        reminders={state.reminders}
        values={values}
        old2014={automatic.old2014}
        editable={editable}
        onState={state.change}
        onAnswer={state.answer}
      />
    </>
  );

  return (
    <div className="sheet-root" data-look={view.look}>
      {alerts.map(({ error, clearError }) => (
        <div key={error} role="alert" className={Styles.alert}>
          {error}{" "}
          <button type="button" aria-label="Zavřít" onClick={clearError}>
            ✕
          </button>
        </div>
      ))}
      {draft ? (
        // nothing can be changed while saving: it would be lost when layout mode closes
        <div className={LayoutStyles.top} inert={saving}>
          <LayoutBar
            pages={view.pages}
            page={page}
            onPages={setPages}
            onOpen={openPage}
            onReset={resetPages}
            moved={moved && { ...moved, page: view.pages.find((p) => p.id === moved.page) }}
            onDone={finishLayout}
            onCancel={cancelLayout}
            changed={changed}
            saving={saving}
          />
          <PageBar pages={view.pages} current={page.id} marked={marked} onOpen={openPage} always target={target?.page} />
        </div>
      ) : (
        <PageBar pages={view.pages} current={page?.id} marked={marked} onOpen={openPage} />
      )}
      {!draft && <StateBar values={values} auras={auras} onAuras={() => setStateOpen(true)} onOpen={() => openCheat("conditions")} onForm={() => openCheat("form")} />}
      {!stateWindow && reminder}
      {page && page.type === "sheet" ? (
        // a new look means new fonts and padding: remount, so long texts measure their height again
        <div
          key={view.look}
          className={Styles.page}
          data-grid
          data-layout={draft ? "" : undefined}
          ref={grid}
          inert={saving}
          style={draft ? { gap: GAP, gridTemplateRows: `repeat(${rowCount}, ${ROW}px)` } : undefined}
        >
          {page.sections.length === 0 && <div className={Styles.empty}>This page is empty.</div>}
          {readingOrder(page.sections).map((s) => {
            const def = SECTIONS[s.key];
            const Component = SECTION_COMPONENTS[def.type];
            // another width wraps texts differently: remount, so they measure their height again
            const content = <Component key={s.w} section={s.title ? { ...def, title: s.title } : def} {...sectionProps} />;
            return (
              <div
                key={s.key}
                className={Styles.section}
                style={{ gridColumn: `${s.x + 1} / span ${s.w}`, gridRow: `${s.y + 1} / span ${s.h}` }}
              >
                {draft ? (
                  <LayoutBox
                    section={s}
                    title={s.title || def.title || listTitle(s.key)}
                    sections={page.sections}
                    pages={view.pages}
                    pageId={page.id}
                    onSections={(sections) =>
                      setPages(view.pages.map((p) => (p.id === page.id ? { ...p, sections } : p)))
                    }
                    onTarget={setTarget}
                    onHide={() => setPages(hideSection(view.pages, s.key))}
                    onMoveToPage={(id) => sendToPage(s.key, s.title || def.title || listTitle(s.key), id)}
                  >
                    {content}
                  </LayoutBox>
                ) : (
                  content
                )}
              </div>
            );
          })}
          {draft && target && !target.page && (
            <div
              className={LayoutStyles.target}
              style={{
                // not a part of the grid: it must never add rows to the page it is drawn on
                left: `calc((100% + ${GAP}px) * ${target.x / COLUMNS})`,
                width: `calc((100% + ${GAP}px) * ${target.w / COLUMNS} - ${GAP}px)`,
                top: target.y * (ROW + GAP),
                height: target.h * (ROW + GAP) - GAP,
              }}
            />
          )}
          {others.length > 0 && (
            <div className={Styles.section} style={{ gridColumn: "1 / -1" }}>
              <OtherFields ids={others} {...sectionProps} />
            </div>
          )}
        </div>
      ) : (
        <div className={Styles.empty}>This page needs a newer version of the journal.</div>
      )}
      <Tools
        key={draft ? "layout" : cheatTab ? "cheat" : "sheet"} // closes the menu when its entries change or the cheat sheet opens
        tools={[
          ...(onState
            ? [
                { label: RESTED.short, icon: "☕", onClick: () => setRest("short") },
                { label: RESTED.long, icon: "🌙", onClick: () => setRest("long") },
              ]
            : []),
          {
            label: "Dopočítat",
            icon: "📟",
            onClick: () => Object.entries(calculate(values)).forEach(([id, v]) => onSave(id, v)),
          },
          {
            label: editable ? "Zakázat editaci" : "Povolit editaci",
            icon: "📝",
            onClick: () => setEditable(!editable),
          },
          { label: "5e.tools", icon: "🔗", onClick: () => window.open("https://5e.tools", "_blank") },
          ...(draft
            ? []
            : [
                { label: "Postavy", icon: "🏠", onClick: () => navigate(homeLink()) },
                { label: chat.unread ? `Chat s DM (${chat.unread})` : "Chat s DM", icon: "💬", onClick: () => setChatOpen(true) },
                { label: "Tahák", icon: "⚔️", onClick: () => openCheat(Object.hasOwn(TABS, remembered("tab") ?? "") ? remembered("tab") : "turn") },
                ...(druid ? [{ label: "Wild Shape", icon: "🐺", onClick: onForms }] : []),
                { label: "Povolání", icon: "🛡️", onClick: () => setClassOpen(true) },
                { label: "Knihy", icon: "📚", onClick: () => setBooksOpen(true) },
                { label: "Vzhledy", icon: "🎨", onClick: () => setViewsOpen(true) },
                ...(wide && saved.known ? [{ label: "Upravit rozložení", icon: "🧩", onClick: startLayout }] : []),
                { label: "Starý deník", icon: "📜", onClick: () => switchTo("old") },
              ]),
        ]}
      />
      {viewsOpen && (
        <ViewsPanel
          state={views.state}
          change={views.change}
          error={views.error}
          onClose={() => setViewsOpen(false)}
        />
      )}
      {classOpen && (
        <ClassPanel
          rules={rules}
          values={values}
          editable={editable}
          onStore={onStore}
          onBooks={() => setBooksOpen(true)}
          onClose={() => setClassOpen(false)}
        />
      )}
      {featOpen && (
        <FeatPanel
          rules={rules}
          values={values}
          feats={feats.feats}
          error={feats.error}
          onAdd={feats.add}
          onBooks={() => setBooksOpen(true)}
          onClose={() => setFeatOpen(false)}
        />
      )}
      {companionOpen && (
        <CompanionPanel
          rules={rules}
          values={values}
          companions={companions.companions}
          error={companions.error}
          onAdd={companions.add}
          onBooks={() => setBooksOpen(true)}
          onClose={() => setCompanionOpen(false)}
        />
      )}
      {companion && (
        <CompanionEditPanel
          {...companion}
          onSave={(part) => companions.save(editCompanion(companion.companion.id, part))}
          onRemove={() => companions.save(removeCompanion(companion.companion.id))}
          onClose={() => setCompanion(null)}
        />
      )}
      {levelUpOpen && (
        <LevelUpPanel
          rules={rules}
          values={values}
          feats={feats.feats}
          onSave={onStoreMany}
          onBooks={() => setBooksOpen(true)}
          onClose={() => setLevelUpOpen(false)}
        />
      )}
      {counter && (
        <CounterPanel
          resource={counter}
          onSave={(part) =>
            counters.save(
              counter.rules ? correct(counter.id, part) : counter.id ? editCounter(counter.id, part) : addCounter({ id: newId(), ...part }),
            )
          }
          onHide={() => counters.save(correct(counter.id, { ...correctionOf(counter), hidden: true }))}
          onReset={() => counters.save(correct(counter.id, {}))}
          onRemove={() => counters.save(removeCounter(counter.id))}
          onClose={() => setCounter(null)}
        />
      )}
      {cheatTab && !draft && (
        <CheatSheet
          tab={cheatTab}
          onTab={openCheat}
          values={values}
          automatic={automatic}
          turn={automatic.turn}
          feats={feats.feats}
          spells={spells}
          auras={auras}
          cheat={cheat}
          editable={editable}
          used={turnUsed}
          onUsed={setTurnUsed}
          onEdit={onState && (() => setStateOpen(true))}
          druid={druid}
          onState={onState}
          onForms={druid ? onForms : undefined}
          onPickClass={() => setClassOpen(true)}
          onClose={() => setCheatTab(null)}
        />
      )}
      {formsOpen && !draft && (
        <FormsPanel {...forms} rules={rules} error={stateError} reminder={reminder} onBooks={() => setBooksOpen(true)} onClose={() => setFormsOpen(false)} />
      )}
      {weapon && !draft && (
        <WeaponPanel
          weapon={weapon}
          values={values}
          turn={automatic.turn}
          old2014={automatic.old2014}
          feats={feats.feats}
          spells={spellData}
          rules={rules}
          error={stateError}
          reminder={reminder}
          onState={onState}
          onClose={() => {
            setWeapon(null);
            state.clearError(); // it was said in the window
          }}
        />
      )}
      {spellWindow?.search !== undefined && onState && (
        <SpellSearch
          start={spellWindow.search}
          spells={spellData}
          values={values}
          turn={automatic.turn}
          old2014={automatic.old2014}
          rules={rules}
          error={stateError}
          reminder={reminder}
          onState={onState}
          onClose={closeSpells}
        />
      )}
      {(openSpell || openCounter) && !draft && (
        <SpellPanel
          spell={openSpell}
          counter={openCounter}
          preparedBy={preparedBy}
          onCounters={counters.save}
          onState={onState}
          error={
            <>
              {stateError}
              {counters.error && (
                <p role="alert" className={PanelStyles.error}>
                  {counters.error}
                </p>
              )}
            </>
          }
          reminder={reminder}
          onClose={closeSpells}
        />
      )}
      {spellWindow?.count && prepared && <PreparedPanel count={prepared} onClose={closeSpells} />}
      {coins && onState && (
        <CoinsPanel
          values={values}
          start={coins.start}
          error={stateError}
          reminder={reminder}
          onState={onState}
          onFresh={() => settled().then(load)} // what is typed first, or the old number would come back
          onClose={() => {
            setCoins(null);
            state.clearError(); // it was said in the window
          }}
        />
      )}
      {hpOpen && (
        <HpPanel
          values={values}
          saving={state.saving}
          onState={state.change}
          error={stateError}
          reminder={reminder}
          onClose={() => setHpOpen(false)}
        />
      )}
      {rest && onState && (
        <RestPanel
          kind={rest}
          values={{ ...values, _used: used.text, _companions: companions.text }} // also what is still being saved
          automatic={automatic}
          companions={companions.companions}
          druid={druid}
          error={stateError}
          reminder={reminder}
          onState={onState}
          onRested={() => setTurnUsed({ action: false, bonus: false, reaction: false })}
          onForms={() => {
            setRest(null);
            onForms();
          }}
          onClose={() => {
            setRest(null);
            state.clearError(); // it was said in the window
          }}
        />
      )}
      {stateOpen && <StatePanel {...stateProps} error={stateError} reminder={reminder} onClose={() => setStateOpen(false)} />}
      {condition && (
        <ConditionText name={condition} values={values} old2014={automatic.old2014} onClose={() => setCondition(null)} />
      )}
      {booksOpen && (
        <BooksPanel
          rules={rules}
          values={values}
          editable={editable}
          onSave={onSave}
          onClose={() => setBooksOpen(false)}
        />
      )}
      {entity && (entity.type === "spell" && !entity.entity.entries ? <SpellTip spell={entity.entity} /> : <Tooltip entity={entity} />)}
      {!draft && <ChatButton unread={chat.unread} onOpen={() => setChatOpen(true)} />}
      {chatOpen && !draft && <ChatWindow chat={chat} onClose={() => setChatOpen(false)} />}
      <DmToasts
        notices={chatOpen && !draft ? notices.filter((n) => n.kind !== "msg") : notices} // the window shows them
        onDismiss={dismiss}
        onReact={(n, r) => chat.react(n.ref, r)}
        onReply={() => setChatOpen(true)}
      />
    </div>
  );
}
