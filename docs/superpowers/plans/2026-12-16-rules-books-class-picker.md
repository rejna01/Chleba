# Automatic fields, step 1: rules data, book list, class picker — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A player chooses which books their character uses and picks class, subclass and level from
those books, while the class text the old sheet and the DM Screen read stays correct.

**Architecture:** A script downloads the 5etools class, feat and book files at a fixed commit and
prepares one `index.json` in `RULES_DIR`; the backend serves it. The sheet loads it when a window
needs it. Ticked books and picked classes are two hidden JSON fields, read and changed by pure
functions with tests; two dialogs show them.

**Tech Stack:** React 19 + Vite 7 (`FE/`, ESM), Express 5 + better-sqlite3 (`BE_dnd/`, CommonJS),
`node --test`. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-16-automatic-fields-design.md` (delivery step 1; sections
"Dataset", "Stored data", "Books", "Class and subclass picker").

## Global Constraints

- "Anything a player typed is changed without them confirming it" is a failure. Nothing is stored by
  opening a window.
- `classAndLevel` stays the truth: "Ranger 10", several "Paladin 1 / Warlock 2".
- "Unticking never removes anything."
- Without rules data the API answers 404, the windows say "Data pravidel nejsou nahraná", and
  everything else works as today.
- No rules text from the books in git: the data folder is git-ignored, test data is invented.
- `equipment`, `_inventory`, `_dm` are never written. `BE_dnd/data/database.db` is never committed.
- Windows and messages in Czech, game terms in English. Editing is off under "Zakázat editaci".
- Commit: `01b77a4f43acd1de2822250d1046f1a4d83334ec` of `5etools-mirror-3/5etools-src`.
- Work in WSL `~/DnD`, branch `automatic-fields`; tests with `npm test`.

## What this step leaves for later

- Creature files, the "Jen příšery" group and the class, feat and creature detail requests come with
  the steps that use them (6, 2 and 3). The script keeps the raw files, so later steps can prepare
  more without downloading the same files again.

## Review Focus

1. The class text is changed in the old sheet after picking: the new level is used, and another class
   makes the pick not apply, without deleting it. Test in Task 4.
2. `_books` or `_classes` holds damaged text: the sheet opens with the defaults. Tests in Tasks 3, 4.
3. The download breaks halfway: the previous `index.json` stays in use. Test in Task 1.
4. A picked subclass is from a book that is now unticked: it is still shown and kept when only the
   level is changed. Test in Task 4, checked in Task 6.
5. A player picks a class but no subclass while a subclass is typed by hand: the typed text stays.
   Test in Task 4.

---

### Task 1: Download script and prepared index

**Files:**
- Create: `BE_dnd/rules/prepare.js`, `BE_dnd/rules/fetch.js`, `BE_dnd/rules/dir.js`
- Modify: `.gitignore` (add `BE_dnd/data/rules/`), `Dockerfile` (`ENV RULES_DIR=/data/rules`)
- Test: `BE_dnd/test/rulesPrepare.test.js`

**Interfaces (produces):**
- `rulesDir(): string` in `dir.js`: `process.env.RULES_DIR`, else `BE_dnd/data/rules`; read at call time.
- `prepareIndex({ classFiles, feats, books, adventures }) → index`; each argument is parsed 5etools JSON
  (`classFiles` an array).
- `fetchRules({ dir, get }) → Promise<index>`; `get(path) → Promise<string>` is replaceable in tests.
  Saves raw files to `dir/raw/`, then writes `dir/index.json` through a temporary file and a rename.

Index shape, used by every later task:

```js
{
  commit: "01b77a4f…",
  books: [{ code: "XPHB", name: "Player's Handbook (2024)", year: 2024, classes: 12, subclasses: 48, feats: 77 }],
  classes: [{
    name: "Ranger", source: "XPHB", edition: "2024", subclassLevel: 3,
    subclasses: [{ name: "Drakewarden", short: "Drakewarden", source: "FTD" }],
  }],
}
```

- [ ] **Step 1: Write the failing tests** with a small invented dataset (class "Ranger" in "PHB" and
  "XPHB", a subclass that is a `_copy` for the second class, a class that is a `_copy`):
  - "subclasses are joined to the class of their own edition": `Ranger|XPHB` has the copied subclass once.
  - "edition": `edition: "one"` → `"2024"`, `"classic"` → `"2014"`, missing on a copy → the original's.
  - "subclassLevel is the level of the first feature with gainSubclassFeature"; none → `null`.
  - "books": only books with a class, subclass or feat; a subclass in both editions counts once;
    a book not in `books`/`adventures` has `name: null, year: null`; newest first, unnamed last.
  - "sidekick classes are left out" (`isSidekick: true`).
  - "fetchRules: a failed download leaves the old index.json": `get` throws on the third file → the
    promise rejects and the file is unchanged.
- [ ] **Step 2:** `npm test` → the new tests fail with "Cannot find module".
- [ ] **Step 3:** Implement. Files: `class/index.json` and every file it lists, `feats.json`,
  `books.json`, `adventures.json`, below
  `https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/<commit>/data/`. At most 6 at once.
  `node BE_dnd/rules/fetch.js` runs it and prints the folder, the size and the counts.
- [ ] **Step 4:** `npm test` → all pass.
- [ ] **Step 5:** Commit "Rules: download and prepare the class and book index".
- [ ] **Step 6:** Only with the user's go-ahead for the download (about 3 MB): run the script locally.
  Expected: 12 classes with edition 2024 from `XPHB`; Drakewarden, Circle of the Stars, Hollow Warden,
  Order of Scribes and Artillerist are present; 28 books; `git status` shows no new file.

### Task 2: API and hidden fields

**Files:**
- Create: `BE_dnd/routes/rules.js`
- Modify: `BE_dnd/app.js`, `BE_dnd/sheet/catalogue.js`
- Test: `BE_dnd/test/rules.test.js`, `BE_dnd/test/catalogue.test.js`, `BE_dnd/test/fields.test.js`

**Interfaces (produces):** `GET /api/rules/index` → the index; `_books` and `_classes` allowed in
`PUT /api/fields` and returned by `GET /api/fields/:id/values`.

- [ ] **Step 1: Write the failing tests:**
  - "serves the index" (a temporary `RULES_DIR`): 200, same JSON, `Cache-Control: no-cache`.
  - "no data: 404": status 404 and `{ error: "Data pravidel nejsou nahraná" }`.
  - "new data is served without a restart": write the file, request, overwrite, request → the second one.
  - `isAllowedField("_books")` and `("_classes")` are true; `_inventory`, `_dm`, `_conditions` stay false.
  - "`_classes` is stored and read back as the same text".
- [ ] **Step 2:** `npm test` → they fail (404 from the router, 400 from PUT).
- [ ] **Step 3:** Implement; the router goes after the DM API, next to `/api/fields`.
- [ ] **Step 4:** `npm test` → all pass.
- [ ] **Step 5:** Commit "Rules API and the fields for books and classes".

### Task 3: Book choice

**Files:**
- Create: `FE/src/sheet/rules/books.js`
- Test: `FE/src/sheet/rules/books.test.js`

**Interfaces (produces):**
- `defaultBooks(index) → string[]`: named books except `WoW` and names starting with "Plane Shift".
- `tickedBooks(values, index) → Set<string>`: from `values._books`, else the default.
- `toggleBook(ticked, code) → Set`; `booksValue(ticked) → string`: sorted codes as JSON.
- `bookContents(book) → string`: "12 tříd, 48 podtříd, 77 featů", zero parts left out, with Czech
  plurals (1 třída, 2 třídy, 5 tříd; podtřída likewise; 1 feat, 2 featy, 5 featů).

- [ ] **Step 1: Write the failing tests:** the default leaves out WoW, "Plane Shift: Kaladesh" and a
  book without a name; `_books: "[]"` means none are ticked; `_books` of `"{oops"`, `"5"` and `"null"`
  give the default; an unknown code in `_books` is kept by `toggleBook` and `booksValue`; the plurals above.
- [ ] **Step 2:** `npm test` → fail. **Step 3:** Implement. **Step 4:** `npm test` → pass.
- [ ] **Step 5:** Commit "Book choice for a character".

### Task 4: Picked classes and the class text

**Files:**
- Create: `FE/src/sheet/rules/classes.js`
- Test: `FE/src/sheet/rules/classes.test.js`

**Interfaces:**
- Consumes: `splitClass` from `../classLevel.js`.
- Produces, with `Picked = { name, source, sub: string|null, subSource: string|null, level: number }`:
  - `readClassText(text) → [{ name, level: number|null }] | null`
  - `classText(picked: Picked[]) → string`
  - `currentClasses(values) → Picked[] | null`: the stored pick with levels from the text; `null` when
    nothing is picked or the text names other classes.
  - `suggestClass(values, index) → Picked | null`
  - `pickSaves(values, picked: Picked[]) → { field: value }`: only fields that change, among
    `_classes`, `classAndLevel`, `level`, `subclass`.
  - `classOptions(index, ticked, search) → { classes, hidden: number }` and
    `subclassOptions(cls, ticked, search) → { subclasses, hidden: number }`: 2024 before 2014, then by
    name; `hidden` = matches in unticked books.

- [ ] **Step 1: Write the failing tests:**

```js
// readClassText
"Ranger & 10"            → [{ name: "Ranger", level: 10 }]
"Paladin 1/Warlock 2"    → [{ name: "Paladin", level: 1 }, { name: "Warlock", level: 2 }]
"Barbarian 1 Thief 10 "  → [{ name: "Barbarian", level: 1 }, { name: "Thief", level: 10 }]
"Paladin"                → [{ name: "Paladin", level: null }]
"Druid, 9 LEVEL UP DODĚLAT", ""  → null

