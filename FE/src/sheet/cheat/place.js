// Where the floating window is. `screen` is { w, h } of the browser window.

const LEAST = { w: 280, h: 200 };
const between = (n, least, most) => Math.max(least, Math.min(n, most));

// the whole window on the screen, so its header can always be reached
export function fit({ x, y, w, h }, screen) {
  const size = { w: between(w, LEAST.w, Math.max(LEAST.w, screen.w)), h: between(h, LEAST.h, Math.max(LEAST.h, screen.h)) };
  return { x: between(x, 0, Math.max(0, screen.w - size.w)), y: between(y, 0, Math.max(0, screen.h - size.h)), ...size };
}

// on the right, beside the button of the menu; `shift` px further left
export const startPlace = (screen, shift = 0) => fit({ x: screen.w - 470 - shift, y: 70, w: 370, h: 560 }, screen);

export function readPlace(text) {
  try {
    const { x, y, w, h } = JSON.parse(text);
    return [x, y, w, h].every(Number.isFinite) ? { x, y, w, h } : null;
  } catch {
    return null;
  }
}
