import Frame from "./ui/Frame.jsx";
import Portrait from "./fields/Portrait.jsx";
import { Text, Labelled } from "./sections/parts.jsx";
import { fieldType } from "./catalogue.js";

// Filled fields the current layout doesn't place anywhere (e.g. 2014-only fields while the
// sheet shows the 2024 layout), so no data is hidden.
export default function OtherFields({ ids, ...p }) {
  if (!ids.length) return null;
  const props = { ...p, section: { props: {} } };
  return (
    <Frame title="Other fields">
      {ids.map((id) => (
        <Labelled key={id} p={props} id={id}>
          {fieldType(id) === "img" ? (
            <Portrait id={id} value={p.values[id]} editable={p.editable} charId={p.charId} />
          ) : (
            <Text p={props} id={id} tooltips />
          )}
        </Labelled>
      ))}
    </Frame>
  );
}
