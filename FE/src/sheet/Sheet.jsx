import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import Styles from "./Sheet.module.css";
import "./looks/index.js";
import ViewsPanel from "./ViewsPanel.jsx";
import PageBar from "./PageBar.jsx";
import LayoutBar from "./LayoutBar.jsx";
import LayoutBox from "./LayoutBox.jsx";
import LayoutStyles from "./Layout.module.css";
import { SECTIONS } from "./sections/registry.js";
import { SECTION_COMPONENTS } from "./sections/index.js";
import { displayView, saveArranged } from "./views.js";
import { useViews } from "./useViews.js";
import { cleanPages, hideSection, listTitle, moveToPage, pagesToStore } from "./editPages.js";
import { DEFAULT_LAYOUTS } from "./layouts/index.js";
import { readingOrder, resolvePage, pagesForFields, unplacedFields } from "./pages.js";
import { loadValues, mergeLoaded } from "./load.js";
import OtherFields from "./OtherFields.jsx";
import { calculate } from "./calculate.js";
import Tools from "../dnd/Tools.jsx";
import Tooltip from "../dnd/tooltips/Tooltip.jsx";
import DmToasts from "../dnd/live/DmToasts.jsx";
import { useLiveCharacter } from "../dnd/live/useLiveCharacter.js";
import { SPELL_MATCHERS } from "../dnd/fields/spellMatcher";
import { ITEM_MATCHERS } from "../dnd/fields/itemMatcher";
import { FEAT_MATCHERS } from "../dnd/fields/featMatcher";
import { BACKGROUND_MATCHERS } from "../dnd/fields/backgroundMatcher";
import { RACE_MATCHERS } from "../dnd/fields/raceMatcher";

const FLASH_MS = 1500;
const MATCHERS = [...SPELL_MATCHERS, ...ITEM_MATCHERS, ...FEAT_MATCHERS, ...BACKGROUND_MATCHERS, ...RACE_MATCHERS];

// below 761 px the sheet is one column, so there is nothing to arrange
const WIDE = "(min-width: 761px)";
const onWideChange = (tell) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", tell);
  return () => query.removeEventListener("change", tell);
};
const isWide = () => window.matchMedia(WIDE).matches;

const samePages = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// The new character sheet: the character's view (look + pages of sections) drawn as HTML.
export default function Sheet() {
  const { char } = useParams();
  const [params, setParams] = useSearchParams();
  const [values, setValues] = useState(null);
  const [failed, setFailed] = useState(false);
  const [editable, setEditable] = useState(true);
  const [flash, setFlash] = useState(() => new Set());
  const [marked, setMarked] = useState(() => new Set());
  const [entity, setEntity] = useState(null);
  const [viewsOpen, setViewsOpen] = useState(false);
  // layout mode: { view (as stored), look, base, start, pages }; saved only by "Hotovo"
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [target, setTarget] = useState(null); // where a dragged box would go
  const wide = useSyncExternalStore(onWideChange, isWide);

  const viewsSaved = useRef(0); // how many times the views were saved from here
  // a failed load shows an error, never an empty (and saveable) sheet
  const load = useCallback(() => {
    let current = true;
    const savesBefore = viewsSaved.current;
    loadValues(char).then((r) => {
      if (!current) return;
      setFailed(!r.ok);
      const savedMeanwhile = viewsSaved.current !== savesBefore;
      if (r.ok) setValues((shown) => mergeLoaded(shown, r.values, savedMeanwhile));
    });
    return () => {
      current = false;
    };
  }, [char]);
  useEffect(load, [load]);

  const onStored = useCallback((raw) => {
    viewsSaved.current += 1;
    setValues((prev) => ({ ...prev, _layout: raw }));
  }, []);
  const views = useViews(char, values?._layout, onStored);
  const saved = useMemo(() => {
    const shown = displayView(views.state);
    return { ...shown, pages: cleanPages(shown.pages) };
  }, [views.state]);
  const view = draft ? { ...saved, id: draft.view.id, look: draft.look, pages: draft.pages } : saved;
  const changed = Boolean(draft) && !samePages(draft.pages, draft.start);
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
  const pageRef = useRef(page?.id);
  useEffect(() => {
    pageRef.current = page?.id;
  }, [page?.id]);

  const onSave = useCallback(
    (id, value) => {
      setValues((prev) => ({ ...prev, [id]: value }));
      fetch(`/api/fields`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: char, nameOfField: id, value }),
      }).catch(console.error);
    },
    [char],
  );

  // DM changes: set locally only (saving would write them back), flash them, mark other pages
  const onFields = useCallback(
    (changed) => {
      setValues((prev) => (prev ? { ...prev, ...changed } : prev));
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
    [view.pages],
  );
  const { notices, dismiss } = useLiveCharacter(char, { onFields, onReconnect: load });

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

  const setPages = (pages) => setDraft((d) => ({ ...d, pages }));
  const startLayout = () => {
    setTarget(null);
    setDraft({
      view: views.state.views.find((v) => v.id === saved.id),
      look: saved.look,
      base: saved.base,
      start: saved.pages,
      pages: saved.pages,
    });
  };
  const finishLayout = async () => {
    if (changed) {
      setSaving(true);
      const pages = pagesToStore(draft.base, draft.pages);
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
  const sheetPages = view.pages.filter((p) => p.type === "sheet");
  const isLastSheetPage = page && sheetPages.length && sheetPages[sheetPages.length - 1].id === page.id;
  const rowCount = page?.type === "sheet" ? Math.max(1, ...page.sections.map((s) => s.y + s.h)) : 1;
  const others = isLastSheetPage ? unplacedFields(values, view.pages) : [];

  const sectionProps = {
    values,
    editable,
    onSave,
    flash,
    charId: char,
    matchers: MATCHERS,
    onEntity: setEntity,
  };

  return (
    <div className="sheet-root" data-look={view.look}>
      {views.error && (
        <div role="alert" className={Styles.alert}>
          {views.error}{" "}
          <button type="button" aria-label="Zavřít" onClick={views.clearError}>
            ✕
          </button>
        </div>
      )}
      {draft ? (
        // nothing can be changed while saving: it would be lost when layout mode closes
        <div className={LayoutStyles.top} inert={saving}>
          <LayoutBar
            pages={view.pages}
            page={page}
            onPages={setPages}
            onOpen={openPage}
            onReset={() => setPages(cleanPages(DEFAULT_LAYOUTS[draft.base].pages))}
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
      {page && page.type === "sheet" ? (
        // a new look means new fonts and padding: remount, so long texts measure their height again
        <div
          key={view.look}
          className={Styles.page}
          data-grid
          inert={saving}
          style={draft ? { gridTemplateRows: `repeat(${rowCount}, minmax(1.5rem, auto))` } : undefined}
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
                    onMoveToPage={(id) => {
                      setPages(moveToPage(view.pages, s.key, id));
                      openPage(id);
                    }}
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
                gridColumn: `${target.x + 1} / span ${target.w}`,
                gridRow: `${target.y + 1} / span ${target.h}`,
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
        key={draft ? "layout" : "sheet"} // closes the menu when its entries change
        tools={[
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
      {entity && <Tooltip entity={entity} />}
      <DmToasts notices={notices} onDismiss={dismiss} />
    </div>
  );
}
