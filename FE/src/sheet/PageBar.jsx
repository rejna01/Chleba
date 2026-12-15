import Styles from "./Sheet.module.css";

// Tabs for the pages; hidden when there is only one. Marked tabs have a DM change not seen yet.
export default function PageBar({ pages, current, marked, onOpen }) {
  if (pages.length < 2) return null;
  return (
    <nav className={Styles.pageBar} aria-label="Pages">
      {pages.map((p) => (
        <button
          key={p.id}
          type="button"
          className={`sheet-tab ${Styles.tab} ${p.id === current ? Styles.current : ""}`}
          aria-current={p.id === current ? "page" : undefined}
          onClick={() => onOpen(p.id)}
        >
          {p.title || p.id}
          {marked.has(p.id) && <span className={Styles.dot} aria-label="DM change" />}
        </button>
      ))}
    </nav>
  );
}
