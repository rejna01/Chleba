import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import DND_Denik from "../dnd/DND_Denik.jsx";
import Trashed from "../players/Trashed.jsx";
import { ask, characterPath } from "../players/api.js";
import { MAYBE_GONE } from "../players/gone.js";
import Sheet from "./Sheet.jsx";
import { sheetChoice } from "./sheetChoice.js";

export default function SheetSwitch() {
  const { char } = useParams();
  const [params] = useSearchParams();
  const [trashed, setTrashed] = useState(null); // { id, name }
  // The sheet doesn't wait for this, and stays when it fails. Asked again whenever the character may have been
  // deleted or restored elsewhere: what is typed into a deleted one isn't stored.
  useEffect(() => {
    let current = true;
    const look = () =>
      ask("GET", characterPath(char)).then((r) => {
        if (current && r.ok) setTrashed(r.data.trashed ? { id: char, name: r.data.name } : null);
      });
    const visible = () => document.visibilityState === "visible" && look();
    look();
    window.addEventListener(MAYBE_GONE, look);
    document.addEventListener("visibilitychange", visible);
    return () => {
      current = false;
      window.removeEventListener(MAYBE_GONE, look);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [char]);
  if (trashed?.id === char) return <Trashed {...trashed} onRestored={() => setTrashed(null)} />;
  return sheetChoice(params) === "new" ? <Sheet key={char} /> : <DND_Denik key={char} />;
}
