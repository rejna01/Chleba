// Saves a change of the character's views on top of what is stored now. `update` is a pure
// function of the views.
import { readViews } from "./views.js";
import { saveCompared } from "./saveCompared.js";

export function saveViews({ update, ...rest }) {
  const change = (stored) => {
    const before = readViews(stored);
    const after = update(before);
    // nothing to change here, but another device may have changed it: the server checks
    return after === before ? stored : JSON.stringify(after);
  };
  return saveCompared({ field: "_layout", change, ...rest });
}
