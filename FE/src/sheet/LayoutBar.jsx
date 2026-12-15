import { useState } from "react";
import Styles from "./Layout.module.css";
import {
  addPage,
  canDeletePage,
  deletePage,
  hiddenSections,
  mergePages,
  movePage,
  pageTitle,
  renamePage,
  showSection,
} from "./editPages.js";

function PageTitle({ page, onRename }) {
  const [text, setText] = useState(pageTitle(page));
  return (
    <input
      aria-label="Název stránky"
      title="Název stránky"
      value={text}
      maxLength={40}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        if (!text.trim()) setText(pageTitle(page));
        else if (text !== pageTitle(page)) onRename(text);
      }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

// Layout mode's tools: the open page, the hidden boxes, and done / cancel.
export default function LayoutBar({ pages, page, onPages, onOpen, onReset, onDone, onCancel, changed, saving, moved }) {
  const [open, setOpen] = useState(null); // "hidden" | "delete" | "cancel"
  const toggle = (what) => setOpen(open === what ? null : what);
  const hidden = hiddenSections(pages);
  const missing = hidden.filter((h) => !h.covered);
  const covered = hidden.filter((h) => h.covered);
  const at = pages.findIndex((p) => p.id === page.id);
  const isSheet = page.type === "sheet";

  const list = (items) => (
    <div className={Styles.row}>
      {items.map((h) => (
        <button key={h.key} type="button" onClick={() => onPages(showSection(pages, page.id, h.key))}>
          + {h.title}
        </button>
      ))}
    </div>
  );

  return (
    <div className={Styles.bar} role="region" aria-label="Úprava rozložení">
      <div className={Styles.row}>
        <PageTitle
          key={`${page.id}:${pageTitle(page)}`}
          page={page}
          onRename={(title) => onPages(renamePage(pages, page.id, title))}
        />
        <button
          type="button"
          title="Posunout stránku doleva"
          aria-label="Posunout stránku doleva"
          disabled={at < 1}
          onClick={() => onPages(movePage(pages, page.id, -1))}
        >
          ◀
        </button>
        <button
          type="button"
          title="Posunout stránku doprava"
          aria-label="Posunout stránku doprava"
          disabled={at >= pages.length - 1}
          onClick={() => onPages(movePage(pages, page.id, 1))}
        >
          ▶
        </button>
        <button
          type="button"
          onClick={() => {
            const next = addPage(pages, "Nová stránka");
            onPages(next);
            onOpen(next[next.length - 1].id);
          }}
        >
          + Stránka
        </button>
        <button type="button" disabled={!canDeletePage(pages, page.id)} onClick={() => toggle("delete")}>
          Smazat stránku
        </button>
        <button
          type="button"
          disabled={pages.filter((p) => p.type === "sheet").length < 2}
          onClick={() => onPages(mergePages(pages))}
        >
          Sloučit do jedné
        </button>
        <button type="button" aria-expanded={open === "hidden"} onClick={() => toggle("hidden")}>
          Skryté části ({missing.length})
        </button>
        <button type="button" onClick={onReset}>
          Výchozí rozložení
        </button>
        <span className={Styles.space} role="status">
          {moved?.page && `${moved.title} → ${pageTitle(moved.page)}`}
        </span>
        <button type="button" disabled={saving} onClick={() => (changed ? toggle("cancel") : onCancel())}>
          Zrušit změny
        </button>
        <button type="button" className={Styles.main} disabled={saving} onClick={onDone}>
          {saving ? "Ukládám…" : "Hotovo"}
        </button>
      </div>

      {open === "delete" && canDeletePage(pages, page.id) && (
        <div className={Styles.row}>
          <span>Smazat stránku „{pageTitle(page)}“? Její části najdeš ve skrytých, hodnoty zůstanou.</span>
          <button
            type="button"
            onClick={() => {
              onPages(deletePage(pages, page.id));
              setOpen(null);
            }}
          >
            Smazat
          </button>
          <button type="button" onClick={() => setOpen(null)}>
            Nechat
          </button>
        </div>
      )}
      {open === "cancel" && (
        <div className={Styles.row}>
          <span>Opravdu zahodit změny rozložení?</span>
          <button type="button" onClick={onCancel}>
            Zahodit
          </button>
          <button type="button" onClick={() => setOpen(null)}>
            Pokračovat v úpravách
          </button>
        </div>
      )}
      {open === "hidden" && (
        <div className={Styles.hidden}>
          {!isSheet && <p>Na tuto stránku části přidat nejde.</p>}
          {isSheet && missing.length === 0 && <p>Nic nechybí, všechno už na deníku je.</p>}
          {isSheet && list(missing)}
          {isSheet && covered.length > 0 && (
            <details>
              <summary>Jiné podoby toho, co už na deníku je ({covered.length})</summary>
              {list(covered)}
            </details>
          )}
        </div>
      )}
      <p className={Styles.narrow}>Části jdou přesouvat jen na širší obrazovce.</p>
    </div>
  );
}
