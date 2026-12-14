import { useSearchParams } from "react-router-dom";

const KEY = "sheetChoice";

// Old picture sheet or the new sheet: ?sheet=new|old wins and is remembered in this browser.
export function useSheetChoice() {
  const [params] = useSearchParams();
  const asked = params.get("sheet");
  if (asked === "new" || asked === "old") {
    try {
      localStorage.setItem(KEY, asked);
    } catch {
      /* private mode: just don't remember */
    }
    return asked;
  }
  try {
    return localStorage.getItem(KEY) === "new" ? "new" : "old";
  } catch {
    return "old";
  }
}
