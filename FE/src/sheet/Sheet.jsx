import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import Styles from "./Sheet.module.css";
import "./looks/index.js";
import ViewsPanel from "./ViewsPanel.jsx";
import PageBar from "./PageBar.jsx";
import { SECTIONS, SECTION_KEYS } from "./sections/registry.js";
import { SECTION_COMPONENTS } from "./sections/index.js";
import { displayView } from "./views.js";
import { useViews } from "./useViews.js";
import { validatePages, readingOrder, resolvePage, pagesForFields, unplacedFields } from "./pages.js";
import { loadValues } from "./load.js";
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

  // a failed load shows an error, never an empty (and saveable) sheet
  const load = useCallback(() => {
    let current = true;
    loadValues(char).then((r) => {
      if (!current) return;
      setFailed(!r.ok);
      if (r.ok) setValues(r.values);
    });
    return () => {
      current = false;
    };
  }, [char]);
  useEffect(load, [load]);

  const onStored = useCallback((raw) => setValues((prev) => ({ ...prev, _layout: raw })), []);
  const views = useViews(char, values?._layout, onStored);
  const view = useMemo(() => {
    const shown = displayView(views.state);
    return { ...shown, pages: validatePages(shown.pages, SECTION_KEYS).pages };
  }, [views.state]);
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
      <PageBar pages={view.pages} current={page?.id} marked={marked} onOpen={openPage} />
      {page && page.type === "sheet" ? (
        // a new look means new fonts and padding: remount, so long texts measure their height again
        <div key={view.look} className={Styles.page}>
          {page.sections.length === 0 && <div className={Styles.empty}>This page is empty.</div>}
          {readingOrder(page.sections).map((s) => {
            const def = SECTIONS[s.key];
            const Component = SECTION_COMPONENTS[def.type];
            return (
              <div
                key={s.key}
                className={Styles.section}
                style={{ gridColumn: `${s.x + 1} / span ${s.w}`, gridRow: `${s.y + 1} / span ${s.h}` }}
              >
                <Component section={s.title ? { ...def, title: s.title } : def} {...sectionProps} />
              </div>
            );
          })}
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
          { label: "Vzhledy", icon: "🎨", onClick: () => setViewsOpen(true) },
          { label: "Starý deník", icon: "📜", onClick: () => switchTo("old") },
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
