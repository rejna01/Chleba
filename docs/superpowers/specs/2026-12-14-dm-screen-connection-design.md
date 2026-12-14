# Connect the DM Screen to the players' journal — design

Date: 2026-12-14
Status: draft, waiting for approval

## Why

Players keep their characters in this journal (`~/DnD`: React + Vite frontend in `FE/`,
Express + SQLite backend in `BE_dnd/`; the sheet is `FE/src/dnd/DND_Denik.jsx`).
The DM runs a DM Screen from a friend's separate app (`dnd-web`: `public/dm.html`
inside `public/index.html`, small `server.js`). Both run on one VPS behind nginx, but
they share no data: the DM can't see the players' HP, death saves or gear, and can't
change them.

This is phase 1 of 2. Phase 1 connects the two so the DM Screen shows and edits the
journal's characters live, and players get notified of every DM change. Phase 2
(later, separate design) remakes the journal: movable fields, variable pages,
PHB 2014 + PHB 2024 sheets, a log. Phase 1 must not make phase 2 harder.

(`~/dnd2` is a test copy and is not touched. `~/DnD/BE/` is an unrelated app and is
not touched.)

## Goals

- The DM Screen lists the journal's characters and shows the data it shows today
  (name, class, level, AC, initiative, speed, HP / max / temp, abilities, saves,
  attacks, spells, inventory, conditions, concentration, death saves, DM messages).
- What the DM changes in the DM Screen is saved into the journal's database.
- What a player changes in the journal shows up in the DM Screen within a second or two,
  without reloading.
- A player with the journal open sees DM changes without reloading, plus a toast
  for every DM change (rules below).
- The friend's own player diaries (Shade, Zeevian, Keryth), their images and backups
  keep working as they do today.

## Non-goals

- Player replies / reactions to DM messages (the friend's diary has them; later).
- Rewriting or restyling the DM Screen.
- Showing the friend's characters in the DM Screen.
- Logins or permissions.
- The journal remake (phase 2).

## Anti-goals (would count as failure even if it "works")

- A second copy of character data that can drift (no sync job between two databases).
- A DM change silently overwriting a field the player edited, or the reverse,
  in normal use.
- Breaking the friend's diaries.
- More than a line or two changed in the friend's code.

## Constraints

- One VPS, nginx in front of both apps.
- The friend's whole page (`public/index.html`: character picker, diaries and the DM
  Screen in an iframe) talks to one small API through `public/claude-shim.js`,
  base URL `window.DND_API + "/api"` (`DND_API` defaults to `""`):
  - `GET /api/col?p=<collection>` → `[{ id, data }]`
  - `GET /api/doc?p=<collection>/<id>` → `{ exists, data }`
  - `PUT /api/doc?p=…` with the whole document (up to 5 MB — portraits are data URLs)
  - `DELETE /api/doc?p=…`
  - `GET /api/events` → Server-Sent Events, each `data: {"p":"<path>"}`
  Paths used: `chars/<id>` (diaries), `img/<id>` (portraits),
  `data/users/<anonId>/<doc>` (private backups).
- A character document is `{ s: "<JSON string of state S>", sum: { ... } }`.
  The DM Screen reads it in `toChar()` (`dm.html` ~line 867) and writes through
  `DMB.update(id, fn)` (`index.html` ~line 6571), which parses `s`, lets `fn` mutate it,
  and PUTs `{ s, sum }` back (with `sum.hp`, `sum.thp`, `sum.at` updated; the rest of
  `sum` is sent back as received). It skips any character whose `S.cls` is empty and any
  id not matching `^[a-z0-9-]+$` or equal to `dm`.
- Fields the DM Screen writes (`pushChar`, `dsSet`, `dmSend`, inventory handlers in `dm.html`):
  `hp`, `thp`, `insp`, `conc`, `concs`, `cd`, `exh`, `ds`, `dmm`, `inv`.
  `pushChar` always resends `hp`, `thp`, `insp`, `conc`, `cd` together.
- The journal stores one row per field: table `fields(entity_id, field_name, value)`;
  `PUT /api/fields` only accepts field names in `BE_dnd/layouts/characterSheet.json`
  (334 fields). Checkbox values are `"0.0"` / `"1.0"` / `"2.0"`.
- The sheet (`DND_Denik.jsx`) loads `GET /api/fields/:char` into `sheet` state and saves
  one field at a time with `PUT /api/fields`. Routes: `/:char`.
