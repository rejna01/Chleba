# Character sheet: three looks, changeable layouts — design

Phase 2 of the journal remake (phase 1, the DM Screen connection, is done:
`2026-12-14-dm-screen-connection-design.md`). This design covers the sheet only.
Pages are variable (one long page, one per section, or anything between) and typed, so later
page types (notes, messages, the log) fit in; those other page types are separate, later designs.

## Intent

Today the sheet is a picture of the printed PHB 2014 sheet (`FE/src/assets/DnD-background.png`)
with 333 inputs placed on it by coordinates (`FE/public/fields.json`, drawn inside one SVG in
`FE/src/dnd/DND_Denik.jsx`). It only scales, fields can't grow or move, it is unusable on a phone,
and adding a field means finding free space on the picture.

The players want:

- the sheet to **look like the printed PHB 2014 or PHB 2024 sheet**, or like the friend's diary
  (`dnd-web`), and pick which;
- to **move parts of the sheet around** and keep their arrangement;
- to **split the sheet into as many pages as they like** — one long page, one page per section, or
  anything between — with room for other kinds of pages later (notes, messages);
- everything that works today to keep working: saving, live updates, DM toasts, the DM Screen
  link, tooltips, "Dopočítat", the edit lock, the portrait.

## The idea

Two independent choices:

- **Look** — how every field and section is drawn: colours, fonts, frame shapes, checkbox shape.
  Three looks: **PHB 2014**, **PHB 2024**, **Diary** (the friend's cream-and-gold, with dark mode).
- **Layout** — which sections exist, where they sit and how big they are. Three default layouts:
  **PHB 2014**, **PHB 2024**, **Cards** (diary-like). A player can rearrange a default; the
  rearranged version is saved with the character.

Any look works with any layout. Each default layout opens in its matching look.

A **view** = one look + one layout, saved **with the character** (so it's the same on every device
and the DM sees the sheet as the player arranged it). A character keeps **several named views** and
switches between them; changing or switching a view never throws another one away, and every view
keeps a history of its earlier versions to go back to.

## Goals

- The PHB 2014 look + layout is recognisably the 2014 printed sheet; the same for 2024.
  Reference sheets: `C:\Users\rejna\Downloads\phb_2014.pdf` (3 pages) and
  `C:\Users\rejna\Downloads\phb_2024.pdf` (2 pages). They are Wizards of the Coast's sheets and
  are not committed to the repo.
- One set of field components, drawn in three looks. A fix or feature lands once.
- Usable on a phone: below a width breakpoint, sections stack in one column in layout order.
- Existing characters open in the new sheet with all their data, no migration step.
- The DM Screen link and DM toasts work unchanged.

## Non-goals

- Page types other than `"sheet"`: notes, messages, the log (later designs; the layout format
  already leaves room for them).
- Printing / PDF export (a print stylesheet may come later).
- Per-field free positioning at pixel level (see Approaches).
- Rules automation beyond what "Dopočítat" does today.

## Anti-goals (failure even if it "works")

- Any existing character value lost, renamed or no longer shown.
- The DM Screen showing different data than before.
- Copying Wizards of the Coast artwork: the D&D logo, the dragon, the ampersand logo, the
  illustrations on 2024 page 2. Frames are drawn by us in the same style; no traced or embedded art.
- A look that only works in its own layout.

## Constraints

- Frontend: React 19 + Vite 7 in `FE/`. Backend: Express 5 + better-sqlite3 in `BE_dnd/`,
  values stored as rows `fields(entity_id, field_name, value)`, saved via `PUT /api/fields`.
- Field names are the contract with the database and with the DM Screen adapter
  (`BE_dnd/adapter/toDoc.js` reads e.g. `race`, `inspiration`, `cantrips1..8`,
  `spellLevel{L}Spells{i}`, `weaponName{i}`, `weaponAttackBonus{i}`, `weaponDamage{i}`, hp fields,
  ability scores, `_inventory`, `equipment`). **No existing field name changes meaning.**
- `equipment` is never written by anything but the player (phase 1 rule); `_inventory` stays hidden.
- Names starting with `_` are hidden data, never shown as a field.
- Fonts must be free to self-host (OFL or similar), bundled in `FE/src/assets/fonts/`.
- Tests run with `npm test` (`node --test BE_dnd/test/ FE/src/dnd/live/`); new pure logic gets
  node tests next to it and the test glob is extended to include it.

## Approaches considered

1. **Three fixed sheets** (the first plan): three hand-built pages, each with its own fields.
   Closest to print, but every field exists three times and nothing can move. Rejected: it fights
   the "movable" goal and triples maintenance.
2. **Keep the picture for 2014, build components for the rest.** Least work now, but two rendering
   systems forever, and the 2014 sheet still can't move or reflow. Rejected.
3. **Looks × layouts on a section grid** (chosen by the user): one field component set, a look is
   a theme, a layout is a list of sections on a grid.

Within 3, the layout unit:

- *Free x/y per field* (like today minus the picture): most flexible, but breaks on phones and
  makes the editor fiddly. Rejected.
- **Sections on a 12-column grid** (my call): a section is a meaningful block (an ability box,
  the skills list, the HP block, the spell table). Layouts place and size sections; fields inside a
  section flow by the section's own rules. Moving = dragging sections, resizing = dragging a corner.
  On narrow screens the grid collapses to one column in reading order.

## Design

### Backend: which field names are accepted (my calls)

Today `BE_dnd/routes/fields.js` only accepts and returns names listed in
`BE_dnd/layouts/characterSheet.json` (334 ids; `PUT` returns 400 for anything else, `GET` returns
the layout with values). The backend changes so the new sheet can save new names:

- The catalogue (below) becomes the whitelist. It lives in one shared JSON file at the repo root
  (`shared/sheetCatalogue.json`), read by the backend and imported by the frontend; the Dockerfile
  copies it into both build stages.
- Numbered list slots are accepted by pattern, so "add row" has no fixed limit:
  `^(weaponName|weaponAttackBonus|weaponDamage|weaponNotes)\d+$`, and for cantrip and spell rows
  `^(cantrips\d+|spellLevel[1-9]Spells\d+)(Prepared|CastingTime|Range|Concentration|Ritual|Material|Notes)?$`
  (exact regexes in the part-1 plan).
- `_layout` is accepted. Other `_` names (`_inventory`, `_dm`) stay backend-only, as today.
- New `GET /api/fields/:id/values` returns `{ name: value }` for every stored whitelisted name plus
  `_layout`. The old `GET /api/fields/:id` keeps its exact shape for the old picture sheet until it
  is removed.
- Backend tests cover: an accepted new name, an accepted slot pattern, a rejected unknown name, a
  rejected `_inventory` write, and the new `GET` returning `_layout` but not `_inventory`.

### Field catalogue

The catalogue lists every field id the sheet knows: its type (`text`, `longtext`, `number`,
`check3`, `check`, `diamond-count`, `img`), label key, and which sections use it. It is the union of
both editions:

- **All current ids from `BE_dnd/layouts/characterSheet.json`**, unchanged. That file, not
  `FE/public/fields.json`, is the source: it also has `characterName` (read by the DM adapter and
  the character list) and types `appearance` and `alliesAndOrganizationsSymbol` as `img` (the
  portraits). Unchanged names include the misspellings `proeficiencyBonus`,
  `aligment`, `attacsAndSpellcasting`, `spellLevel7total`, `spellLevel9total`, and type `numebr`
  treated as `number`).