// currentClasses, with Ranger 10 / Drakewarden picked
classAndLevel "Ranger 11"  → level 11, sub still "Drakewarden"
classAndLevel "ranger & 9" → level 9
classAndLevel "Druid 10"   → null
_classes "{oops"           → null

// suggestClass
"Ranger & 10", subclass "Drakewarden" → Ranger XPHB, Drakewarden FTD, level 10
"Hollow Warden Ranger 7"              → Ranger XPHB, Hollow Warden RHW, level 7
"Wizard, Order of Scribes, 5"         → Wizard XPHB, Order of Scribes TCE, level 5
"Rogue (9)"                           → Rogue XPHB, sub null, level 9
"Paladin 1/Warlock 2", "Beast Master 8", "Homebrew 3", "Paladin" → null
Already picked and matching           → null
```

  - `pickSaves`: one class → `classAndLevel: "Ranger 10"`, `level: ""` only if it held something,
    `subclass: "Drakewarden"`; two classes → `"Paladin 1 / Warlock 2"` and the subclasses joined with
    " / "; no subclass picked → no `subclass` key; nothing changed → `{}`.
  - "a saved pick reads back the same": `currentClasses({ ...values, ...pickSaves(values, p) })` equals `p`.
  - "a pick from an unticked book survives a level change": `pickSaves` with the level changed keeps
    `sub` and `subSource`.
  - `classOptions`: search is case-insensitive and ignores diacritics; with only `PHB` ticked, "rang"
    gives the 2014 Ranger and `hidden: 1`.
- [ ] **Step 2:** `npm test` → fail. **Step 3:** Implement. A suggestion needs exactly one class name as
  a whole word in the text, and a subclass (full or short name) found in the text or in `subclass`;
  among books, the 2024 class wins. **Step 4:** `npm test` → pass.
- [ ] **Step 5:** Commit "Picked classes that follow the class text".

### Task 5: The two windows

**Files:**
- Create: `FE/src/sheet/rules/useRules.js`, `FE/src/sheet/rules/BooksPanel.jsx`,
  `FE/src/sheet/rules/ClassPanel.jsx`, `FE/src/sheet/ui/Panel.jsx`, `FE/src/sheet/rules/Rules.module.css`
- Modify: `FE/src/sheet/Sheet.jsx`, `FE/src/sheet/sections/basic.jsx` (`LabelledSection`)

**Interfaces:**
- `useRules(open: boolean) → { index, state: "loading" | "ready" | "missing" | "failed", retry }`:
  loads once, on the first open; 404 → `missing`, other errors → `failed`.
- `Panel({ title, onClose, children })`: the dialog shell, styled like `ViewsPanel` (which stays as it is).
- Section components get `onPickClass?: () => void`; without it no button is drawn.

- [ ] **Step 1:** Books window: one line per book with a checkbox, name (the code if there is none),
  year and contents; search; "Vše", "Nic", "Výchozí"; the count in the heading. Each change is saved
  at once through `onSave("_books", …)`. "Výchozí" saves `""`, so later default changes apply.
- [ ] **Step 2:** Class window: the picked classes with subclass and level (1–20, the total at most 20);
  "Knihy: N vybráno" opens the books window; search lists from `classOptions`, and then
  `subclassOptions`, each entry with its book and 2014/2024; "+ Další povolání"; remove a class. When
  results are hidden: "Další N v nevybraných knihách". The subclass list shows below `subclassLevel`
  too, with the note "od levelu 3". `suggestClass` fills the window as "Našel jsem v textu: …". Saved
  by "Uložit"; above it, what will change in Class, Level and Subclass, old → new.
- [ ] **Step 3:** "Vybrat" next to the Class field in all three headers, and "Povolání" and "Knihy" in
  the tools menu. None of them in layout mode. With editing off, the windows open read-only.
- [ ] **Step 4:** `npm test`, and `npx eslint src/sheet` in `FE/` → clean.
- [ ] **Step 5:** Commit "Windows for books and class".

### Task 6: Check it in the browser

Local backend on a copy of the test database, with the real index from Task 1. Click and type for real:
the page must have focus, or fields don't save.

- [ ] Zeevian: "Vybrat" suggests Ranger 10 · Drakewarden. After "Uložit" the header shows Ranger / 10 /
  Drakewarden, the old sheet "Ranger 10", and `/api/col?p=chars` class Ranger, level 10.
- [ ] Set the level to 11 in the old sheet → the class window shows 11 and Drakewarden.
- [ ] Untick Fizban's → Drakewarden isn't in the search, the search says it's hidden, the pick stays.
- [ ] A multiclass pick, a homebrew class typed by hand, and a character with no class text.
- [ ] Closing either window without saving changes nothing in the database.
- [ ] `RULES_DIR` pointing to an empty folder: the message shows and the rest of the sheet works.
- [ ] All three looks; widths 1280, 820 and 375 px; editing off; keyboard only (Tab, Enter, Esc).
- [ ] Build a clean `git archive` copy; stop the servers; commit any fix with its test.

Merging, pushing, deploying and downloading the data on the test server are asked for separately. On
the server: `docker compose exec journal node BE_dnd/rules/fetch.js`.
