// A section's frame and heading; how they look is up to the look's CSS.
export default function Frame({ title, variant = "box", children }) {
  return (
    <section className="sheet-frame" data-variant={variant}>
      {title ? <h3 className="sheet-heading">{title}</h3> : null}
      <div className="sheet-body">{children}</div>
    </section>
  );
}
