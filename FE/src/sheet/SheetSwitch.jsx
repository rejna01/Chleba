import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import DND_Denik from "../dnd/DND_Denik.jsx";
import Trashed from "../players/Trashed.jsx";
import { ask, characterPath } from "../players/api.js";
import Sheet from "./Sheet.jsx";
import { sheetChoice } from "./sheetChoice.js";

export default function SheetSwitch() {
  const { char } = useParams();
  const [params] = useSearchParams();
  const [trashed, setTrashed] = useState(null); // { id, name }
  // the sheet doesn't wait for this, and stays when it fails
  useEffect(() => {
    let current = true;
    ask("GET", characterPath(char)).then((r) => current && setTrashed(r.ok && r.data.trashed ? { id: char, name: r.data.name } : null));
    return () => {
      current = false;
    };
  }, [char]);
  if (trashed?.id === char) return <Trashed {...trashed} onRestored={() => setTrashed(null)} />;
  return sheetChoice(params) === "new" ? <Sheet key={char} /> : <DND_Denik key={char} />;
}
