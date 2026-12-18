# Player Lists Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A list of characters of each player at `/player/:name`, with a home button in both sheets.
**Architecture:** Pure rules and SQL in `BE_dnd/players/`, one router, two React pages. Character data isn't moved.
**Tech Stack:** Express 5, better-sqlite3, React 19, react-router.
**Spec:** docs/superpowers/specs/2026-12-18-player-lists-design.md

## Global Constraints

- Never write `equipment`, `_inventory`, `_dm`. Never delete or move a row of `fields`.
- Buttons and messages Czech, they/them in texts, no names of real players in tests.
- `/:char` without `sheet=new` is the old sheet; its drawing and loading stay as they are.
- `BE_dnd/data/database.db` is never committed. New tables only by `CREATE TABLE IF NOT EXISTS`.
- Player name at most 40 characters, at least one letter or digit, none of `/ \ ? # %`. Address: `^[A-Za-z0-9_-]{1,120}$`.
- Taken addresses: every `entity_id` in `fields` or `trashed`, and `player api uploads assets dummy dm dnd2`.

## Review Focus

1. Two devices add, order or take off at the same time: no line is lost or doubled.
2. A sheet left open elsewhere while its character is deleted: nothing is written, and after Obnovit all is as before.
3. Old odd addresses (`"Ruth\n"`, `jméno`, `Shade`/`shade`) can be added and opened, and creating never takes them over.
4. Names with accents, spaces, capitals, and a name in decomposed form from a phone lead to one player.
5. A failed or slow request: the page never shows an empty list as if it were the real one; a double click creates once.

---

### Task 1: Rules and storage

**Files:** Create `BE_dnd/players/names.js`, `BE_dnd/players/store.js`; Modify `BE_dnd/db/db.js`; Test `BE_dnd/test/players.test.js`

**Interfaces (produces):**
- `playerKey(name) -> string | null`, `addressProblem(id) -> "" | text`
- `createStore(db) -> { player(key), createPlayer(name), setNewSheet(key, on), list(key), suggestions(key), find(address) -> {id} | {problem}, add(key, id), remove(key, id), rename(key, id, label), move(key, id, -1 | 1), create({ id, name, player }), trash(id), restore(id), isTrashed(id) }`
- `list` -> `{ name, newSheet, characters: [{ id, name, label, classAndLevel }], trashed: [same], suggestions: [same] }`

- [ ] Failing tests: `playerKey(" Tonda ")`, `"tonda"` and the decomposed form give one key; `""`, `"/"`, 41 characters give null;
  `find("shade")` with both `Shade` and `shade` is the exact one, `find("SHADE")` is a problem, `find("OBR")` finds `Obr`;
  `add` twice keeps one line; `move` at the ends changes nothing; `create` refuses `OBR` when `Obr` exists, a trashed one and `player`;
  `trash` then `restore` leaves the rows of `fields` equal; suggestions match only the whole Player Name and skip listed and trashed ones.
- [ ] Run `node --test BE_dnd/test/players.test.js`, expected FAIL; implement, every change in one transaction; expected PASS; commit.

### Task 2: API and the mark respected everywhere

**Files:** Create `BE_dnd/routes/players.js`; Modify `BE_dnd/app.js`, `BE_dnd/routes/fields.js`, `BE_dnd/routes/filesUpload.js`, `BE_dnd/adapter/characters.js`; Test `BE_dnd/test/playersApi.test.js`

**Interfaces (produces):** `GET|POST|PUT /api/players/:name`; `POST /api/players/:name/characters` `{ id }` or `{ id, characterName }` to create;
`PUT|DELETE /api/players/:name/characters/:id` (`{ label }` or `{ move }`); `GET /api/characters/:id` -> `{ trashed }`;
`POST /api/characters/:id/trash` `{ confirm: name }`, `POST /api/characters/:id/restore`. Each list request answers with `list`.

- [ ] Failing tests: 404 for an unknown player and no line made; creating twice with one address gives 409 and keeps the first;
  a wrong `confirm` gives 400; on a trashed character `PUT /api/fields`, `/many` and image upload give 410 and store nothing;
  `listJournalIds` and `isJournalCharacter` leave it out and have it back after restore; a list never has anyone else's characters.
- [ ] Run, expected FAIL; implement (the router stands after the DM router, so check that its paths aren't taken there); all BE tests PASS; commit.

### Task 3: Start page and the player's page

**Files:** Create `FE/src/players/StartPage.jsx`, `PlayerPage.jsx`, `Players.module.css`, `api.js`, `address.js`; Modify `FE/src/App.jsx`; Delete `FE/src/pages/HomePage.jsx`; Test `FE/src/players/address.test.js` (add the folder to `npm test`)

**Interfaces (produces):** `suggestAddress(name)` (`"Beth Groß"` -> `BethGross`), `openLink(id, newSheet)`, `rememberedPlayer()`, `rememberPlayer(name)`

- [ ] Failing tests for `suggestAddress` (accents, emoji only -> `""`) and `openLink` (encodes `"Ruth\n"`, adds `?sheet=new`); implement; PASS.
- [ ] Pages by the spec: busy state blocks a second click, errors with "Zkusit znovu", works at 375 px and by keyboard; lint and build; commit.

### Task 4: Home button and the page of a trashed character

**Files:** Modify `FE/src/dnd/DND_Denik.jsx` (one item of the menu), `FE/src/sheet/Sheet.jsx`, `FE/src/sheet/SheetSwitch.jsx`; Create `FE/src/players/Trashed.jsx`

- [ ] 🏠 Postavy goes to the remembered player, else `/`. `SheetSwitch` draws the sheet at once and replaces it by `Trashed` only when the server says so; when that request fails, the sheet stays.
- [ ] All tests, lint, build; commit.

### Task 5: The whole in the browser

- [ ] On a copy of the database: Z33v14n -> Postavy -> Obr in both sheets, PC and 375 px; the five points of Review Focus; the DM Screen without and with a trashed character; the copy's `fields` differ only where expected.
- [ ] Independent review, fixes RED -> GREEN, all tests. Deploy only after the user's yes, with a backup of the database on the server first (new tables).