- **Shared meaning reused, not duplicated:** species = `race`, heroic inspiration = `inspiration`,
  character name = the current name field, coins `cp sp ep gp pp`, death saves, hit dice.
- **New 2024 ids** (added, my call on exact names): `level`, `subclass`, `size`, `speciesTraits`,
  `feats`, `classFeatures`, `armorTrainingLight|Medium|Heavy|Shields`, `weaponProficiencies`,
  `toolProficiencies`, `weaponNotes{i}`, `attunement1..3`, `languages`,
  per spell row `…CastingTime`, `…Range`, `…Concentration`, `…Ritual`, `…Material`, `…Notes`.
- 2014-only ids (`personalityTraits`, `ideals`, `bonds`, `flaws`, …) stay; the 2024 layout simply
  doesn't place them, and the Cards layout places everything.

A test asserts every id in `characterSheet.json` appears in the catalogue and in the PHB 2014
layout, so no existing value can become invisible.

**Names:** the name banner shows `characterName`. `characterName2` (the name on printed page 2)
stays as its own field in the 2014 layout's details section, as on paper.

**Stored values of checks** (unchanged formats, so old data and the DM adapter keep working):

- `check3` — proficiency marks on saves and skills: `"0.0"` none, `"1.0"` proficient, `"2.0"`
  expertise (click toggles 1, double-click toggles 2, as `RadioCheckbox.jsx` does now). Every look
  draws three states: empty, filled, and double (2014: circle with an outer ring; 2024: diamond with
  an inner diamond; Diary: its own filled/double mark).
