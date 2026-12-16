# Automatic fields, part 1: class, features, feats, level up, companions — design

Builds on the new sheet (`2026-12-14-sheet-looks-and-layouts-design.md`). Lines marked
**(my call)** were not discussed with the user and are open to change.

## Intent

The friend's diary (`dnd-web`) fills in class features, counts resources and shows Zeevian's drake,
but its data is written by hand: 12 classes, 4 subclasses, 1 companion. Our players use many more
(Hollow Warden, Order of Scribes, Chronurgy, Armorer, Mystic Arts, ...). The user wants the same
kind of automatic boxes, filled from the 5e datasets, so they work for **any creature and every
subclass**, plus a **level up button** and a **feats list**.

## Goals

- Each player ticks the books their character uses; every list offers only those.
- Pick a class and subclass from the dataset; features up to the character's level appear with text.
- A feats list: add from a search, read the text, count limited uses.
- Spell slot totals and class resources (Rages, Focus Points, ...) known from class and level.
- A Level up button that shows every change first and can be undone.
- Companions: any creature from the dataset with its own HP; Zeevian's drake grows with him.

## Non-goals (later parts)

Wild Shape form list, Short/Long Rest buttons, item charges, attunement checker, chat with the DM,
weapons, auras, notes. Changes to the old picture sheet. Companions on the DM Screen. Building a
new character from nothing.

## Anti-goals (failure even if it "works")

- Anything a player typed is changed without them confirming it.
- `equipment` written by anything but the player.
- The old sheet or the DM Screen showing a wrong class, level or HP because of the new boxes.
- A sheet that doesn't open because the dataset is missing or a name isn't found.
- Rules text from the books committed to GitHub by this work.

## The rule for automatic values

1. An empty field shows the calculated value in a lighter colour. It isn't stored.
2. A field the player filled always shows the player's value. If the calculated value differs, a
   small "↻ 4" beside it offers the calculated one; clicking stores it.
3. Only a click stores anything: the ↻, the first use of a slot, or a confirmed level up.

"Dopočítat" stays as it is.

## Approaches

How the dataset gets to the sheet (the dataset itself, 5etools, was the user's choice):

- **A. The server keeps it and sends each sheet only what it needs. Chosen.** Class files are
  2.3 MB and creatures 12 MB; a sheet needs one class and a few creatures.
- B. Put the files in `FE/public` like `items.json`. Simplest, but every phone would download
  megabytes, and more book text would go to GitHub.
- C. Fetch from 5etools while playing. Nothing to store, but the sheet would depend on someone
  else's site and its changes during a session.

## Dataset

- `BE_dnd/rules/fetch.js` downloads `data/class/*`, `data/bestiary/*`,
  `data/optionalfeatures.json`, `data/feats.json`, `data/books.json` and `data/adventures.json` from the
  `5etools-mirror-3/5etools-src` repository at **one fixed commit** written in the script, so the
  data changes only when we decide. It writes prepared JSON to `RULES_DIR` (on the server
  `/data/rules`, in the existing data volume; locally `BE_dnd/data/rules`, which is added to `.gitignore`).
- It is run by hand, once per server and after changing the commit. Each download needs the user's
  go-ahead.
- Preparing the data:
  - resolve `_copy` entries (152 subclasses, 76 subclass features and 1146 creatures are copies of
    another entry with changes);
  - **keep the book of every feature.** Some books add features to another book's class (World of
    Warcraft adds "Pet Specialization" to Ranger 6). Those show only if that book is ticked;
  - join subclass features to subclasses, and drop pictures, fluff and unused fields.
- The new boxes take feats from this dataset. The existing `FE/public/feats.json` is older and lacks
  the newest books; it keeps serving the old tooltips.

API, read-only, `BE_dnd/routes/rules.js`:

| Request | Answer |
|---|---|
| `GET /api/rules/index` | books (code, name, year, group, what they contain); classes and subclasses (name, book, edition); feats (name, book, category); creatures (name, book, type, CR) |
| `GET /api/rules/class?name=&source=&sub=&subSource=` | one class and subclass: features with text; hit die and table from step 4 on |
| `GET /api/rules/feat?name=&source=` | one feat with its text |
| `GET /api/rules/creature?name=&source=` | one statblock |

Without `RULES_DIR` these answer 404. The new boxes then say "Data pravidel nejsou nahraná", and
everything else works as today.

