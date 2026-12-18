import Panel from "../ui/Panel.jsx";
import { EmanationsControls } from "../emanations/EmanationsControls.jsx";
import { ConcentrationControls, ConditionsControls } from "./controls.jsx";

// The boxes' controls in a window, for views that don't have the boxes.
export default function StatePanel({ error, reminder, onClose, ...state }) {
  return (
    <Panel title="Conditions & Concentration" onClose={onClose}>
      {error}
      {reminder}
      <h3>Conditions</h3>
      <ConditionsControls {...state} />
      <h3>Concentration</h3>
      <ConcentrationControls {...state} />
      <h3>Emanations</h3>
      <EmanationsControls auras={state.auras} onState={state.onState} />
    </Panel>
  );
}
