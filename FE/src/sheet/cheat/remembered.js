// What this device remembers about the window; storage can be off or full.

export function remembered(key) {
  try {
    return localStorage.getItem(`cheatSheet.${key}`);
  } catch {
    return null;
  }
}

export function remember(key, text) {
  try {
    localStorage.setItem(`cheatSheet.${key}`, text);
  } catch {
    // it only won't be remembered
  }
}