- `check` — plain on/off for new boolean fields, death saves and `…Prepared`: on writes `"1.0"`,
  off writes `"0.0"` (the format the old sheet and the DM adapter already write).
- `inspiration` becomes a `check`: shown ticked for any non-empty value other than `"0"`/`"0.0"`
  (old free text counts as ticked, matching the DM adapter's "non-empty = inspired"); unticking
  writes `""`.
- `diamond-count` — spell slots: `spellLevel{L}Expended` stores a whole number as text; the number of
  diamonds is `spellLevel{L}Total` (`spellLevel7total`/`spellLevel9total` for 7 and 9). If either
  holds something that isn't a whole number, the section shows plain inputs instead of diamonds.

**Lists** (weapons, cantrips, spells per level) keep the numbered-slot field names. A list section
shows the used slots plus empty ones up to its default count, and an "add row" button continues the
numbering (`weaponName4`, …). The DM adapter keeps reading the slots it reads today.

**Classes/levels:** `classAndLevel` stays the source of truth for 2014; the 2024 layout shows
`classAndLevel` as "Class" plus the new `level` and `subclass`. No parsing or syncing between them
(my call; avoids touching what the DM adapter reads).

### Sections

A section component renders a group of fields in a fixed internal arrangement and accepts a look.
Starting set (from the two printed sheets): header/name banner, ability (one per ability: score,
modifier, save, and — in 2024 style — its skills), skills list (2014 style), saves list (2014),
proficiency bonus, inspiration, passive perception, AC, initiative, speed, size, HP block, hit dice,
death saves, attacks/weapons table, features (2014 combined / 2024 class features), species traits,
feats, proficiencies & languages, equipment, coins, attunement, personality (traits/ideals/bonds/flaws),
appearance & details (age, height, …, portrait), backstory, allies, treasure, spellcasting header,
spell slots, spell list per level / 2024 spell table.

A section may come in variants (e.g. ability `compact` vs `withSkills`); the layout chooses.

### Looks

A look = CSS custom properties (palette, fonts, line widths, radii) + a small set of frame
components the sections use: `SectionFrame`, `Heading`, `Check` (circle in 2014, diamond in 2024,
diary style), `ScoreBubble`, `ShieldFrame` (AC), `Banner` (name). Each look provides its versions;
missing ones fall back to a plain default.

- **PHB 2014:** black ink on white, grey bevelled section backgrounds, rounded boxes, scroll-shaped
  name banner, oval score bubbles, circle checks, small caps labels under boxes.
- **PHB 2024:** pale grey marbled background (CSS, no image of theirs), thin double-line frames with
  cut corners, diamond checks, spaced capitals headings with a rule.
- **Diary:** the friend's palette (`--bg #f6f1e6`, `--card #fffaf0`, `--ink #2a2418`,
  `--gold #b8860b`, `--line #d9ccaa`, `--mut #7a6e55`, `--red #9b2c2c`, and the dark set
  `#14120e / #1e1b15 / #ece3cc / #e0b44a / #3a3426 / #a09580 / #e07a7a`), simple cards; follows
  the system dark mode.

The look is part of the character's view (see Views below), not a per-browser setting. The Diary
look's light/dark choice is the only per-device part: it follows the device's system setting.

### Layouts and editing

A layout is a list of **pages**; each page has a type and its own content:

```
{ id, base, pages: [
    { id, title, type: "sheet", columns: 12,
      sections: [{ key, section, variant, x, y, w, h }] },
    ...
] }
```

**Pages are variable.** One long page with every section, one page per section, or anything in
between all work: a page is just a grid with whichever sections the player put on it, and its height
grows with its content. Each section appears on at most one page.

Defaults (my calls): **PHB 2014** = 3 pages as printed (main, details, spells); **PHB 2024** =
2 pages as printed (main, spells & story); **Cards** = 1 long page.

**Page types.** Only `"sheet"` (a grid of sections) is built now. The `type` field exists so later
designs can add other page types without changing the layout format — e.g. an empty notes page,
a messages page, the log. A page of an unknown type is kept in `_layout` untouched and shown as
"this page needs a newer version" rather than dropped. An empty `"sheet"` page (no sections yet) is
valid and is how a player starts a new page today.

**Navigating pages** (my calls): with one page, no page bar is shown. With more, a page bar of tabs
with the page titles sits at the top; on a phone it is a horizontally scrollable strip. The open page
is in the URL (`/:char?page=<id>`) so a link or reload lands on the same page. Live updates and DM
toasts work on every page; the flash highlight shows on a field only if its page is open, and a DM
change on another page marks that page's tab.

