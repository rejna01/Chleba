// The character of an open sheet may be in the trash by now: SheetSwitch looks when it hears this.
export const MAYBE_GONE = "character-maybe-gone";
export const maybeGone = () => window.dispatchEvent(new Event(MAYBE_GONE));

// for the answer of every save: 410 means nothing more is stored
export function checkGone(res) {
  if (res.status === 410) maybeGone();
  return res;
}