## Stored data

New hidden fields, stored like the others and saved with `PUT /api/fields`. They are added to the
list of allowed names in `BE_dnd/sheet/catalogue.js`. Separate fields, so two devices changing
different things don't overwrite each other.

| Field | Content |
|---|---|
| `_books` | codes of the ticked books, `["XPHB", "FTD", ...]`; missing = the default below |
| `_classes` | `[{ name, source, sub, subSource, level }]` |
| `_choices` | `{ "<class>:<level>:<feature>": "text" }`, e.g. a fighting style; a subclass feature ends with " (subclass)". Saved like `_layout`, over the text it was based on |
| `_feats` | `[{ id, name, source, level, note }]`; no `source` = the player's own feat |
| `_used` | `{ "<resource id>": number used }` |
| `_counters` | `[{ id, name, max, rest }]`, the player's own counters |
| `_companions` | `[{ id, name, source, label, hp, tempHp, choice, own }]`; `own` = a hand-typed statblock |
| `_levelUps` | the last 5 level ups: `{ at, class, changes: { field: [before, after] } }` |

A value that can't be read as JSON is treated as empty and is left stored until the player changes
that box.

### Class text stays the truth

The old sheet and the DM Screen read `classAndLevel`, so it stays correct:

- The picker and the level up write it: one class "Ranger 10", several "Paladin 1 / Warlock 2".
  `subclass` gets the subclass name; for several classes, the names joined with " / ".