Three built-in defaults ship as JSON in the frontend.

### Views: saved with the character, never lost

Everything about how a character's sheet looks is saved in its hidden field **`_layout`** (JSON):

```
{ active: "<view id>",
  views: [
    { id, name, look: "phb2014"|"phb2024"|"diary", base: "phb2014"|"phb2024"|"cards",
      pages?: [...],                       // absent = the base default, unchanged
      history: [{ savedAt, look, base, pages? }, ...] }   // older versions, newest first
  ] }
```

- **Same everywhere:** the view is stored with the character, so it's the same on every device and
  for the DM.
- **Several views per character.** A "View" menu lists them by name; picking one makes it active.
  New characters and characters without `_layout` get one view, "PHB 2014" (look and layout 2014 —
  what everyone has today).
- **Switching never overwrites.** "Switch base" and picking another look don't change the current
  view in place unless the player chooses "change this view"; the default action is "new view from
  …" (my call), so the previous view stays in the list exactly as it was. A player can also
  "Duplicate" a view before experimenting.
- **History of each view.** Every save of a changed view (leaving layout mode, changing its look,
  "Reset to default") first pushes the previous version onto that view's `history`. "History…" lists
  the versions by date and restores one — restoring is itself a change, so it can be undone too.
  History keeps the last 30 versions per view (my call; a version is a few KB).
- **Deleting a view** asks for confirmation and is the only way a view goes away; the last view
  can't be deleted.
- If `pages` is absent, the base default is used as it is, so later improvements to a default reach
  everyone who didn't customise it.
- A save is one `PUT` of the whole `_layout` value. Two devices editing the same character's views
  at the same moment: the later save wins (my call; the earlier version is still in history,
  because each save pushes what it replaced).

### Layout mode

A "Upravit rozložení" tool toggles layout mode for the active view:

- sections get drag handles and resize corners; a section can be moved to another page (drop on a
  tab, or a "Move to page…" menu);
- pages can be added (empty), renamed, reordered, deleted (its sections go back to the "hidden
  sections" list, nothing is lost) and merged into one long page;
- sections can be hidden and re-added from a list;
- "Reset to default" (the old version goes to history), and the View menu: switch, new view from a
  default, duplicate, rename, delete, history.

Leaving layout mode saves `_layout` through the normal field save. Layout mode is separate from the
existing value edit lock. (Library for drag/resize is the builder's call; `react-grid-layout` fits.)

The view and history logic (switch, new from default, duplicate, save-with-history, restore,
delete-with-last-view-kept, history cap) is a pure module with node tests.

A layout-validation function (pure, node-tested) runs on load: drops section keys it doesn't know,
removes duplicates (a section on two pages keeps the first), and lists every catalogue section not
on any page as hidden, so a hand-edited or old `_layout` can never hide data permanently.

Below ~760 px wide, each page's grid becomes one column ordered by `(y, x)`; layout mode is
desktop-only.

### Behaviour carried over

From `DND_Denik.jsx` and `fields/`: load/save per field, live SSE updates and the flash highlight,
DM toasts (`live/DmToasts`), tooltips and matchers (spell, feat, race, background, item), "Dopočítat"
(`calculate`, derived modifiers/saves/skills), the value edit lock, the portrait (`img` field, uploads),
zoom is dropped (the page reflows instead).

### Rollout

- The new sheet is built next to the old one. While it's incomplete, the old picture sheet stays the
  default at `/:char` and the new one is reached by a switch in the tools (my call: `?sheet=new`,
  remembered per browser).
- Order: (0) backend whitelist + values endpoint; (1) catalogue + sections + PHB 2024 look + 2024 layout; (2) PHB 2014 look + layout with
  every current id placed; (3) Diary look + Cards layout; (4) layout and page editing (pages themselves, and the page bar, come with step 1 since the
  defaults already have several); (5) make the new
  sheet the default and remove the picture sheet, `fields.json` coordinates and the background.
- Each step is shippable to the test domains (`dnd-test.rejna.dev`) on its own.

## Left to the builder

- Exact component/file structure under `FE/src/sheet/`, CSS approach (CSS modules + custom
  properties fit the existing code), and the drag/resize library.
- Default sizes and positions in the three layouts, matched by eye to the reference PDFs.
- Choice of free fonts approximating each printed sheet.
- Fixing the broken font path in `FE/src/dnd/fields/TextField.module.css` as part of the new fonts.
