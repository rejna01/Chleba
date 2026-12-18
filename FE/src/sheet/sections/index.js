// Section type -> component. The keys are exactly SECTION_TYPES.
import { SECTION_TYPES } from "./types.js";
import {
  LabelledSection,
  StatSection,
  LongtextSection,
  InspirationSection,
  PortraitSection,
  CoinsSection,
  AlliesSection,
} from "./basic.jsx";
import { HitPointsSection, HitDiceSection, DeathSavesSection, TrainingSection } from "./combat.jsx";
import { WeaponsSection } from "./weapons.jsx";
import { AttunementSection } from "./attunement.jsx";
import { AbilitySection, AbilityCompactSection } from "./ability.jsx";
import { CheckListSection, SpellLevelSection } from "./lists.jsx";
import { FeaturesSection } from "./features.jsx";
import { FeatsSection } from "./feats.jsx";
import { ResourcesSection } from "./resources.jsx";
import { CompanionsSection } from "./companions.jsx";
import { ConcentrationSection, ConditionsSection, EmanationsSection } from "./state.jsx";
import { WildShapeSection } from "./forms.jsx";
import { SpellSlotsSection, SpellsSection } from "./spells.jsx";

export const SECTION_COMPONENTS = {
  labelled: LabelledSection,
  stat: StatSection,
  longtext: LongtextSection,
  ability: AbilitySection,
  hitPoints: HitPointsSection,
  hitDice: HitDiceSection,
  deathSaves: DeathSavesSection,
  inspiration: InspirationSection,
  weapons: WeaponsSection,
  training: TrainingSection,
  spellSlots: SpellSlotsSection,
  spells: SpellsSection,
  portrait: PortraitSection,
  attunement: AttunementSection,
  coins: CoinsSection,
  abilityCompact: AbilityCompactSection,
  checkList: CheckListSection,
  allies: AlliesSection,
  spellLevel: SpellLevelSection,
  features: FeaturesSection,
  feats: FeatsSection,
  resources: ResourcesSection,
  companions: CompanionsSection,
  conditions: ConditionsSection,
  concentration: ConcentrationSection,
  emanations: EmanationsSection,
  wildShape: WildShapeSection,
};

if (import.meta.env?.DEV) {
  const keys = Object.keys(SECTION_COMPONENTS).sort().join();
  if (keys !== [...SECTION_TYPES].sort().join()) console.error("SECTION_COMPONENTS != SECTION_TYPES");
}
