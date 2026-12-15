// A section's frame and heading; how they look is up to the look's CSS.
// `fill` is for boxes holding a few numbers: the content is centred in the box.
export default function Frame({ title, variant = "box", fill = false, children }) {
  return (
    <section className={fill ? "sheet-frame sheet-fill" : "sheet-frame"} data-variant={variant}>
      {title ? <h3 className="sheet-heading">{title}</h3> : null}
      <div className="sheet-body">{children}</div>
    </section>
  );
}
