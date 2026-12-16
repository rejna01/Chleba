import Entries from "./Entries.jsx";
import RulesState from "./RulesState.jsx";
import { useFeatText } from "./useFeatText.js";

// The rules text of a feat that is open.
export default function FeatText({ feat }) {
  const { entries, state, retry } = useFeatText(feat, true);
  if (state === "ready") return <Entries entries={entries} />;
  if (state === "unknown") return <p className="sheet-feature-info">{feat.name} není v datech pravidel.</p>;
  return <RulesState rules={{ state, retry }} />;
}
