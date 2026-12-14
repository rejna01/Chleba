// A plain shield outline (our own drawing) behind the armor class.
export default function Shield({ children }) {
  return (
    <div className="sheet-shield">
      <svg viewBox="0 0 100 120" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
        <path d="M50 4 L94 18 L90 64 C86 92 68 108 50 116 C32 108 14 92 10 64 L6 18 Z" />
      </svg>
      <div className="sheet-shield-content">{children}</div>
    </div>
  );
}
