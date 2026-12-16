// What a condition means, in one line and in our own words; separately where the editions differ.

import { EXHAUSTION, exhaustionEffects } from "../state/conditions.js";

const FAILS = "Strength a Dexterity saving throwy selžou.";
const EASY = "Útoky na tebe mají Advantage.";
const CRIT = "Útoky na tebe mají Advantage a zásah do 5 ft je kritický.";

const BOTH = {
  Blinded: "Nevidíš: checky, které potřebují zrak, selžou. Útoky na tebe mají Advantage, tvoje Disadvantage.",
  Charmed: "Na toho, kdo tě okouzlil, nesmíš útočit ani mířit ničím škodlivým. V jednání s tebou má Advantage.",
  Deafened: "Neslyšíš: checky, které potřebují sluch, selžou.",
  Frightened: "Dokud vidíš zdroj strachu, máš Disadvantage na útoky a ability checky. Nesmíš se k němu přiblížit.",
  Poisoned: "Disadvantage na útoky a ability checky.",
  Prone: "Jen se plazíš, nebo vstaneš za půlku Speed. Disadvantage na útoky. Útoky na tebe mají do 5 ft Advantage, z větší dálky Disadvantage.",
  Restrained: "Speed 0. Útoky na tebe mají Advantage, tvoje Disadvantage. Disadvantage na Dexterity saving throwy.",
};
const NOTES = {
  2014: {
    ...BOTH,
    Grappled: "Speed 0. Končí, když je ten, kdo tě drží, Incapacitated, nebo když tě něco dostane z jeho dosahu.",
    Incapacitated: "Žádné akce, bonusové akce ani reakce. Koncentrace končí.",
    Invisible: "Bez magie nebo zvláštního smyslu tě není vidět. Útoky na tebe mají Disadvantage, tvoje Advantage.",
    Paralyzed: `Incapacitated, nehýbeš se a nemluvíš. ${FAILS} ${CRIT}`,
    Petrified: `Jsi z kamene: Incapacitated, nehýbeš se, nemluvíš a nevnímáš okolí. ${FAILS} ${EASY} Resistance na všechno zranění, jed a nemoci na tebe nepůsobí.`,
    Stunned: `Incapacitated, nehýbeš se a sotva mluvíš. ${FAILS} ${EASY}`,
    Unconscious: `Incapacitated, nehýbeš se, nemluvíš a nevnímáš okolí. Upustíš, co držíš, a jsi Prone. ${FAILS} ${CRIT}`,
  },
  2024: {
    ...BOTH,
    Grappled: "Speed 0. Disadvantage na útoky na kohokoli jiného, než kdo tě drží. Ten tě může táhnout s sebou.",
    Incapacitated: "Žádné akce, bonusové akce ani reakce. Koncentrace končí, nemluvíš a na iniciativu máš Disadvantage.",
    Invisible: "Advantage na iniciativu. Nepůsobí na tebe nic, co tě musí vidět. Útoky na tebe mají Disadvantage, tvoje Advantage, ale ne proti tomu, kdo tě vidí.",
    Paralyzed: `Incapacitated, Speed 0. ${FAILS} ${CRIT}`,
    Petrified: `Jsi z kamene: Incapacitated, Speed 0. ${FAILS} ${EASY} Resistance na všechno zranění, nemůžeš být Poisoned.`,
    Stunned: `Incapacitated. ${FAILS} ${EASY}`,
    Unconscious: `Incapacitated a Prone, Speed 0, nevnímáš okolí. Upustíš, co držíš. ${FAILS} ${CRIT}`,
  },
};
const LEVELS = {
  2014: "Šest úrovní, každá přidá další postih. Šestá je smrt.",
  2024: "Za každou úroveň −2 ke všem d20 testům a −5 ft Speed. Šestá je smrt.",
};

// null for a condition the rules don't know; `level` is of Exhaustion
export function summary(name, { old2014, level = 0 }) {
  const edition = old2014 ? 2014 : 2024;
  if (name === EXHAUSTION) return exhaustionEffects(level, old2014).join(" · ") || LEVELS[edition];
  return Object.hasOwn(NOTES[edition], name) ? NOTES[edition][name] : null;
}

const NO_TURN = new Set(["Incapacitated", "Paralyzed", "Petrified", "Stunned", "Unconscious"]);

// which condition takes each part of the turn away, null for none
export function taken(conditions) {
  const by = conditions.find((c) => NO_TURN.has(c.n))?.n ?? null;
  return { action: by, bonus: by, reaction: by };
}