- The repo has uncommitted work (sheet field components, `App.jsx`), and
  `BE_dnd/data/database.db` is tracked by git. Commits from this work include only
  the files this work changes, never `database.db`.

## Approaches considered

- **A. The journal backend serves the friend's API (chosen).** Add `/api/col`, `/api/doc`,
  `/api/events` to the Express app, translating between journal fields and the
  `{ s, sum }` format, and passing everything else through to the friend's server.
  One copy of the data, DM-change detection happens where the write lands, and phase 2
  builds on the same backend. Cost: translation code lives in the journal backend until
  phase 2 replaces it.
- **B. The friend's `server.js` holds the data, the journal writes into it.** The remake
  would sit on a one-file JSON store, and journal-only fields would still need a home.
- **C. A sync job copies between the two databases.** Two copies that can disagree,
  delays, edit conflicts. Rejected (anti-goal).

## Design

### 1. Routing: what the journal backend answers itself, and what it passes on

nginx sends the friend's site's `/api/` to the journal backend (instead of the friend's
`server.js`). The journal backend knows the friend's server by an environment variable
(`FRIEND_API_URL`, e.g. `http://127.0.0.1:8080`).

| Request | Handled by |
|---|---|
| `GET /api/col?p=chars` | journal: the journal's characters only (see §4) |
| `GET/PUT /api/doc?p=chars/<id>` where `<id>` is a journal character | journal |
| `DELETE /api/doc?p=chars/<journal id>` | journal: 405 (never deletes characters) |
| any other `/api/doc`, `/api/col` (friend's chars, `img/…`, `data/users/…`) | passed through to the friend's server unchanged (method, query, body, status) |
| `GET /api/events` | journal: one stream carrying both the journal's events and the friend's (the backend keeps one SSE connection to the friend's `/api/events`, reconnecting on drop, and re-sends its events) |

"Journal character" = an `entity_id` in `fields` matching `^[a-z0-9-]+$`, with a
non-empty `characterName`, not `dummy`. If a journal id ever equals a friend's id, the
journal wins (log a warning at start-up).

The pass-through accepts bodies up to 5 MB (the friend's limit), so it must not go through
`express.json()`'s default 100 kB limit.

Side effect, accepted: the friend's "Za koho hraješ?" picker uses the same
`col?p=chars` request, so it will list the journal's characters, not the friend's.
The friend's diaries still open by direct link (`/#shade`, `/#zeevian`, `/#keryth`)
and save as before.

### 2. Hidden fields

Things the DM Screen needs that the sheet has no field for are stored in the same
`fields` table under names starting with `_` (not in the layout, so `GET /api/fields`
never returns them and `PUT /api/fields` keeps rejecting them):

| Field | Content (JSON in `value`) |
|---|---|
| `_conditions` | `[{ n, l?, t? }]` — same shape as the friend's `S.cd` |
| `_conc` | `{ on: bool, spell: string }` |
| `_exh` | exhaustion level as a number |
| `_dmMessages` | the friend's `S.dmm` list (last 200) |
| `_inventory` | items the DM gave or manages: `[{ iid, n, q, k?, kd?, t? }]` (`iid` = stable id) |

### 3. Translation (journal fields ⇄ `{ s, sum }`)

One module, e.g. `BE_dnd/adapter/dmScreen.js`, with two pure functions:

- `toDoc(fieldsMap) → { s, sum }` — builds state S and `sum` for the DM Screen.
- `fromDoc(newS, sentSum, currentFieldsMap) → { changes: { fieldName: value }, notices: [...] }` —
  returns only what the DM changed, plus the toasts for the player.

Mapping (journal field → S key / sum key):

| Journal field | S / sum | Notes |
|---|---|---|
| `characterName` | `nm` | |
| `classAndLevel` | `cls`, `sub`, `lvl` | parse "Druid 9" / "Druid (Stars) 9"; if no class, `cls: "?"` so the DM Screen doesn't skip the character |
| `race` | `spc` | |
| `strength` … `charisma` | `str` … `cha`, `sum.ab` | |
| `strengthCheckbox` … `charismaCheckbox` | `sv0` … `sv5`, `sum.sv` | saving-throw proficiency; anything but empty / `0` = proficient |
| `proeficiencyBonus` | `pb` | |
| `armorClass` | `sum.ac` | |
| `initiative` | `sum.init` | |
| `Speed` | `spd` | |
| `currentHitPointsMaximum` | `hpm`, `sum.hpm` | |
| `currentHitPoints` | `hp` | **DM writes** |
| `temporaryHitPoints` | `thp` | **DM writes** |
| `inspiration` | `insp` | **DM writes**; non-empty = true |
| `deathSavesCheckboxSuccess1-3`, `...Failure1-3` | `ds` | **DM writes**; `ds` is a list of up to 5 `'p'`/`'f'` in roll order; the sheet only has counts, so map counts both ways |
| `weaponName/AttackBonus/Damage 1-3` | `sum.atk` `[{ n, hit, dmg }]` | |
| `cantrips1-8`, `spellLevelXSpellsY` | `sp` `[{ n, l, c: false, t: "" }]` | |
| `spellSaveDC`, `spellAttackBonus` | `sum.dc`, `sum.sat` | |
| `_inventory` + `equipment` | `inv` | **DM writes** (`_inventory` only); see §5 |
| `_conditions` | `cd` | **DM writes** |
| `_conc` | `conc`, `concs` | **DM writes** |
| `_exh` | `exh` | **DM writes** |
| `_dmMessages` | `dmm` | **DM writes** |

Every other S key is left out; `toChar()` has defaults for them.

**Only DM-writable keys are taken from a DM write.** Changes to any other key are ignored.

**Three-way diff.** `toDoc` puts a snapshot of the DM-writable values into `sum`
(e.g. `sum._dm`). `DMB.update` sends that `sum` back unchanged, so on PUT a key counts as
changed by the DM only if the new S differs from that snapshot — not merely from the
current database value. Without this, `pushChar` resending a stale `hp` would overwrite
the player's newer one and produce a bogus toast. If the snapshot is missing, fall back
to comparing with the current value.

### 4. The API in the journal backend

- `GET /api/col?p=chars` → the journal characters, `[{ id, data: toDoc(...) }]`.
- `GET /api/doc?p=chars/<id>` → `{ exists, data: toDoc(...) }`.
- `PUT /api/doc?p=chars/<id>` → parse `data.s`, run `fromDoc`, write `changes` in one
  SQLite transaction, store the notices, broadcast.
- `GET /api/events` → SSE (ping every 25 s, `X-Accel-Buffering: no`). Journal events:
  `{ p: "chars/<id>", fields: { name: value }, notices: [...], source: "dm" | "player" }`.
  The friend's page only reads `p`; the journal uses the rest.
- The existing `PUT /api/fields` and image routes also broadcast
  `{ p: "chars/<id>", fields, source: "player" }`, so the DM Screen refreshes when a
  player edits.

### 5. Inventory

**DM items work like conditions** (decided by the user): they're saved in the hidden
`_inventory` field and announced with a sticky toast. The sheet's `equipment` field is
**never written** by this connection (it's unclear how players use it, and it must not
be broken).

The DM Screen's item list (`S.inv`) is the `_inventory` items first, then the player's
`equipment` lines shown read-only (one item per non-empty line; a trailing `x2` / `×2` /
`(2)` is the quantity, default 1). Each item in `S.inv` carries its `iid`; equipment
lines get `iid: "eq<n>"` and `ro: true`. `DMB.update` edits the raw S, so these markers
come back on PUT:

- an item with no `iid` → the DM added it → append to `_inventory` with a new `iid`
  (keep `n`, `q`, `k`, `kd`, `t`);
- an `_inventory` `iid` that was in the snapshot but is missing now → removed;
- an `_inventory` item whose `q` differs from the snapshot → quantity change;
- anything on `eq…` items is ignored (known effect: such an edit shows in the DM Screen
  until its next refresh, then snaps back).

The player sees these items only in toasts for now; showing them on the sheet is for
phase 2.

### 6. Notices (toasts for the player)

Table `notices(id INTEGER PRIMARY KEY, entity_id, kind, text, sticky, created_at, dismissed_at)`.

`fromDoc` creates one notice per DM change:

| Change | Kind | Sticky? | Example text |
|---|---|---|---|
| HP, temp HP | `hp` | no — closes after ~5 s | "DM: HP 84 → 72" |
| Inspiration | `insp` | no | "DM: you got Inspiration" |
| Death saves | `ds` | no | "DM: death saves 2 ✓ 1 ✗" |
| Item added / removed / quantity (`_inventory` only) | `item` | yes | "DM added: Potion of Healing ×2" |
| Condition added / removed, exhaustion | `cond` | yes | "DM: you are Poisoned" |
| Concentration on / off | `conc` | yes | "DM: concentration on Bless ended" |
| DM message | `msg` | yes | "💬 DM: Roll perception" |

- Non-sticky notices are only sent live (saved with `dismissed_at = created_at`).
- Sticky ones stay until dismissed, on every device: `GET /api/notices/:char` returns the
  undismissed ones; `POST /api/notices/:noticeId/dismiss` dismisses and broadcasts so
  other devices drop it. Dismissing a `msg` notice also sets that message's `sn` (seen)
  flag in `_dmMessages`, so the DM Screen shows "přečteno".

### 7. Journal frontend (`FE/src/dnd/`)

Kept as separate pieces, so phase 2 can reuse them:

- `useLiveCharacter(charId, onFields)` — opens `EventSource("/api/events")`, filters by
  `p === "chars/<charId>"` and `source === "dm"`, calls `onFields(fields)` and collects
  notices. On reconnect, refetches the character and the sticky notices.
- `<DmToasts charId>` — top-right stack (sketch below). Merges quick repeats of the same
  field within ~2 s into one toast ("HP 84 → 81", not three). Non-sticky close after ~5 s;
  sticky have ✕. On load, shows undismissed sticky notices.
- In `DND_Denik.jsx`: `onFields` updates `sheet` with `setSheet` (not `saveField`, which
  would write back) and marks those fields to highlight for ~1.5 s.
- `RadioCheckbox` (and any field component that copies `field.value` into its own state
  or ref once, like `TextField`'s `lastValue`) must follow changes to `field.value`, or
  live updates won't show. A field the player is editing right now is not overwritten
  mid-edit; it takes the new value when editing ends.
- The Vite dev proxy also forwards `/api/events` (already covered by `/api`).

```
                                   ┌───────────────────────────────┐
                                   │ 🛡 DM: HP 84 → 72         ░░░ │  ← closes by itself
                                   ├───────────────────────────────┤
                                   │ 🎒 DM added: Potion ×2      ✕ │  ← stays until ✕
                                   │ ⚠ DM: you are Poisoned      ✕ │
                                   │ 💬 DM: "Roll perception"    ✕ │
                                   └───────────────────────────────┘
```

### 8. Change in the friend's app (`dnd-web`)

- `public/index.html`, `DMB.url` (~line 6672): return the journal's sheet URL for the
  character (`<journal address>/<id>`) so "open full diary" in the DM Screen opens the
  journal. No other change; `DND_API` stays as is because nginx does the routing.

### 9. nginx

On the friend's site: `location /api/` → the journal backend (port from its config), with
`proxy_buffering off` and a long `proxy_read_timeout` for `/api/events`, as in the
friend's README. The friend's `server.js` keeps running, reachable from the journal
backend on localhost. Exact server names and ports come from the VPS config; the
deliverable includes the nginx snippet.

## Decided in conversation

- Approach A.
- Toasts for every DM change: auto-close for fields shown on the sheet, ✕ for things not shown.
- Both apps stay on the one VPS behind nginx.
- Built on `~/DnD` (`dnd2` is a test copy).
- The friend's diaries keep working; the DM Screen shows only the journal's characters.
- DM items go to the hidden `_inventory` field with a sticky toast, like conditions;
  the sheet's `equipment` field is never changed.

## Calls made without asking (easy to change)

- ~5 s auto-close; ~2 s merge window; ~1.5 s field highlight.
- Sticky notices survive reloads and dismiss across devices.
- The DM Screen also shows the player's `equipment` lines, read-only, after the DM's items.
- Hidden fields in the same `fields` table with a `_` prefix.
- DM writes only accepted for the fields the DM Screen actually edits, diffed against the
  snapshot the DM Screen last saw.
- The DM Screen lists only records with a character name, and never `dummy`.
- Routing done in nginx + the journal backend, so the friend's code changes by one line.
- The friend's picker will list journal characters (their diaries still open by link).
- Configurable values (friend's API URL, journal address, port) are environment variables.

## Left to the builder

- Exact parsing rules for `classAndLevel` and item quantities (keep them forgiving).
- Module/file layout inside `BE_dnd/` and `FE/src/`.
- Tests: the translation module and the `fromDoc` diffing get unit tests; the API and the
  pass-through get a small integration test (with a stub friend server).
