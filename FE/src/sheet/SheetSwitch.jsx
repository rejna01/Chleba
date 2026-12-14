import DND_Denik from "../dnd/DND_Denik.jsx";
import Sheet from "./Sheet.jsx";
import { useSheetChoice } from "./useSheetChoice.js";

export default function SheetSwitch() {
  return useSheetChoice() === "new" ? <Sheet /> : <DND_Denik />;
}
