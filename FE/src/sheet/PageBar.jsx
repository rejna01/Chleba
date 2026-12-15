import { pageTitle } from "./editPages.js";
import Styles from "./Sheet.module.css";

// Tabs for the pages; hidden when there is only one, except in layout mode (`always`).
// Marked tabs have a DM change not seen yet; `target` is the tab a box would be dropped on.
export default function PageBar({ pages, current, marked, onOpen, always = false, target }) {
  if (pages.length < 2 && !always) return null;
  return (
    <nav className={Styles.pageBar} aria-label="Pages">
      {pages.map((p) => (
        <button
          key={p.id}
          type="button"
          data-page-id={p.id}
          data-target={p.id === target || undefined}
          className={`sheet-tab ${Styles.tab} ${p.id === current ? Styles.current : ""}`}
          aria-current={p.id === current ? "page" : undefined}
          onClick={() => onOpen(p.id)}
        >
          {pageTitle(p)}
          {marked.has(p.id) && <span className={Styles.dot} aria-label="DM change" />}
        </button>
      ))}
    </nav>
  );
}
