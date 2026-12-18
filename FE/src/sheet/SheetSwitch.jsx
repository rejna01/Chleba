import { useSearchParams } from "react-router-dom";
import DND_Denik from "../dnd/DND_Denik.jsx";
import Sheet from "./Sheet.jsx";
import { sheetChoice } from "./sheetChoice.js";

export default function SheetSwitch() {
  const [params] = useSearchParams();
  return sheetChoice(params) === "new" ? <Sheet /> : <DND_Denik />;
}
