// A section's frame and heading; how they look is up to the look's CSS.
// `corner` is a small button in its top right corner.
// `fill` is for boxes holding a few numbers: the content is centred in the box.
const CONTROLS = "input, textarea, button, label, a, select, .sheet-display, .sheet-check";

// A click anywhere in a box with one text goes to that text, not only a click on the text itself.
function focusText(e) {
  if (e.target.closest(CONTROLS) || !window.getSelection().isCollapsed) return;
  const texts = e.currentTarget.querySelectorAll(".sheet-textarea");
  const fields = texts.length ? texts : e.currentTarget.querySelectorAll(".sheet-input");
  if (fields.length === 1) fields[0].focus();
}

export default function Frame({ title, variant = "box", fill = false, corner, children }) {
  return (
    <section className={fill ? "sheet-frame sheet-fill" : "sheet-frame"} data-variant={variant} onClick={focusText}>
      {title ? <h3 className="sheet-heading">{title}</h3> : null}
      {corner}
      <div className="sheet-body">{children}</div>
    </section>
  );
}