- If the text is edited elsewhere and still names the same classes, levels follow the text.
- If it names something else, `_classes` is ignored and the features box asks the player to pick.
- A character with no `_classes` whose text names exactly one known class (Zeevian's "Ranger & 10")
  gets a suggestion "Ranger 10 · Drakewarden?" to confirm. Nothing is guessed silently.

## The boxes

Box titles and game terms are English, buttons and messages Czech, as on the sheet today. All boxes
respect "Zakázat editaci".

### Books ("Knihy")

A window opened from the tools menu and from every search ("Knihy: 24 vybráno"). It sets which books
this character's classes, subclasses, feats and creatures come from.

- 119 books contain something, but only 28 have classes, subclasses or feats. So there are two
  groups: those 28 first, the creature-only ones folded under "Jen příšery". Each line has the full
  name, year and contents ("Tasha's Cauldron of Everything · 2020 · 30 podtříd, 15 featů").
- A search field, "Vše" and "Nic" for each group, and "Výchozí".
- **Default (my call):** core rules, supplements and settings ticked; World of Warcraft, Plane Shift,
  Unearthed Arcana and books the dataset has no full name for unticked.
- The choice belongs to the character and is saved with it, so it's the same on every device.
- **Unticking never removes anything.** A class, feat or companion already picked stays and works,
  marked with its book; only the searches and the extra features from that book change.
- If a search finds nothing, it says how many results are in unticked books, with a link to the list.
- A book that appears after a later data update starts unticked for characters with their own choice.

### 1. Class and subclass picker

A small "Vybrat" button by Class opens a window: search for the class, then the subclass, set the
level, add another class. Entries show the book and 2014/2024. If both editions exist, 2024 comes
first **(my call**: the spell data is 2024 only**)**. Homebrew: the boxes still take any text; the
features box then stays manual.

### 2. Class Features (automatic)

Features grouped by level, class and subclass together, each a line that opens its text. Levels
above the character's are hidden, with "Ukázat další levely" to look ahead. Features with a choice
have a short field for what was picked. The existing Class Features text box and its contents stay.

### 3. Feats list

- One line per feat; click to read. Remove asks first.
- "+ Feat" searches the feats of the ticked books by name, with category and book. Prerequisites are shown and an
  unmet one gives a warning, never a block. Own feats can be typed.
- It finds feat names in Features & Traits, Additional Features & Traits and Feats and offers them
  ("Našel jsem v textu: Lucky, Sharpshooter"). Those texts are only read.

### 4. Spell slots and resources

- **Slots:** totals from the class table into the existing `spellLevelNTotal` fields, by the rule
  above. Several casting classes: the combined multiclass table, with the rounding of the edition.
  A single Warlock's pact slots go to the fields of their spell level; with other casting classes
  they are a resource in the Resources box.
- **Resources box:** boxes to tick (a number field above 10), name and which rest restores it.
  Three sources:
  1. the class table (Rages, Second Wind, Channel Divinity, Focus Points, Sorcery Points, ...);
  2. a small hand-written file, `BE_dnd/rules/resources.json`, for uses the table lacks (Bardic
     Inspiration, Lay on Hands, Action Surge, ...) and for which rest restores each;
  3. common wordings in subclass features and feats. A test on the dataset recognised 233 of the
     320 subclass features that mention a rest. These are marked "z textu" and can be corrected or
     hidden.
- "+ Počítadlo" adds the player's own counter. Uses are reset by hand until the rest buttons come.

### 5. Level up

A "Level up" button by Level; active once a class is picked. The window lists every change, old →
new, each with a tick box; nothing is stored before "Level up":

- which class goes up, if there are several, or "+ jiná třída";
- **HP:** average (half the hit die + 1 + Con, at least 1) or the player's roll. Tough and Dwarf are
  added. The number can be edited. Max and current HP rise by the same amount. If max HP is empty,
  the line is unticked;
- Hit Dice: players write them freely ("9/9", "0/9", "9d8", and "1d8" meaning only the die). A total
  goes up only where it equals the old level ("0/9" → "1/10", "9d8" → "10d8"); a lone "1d8" above
  level 1 stays. Anything else, such as "1d10+2d8", is shown as it is, with the line unticked;
- proficiency bonus; a change also recalculates the saves and skills whose
  stored value matched the old calculation, and lists them;
- spell slot totals and resources that changed; new features with their text;
- choices: subclass at its level; feat or ability scores (+2, or +1 and +1, at most 20) at feat
  levels. A higher Con modifier adds HP for every level, as its own line. Choices can be left for
  later; the features box then shows a reminder.

All changes are saved together by a new `PUT /api/fields/many`, in one database transaction: either
all or none. It accepts the same field names as `PUT /api/fields`.

**Undo:** "Vrátit level up" takes back the last one. A field changed since then keeps its current
value, and the window says which ones.

At level 20 the button is inactive.

### 6. Companions

- "+ Společník" searches the creatures of the ticked books by name, type and CR. Creatures the character's class or
  subclass brings come first, then the usual familiars.
- A box shows one companion's statblock at a time with its own name, HP −/+ and temp HP; several
  companions are tabs in it. Text folds so the box stays small.
- **Values that depend on the character** are calculated: "14 + PB", "5 + five times your ranger
  level", "+1 + PB", spell attack and save DC; for summoning spells the player sets the spell level.
  An unknown wording is shown as written, with a field to type the number. Never a wrong guess.
- **Growth written only in class text** is in a small hand-written file, `BE_dnd/rules/growth.json`.
  It starts with the Drake Companion: Medium, flying and +1d6 at 7, Large and 2d6 at 15, and the
  element picked by the player. The friend's drake (`dnd-web`, `drakeBlock`) is the check.
- "Vlastní" creates an empty statblock to type by hand.

## Where the boxes appear

- **Deník:** Class Features and Feats list on Features; Resources and Companions on Combat.
- **PHB 2014 and 2024:** a new last page, "Automatic", so the printed pages keep their look
  **(my call)**.
- Views the player already rearranged don't change. The new boxes are offered in layout mode among
  the boxes that aren't placed.

## Delivery

Each step is tested, shown and, after the user's yes, deployed by itself:

1. Dataset script, rules API, book list, class and subclass picker
2. Class Features
3. Feats list
4. Slots and resources
5. Level up with undo
6. Companions, the drake first

## Testing

- Unit tests on a small hand-made dataset: copies, features from other books, ticked and
  unticked books, class text ↔ `_classes`,
  slots for one and several classes, resource wordings, HP, level up and undo, companion formulas.
- A check run against the real dataset (not part of `npm test`): every class and subclass loads at
  levels 1–20, and it lists every companion wording that can't be calculated.
- The players' real class texts, as in `classLevel.test.js`.
- Existing tests, the DM Screen and the old sheet keep passing.
- In the browser: Zeevian (Drakewarden), Keryth (Circle of the Stars), Shade (Assassin), one
  multiclass character and one homebrew one; desktop, tablet and phone width; with the dataset missing.

## Left to the builder

File layout inside `FE/src/sheet`, exact looks in the three styles (following the existing boxes),
search details, and the wording patterns beyond the examples.
