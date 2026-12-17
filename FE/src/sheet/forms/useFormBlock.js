import { useCreature } from "../rules/useCreatures.js";
import { formStatblock } from "./formStatblock.js";

// The statblock of the form the druid is in; `state` as in useCreature.
export function useFormBlock({ form, values, druid }) {
  const beast = form?.kind === "beast" ? form : null;
  const { creature, state, retry } = useCreature(beast);
  return { statblock: beast && creature ? formStatblock(creature, { values, druid }) : null, state, retry };
}
