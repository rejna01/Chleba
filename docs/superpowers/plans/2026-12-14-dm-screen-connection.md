# DM Screen ⇄ Journal Connection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The friend's DM Screen shows and edits the journal's characters live, the friend's diaries keep working, and players get a toast for every DM change.

**Architecture:** The journal's Express backend (`BE_dnd/`) answers the friend's small API (`/api/col`, `/api/doc`, `/api/events`) for journal characters by translating between per-field SQLite rows and the friend's `{ s, sum }` documents, and passes every other request through to the friend's `server.js`. DM writes are diffed against the snapshot the DM Screen last saw; each change becomes a field update plus a notice, broadcast over one SSE stream. The React sheet listens to that stream, updates fields in place and shows toasts.

**Tech Stack:** Node 22 (WSL), Express 5, better-sqlite3, `node:test` + global `fetch` for tests (no new dependencies), React 19 + Vite 7.

**Spec:** `docs/superpowers/specs/2026-12-14-dm-screen-connection-design.md`

## Global Constraints

- Repo: `~/DnD` in WSL, branch `last`. Run every command from `~/DnD` inside WSL (`source ~/.nvm/nvm.sh` if `node` is missing).
- Never commit `BE_dnd/data/database.db`. Commit with explicit paths only (`git add -- <paths>`).
- **Before Task 9:** the user's uncommitted work in `FE/src/App.jsx`, `FE/src/dnd/fields/TextField.jsx`, `TextField.module.css`, `ImageField.jsx`, `ImageField.module.css` must be committed by the user (ask them). Task 9 edits two of those files.
- Do not touch `~/dnd2` or `~/DnD/BE/`.
- No new npm dependencies.
- Friend's code (`C:\Users\rejna\Documents\Programmin\dnd-web`, not a git repo) changes in exactly one place: `DMB.url` in `public/index.html`.
- Journal character = `entity_id` matching `^[a-z0-9-]+$`, non-empty `characterName`, not `dummy`.
- DM-writable S keys (only these are accepted from a DM write): `hp`, `thp`, `insp`, `ds`, `inv`, `cd`, `conc`, `concs`, `exh`, `dmm`.
- **`equipment` is never written** by anything in this work. DM items go only to the hidden `_inventory` field (sticky toast), like conditions.
- Hidden fields: `_conditions`, `_conc`, `_exh`, `_dmMessages`, `_inventory` (JSON / number in `value`).
- Pass-through body limit: 5 MB; the `/api/doc` and `/api/col` routes are mounted **before** `express.json()`.
- SSE: ping comment every 25 s, header `X-Accel-Buffering: no`.
- Toasts: non-sticky close after 5000 ms; same-field merge window 2000 ms; field highlight 1500 ms.
- Environment variables: `DB_FILE` (default `BE_dnd/data/database.db`), `FRIEND_API_URL` (default `http://127.0.0.1:8080`), `PORT` (default 3000).

## Review Focus

- **DM Screen resends stale `hp` with an unrelated change** (e.g. adds a condition right after the player healed): player's HP must stay, and only the condition toast appears. → Task 4 test `stale resend leaves player's newer value`.
- **Player is typing in a field when a DM update arrives**: the typed text must not be replaced mid-typing. → Task 9 manual check 4.
- **Friend's portrait upload (multi-MB `img/<id>` PUT)** through the pass-through must still save. → Task 6 test `passes 2 MB body through`.
- **Friend's server is down or restarts**: journal characters still load in the DM Screen and the relay reconnects. → Task 5 test `reconnects after the friend's stream ends`; Task 6 test `col chars works with friend server down`.
- **DM deletes or changes one of the player's `equipment` lines in the DM Screen**: `equipment` must stay byte-for-byte the same and no toast appears. → Task 4 test `edits to equipment lines are ignored`.

---

## File Structure

| File | Responsibility |
|---|---|
| `BE_dnd/db/db.js` (modify) | `DB_FILE` env; create `notices` table |
| `BE_dnd/adapter/inventory.js` | DM Screen item list (hidden DM items + read-only equipment lines); diff DM item edits |
| `BE_dnd/adapter/characters.js` | SQLite access: fields map, journal-character check, write fields |
| `BE_dnd/adapter/toDoc.js` | fields map → `{ s, sum }`; `parseClassAndLevel` |
| `BE_dnd/adapter/fromDoc.js` | DM's new S → field changes + notices (three-way diff) |
| `BE_dnd/live/hub.js` | SSE client set, broadcast, ping; singleton |
| `BE_dnd/live/relay.js` | follow the friend's `/api/events` and re-broadcast |
| `BE_dnd/routes/dmApi.js` | `/api/col`, `/api/doc`, `/api/events`, pass-through |
| `BE_dnd/routes/notices.js` | `/api/notices` list + dismiss |
| `BE_dnd/app.js` | `createApp()` (moved out of `server.js`) |
| `BE_dnd/server.js` (modify) | listen, start relay, id-collision warning |
| `BE_dnd/routes/fields.js`, `filesUpload.js` (modify) | broadcast player edits |
| `BE_dnd/test/*.test.js` | backend tests |
| `FE/src/dnd/live/toastQueue.js` (+ `.test.js`) | pure toast list logic |
| `FE/src/dnd/live/useLiveCharacter.js` | SSE hook |
| `FE/src/dnd/live/DmToasts.jsx`, `DmToasts.module.css` | toast stack |
| `FE/src/dnd/DND_Denik.jsx`, `fields/Field.jsx`, `RadioCheckbox.jsx`, `TextField.jsx`, `ImageField.jsx` (modify) | live updates + highlight |
| `scripts/dev-dm-proxy.js` | local stand-in for nginx |
| `docs/deploy/nginx-dm-screen.conf` | nginx snippet |

---

### Task 1: Test harness, configurable DB, notices table

**Files:**
- Modify: `BE_dnd/db/db.js`, `package.json` (root)
- Test: `BE_dnd/test/db.test.js`

**Interfaces:**
- Produces: `require("./db/db")` → better-sqlite3 instance; tables `fields` (unchanged) and
  `notices(id INTEGER PRIMARY KEY AUTOINCREMENT, entity_id TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, sticky INTEGER NOT NULL, ref TEXT, created_at INTEGER NOT NULL, dismissed_at INTEGER)`.
- Produces: `npm test` = `node --test "BE_dnd/test/**/*.test.js" "FE/src/dnd/live/**/*.test.js"`.
- Tests set `process.env.DB_FILE = ":memory:"` before the first `require` of `db.js`.

- [ ] **Step 1: Write the failing test** `db.test.js` — with `DB_FILE=":memory:"`, `sqlite_master` lists both `fields` and `notices`; inserting a notice without `ref`/`dismissed_at` works.
- [ ] **Step 2: Run** `npm test` → FAIL (no `test` script / no `notices` table).
- [ ] **Step 3: Implement** — `db.js`: `const dbFile = process.env.DB_FILE || path.join(__dirname, "../data/database.db")` (same file as today when started from `BE_dnd/`); add `CREATE TABLE IF NOT EXISTS notices …`. Root `package.json`: add `"scripts": { "test": … }`.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `git add -- package.json BE_dnd/db/db.js BE_dnd/test/db.test.js && git commit -m "Test harness, DB_FILE and notices table"`

### Task 2: DM inventory (hidden items + read-only equipment)

**Files:**
- Create: `BE_dnd/adapter/inventory.js`
- Test: `BE_dnd/test/inventory.test.js`

**Interfaces:**
- Produces: `parseEquipment(text) → Array<{ n: string, q: number }>` — display only.
- Produces: `buildInv(hidden: Item[], equipmentText: string) → SInvItem[]` = hidden items (copied, with their `iid`) then equipment lines as `{ n, q, iid: "eq" + i, ro: true }`.
- Produces: `diffInventory(hidden: Item[], snapInv: SInvItem[], newInv: SInvItem[], newIid: () => string) → { hidden: Item[], events: Array<{ type: "add"|"remove"|"qty", n: string, q?: number, from?: number, to?: number }> }`
  where `Item = { iid, n, q, k?, kd?, t? }`.

Quantity regex (trailing): `/^(.*?)\s*(?:[x×]\s*(\d+)|\((\d+)\))\s*$/i`; empty lines skipped; `null`/`undefined` → `[]`.

Diff rules (by `iid`, relative to the current `hidden`): items in `newInv` without `iid` → add (`{ iid: newIid(), n, q: q || 1, k, kd, t }`, appended); a hidden `iid` present in `snapInv` but absent from `newInv` → remove; a hidden `iid` whose `q` in `newInv` differs from its `q` in `snapInv` → set `q` (q ≤ 0 → remove). Items with `iid` starting `"eq"` or `ro: true` are ignored. Hidden items not in `snapInv` (added since the DM's read) are kept.

- [ ] **Step 1: Write failing tests:**
  - `parseEquipment("Rope\nPotion of Healing x2\n\nTorch ×3\nRations (5)")` → `[{n:"Rope",q:1},{n:"Potion of Healing",q:2},{n:"Torch",q:3},{n:"Rations",q:5}]`; `parseEquipment(undefined)` → `[]`
  - `buildInv([{iid:"a1",n:"Gem",q:1}], "Rope\nTorch x3")` → `[{iid:"a1",n:"Gem",q:1},{n:"Rope",q:1,iid:"eq0",ro:true},{n:"Torch",q:3,iid:"eq1",ro:true}]`
  - add: hidden `[]`, snap `buildInv([], "Rope")`, new = snap + `{n:"Potion of Healing",q:2,k:"p1",kd:"i",t:""}`, `newIid = () => "x1"` → hidden `[{iid:"x1",n:"Potion of Healing",q:2,k:"p1",kd:"i",t:""}]`, events `[{type:"add",n:"Potion of Healing",q:2}]`
  - remove: hidden `[{iid:"a1",n:"Gem",q:1}]`, snap `buildInv(hidden,"Rope")`, new without `a1` → hidden `[]`, events `[{type:"remove",n:"Gem"}]`
  - qty: `a1` q 1 → 3 → hidden q 3, events `[{type:"qty",n:"Gem",from:1,to:3}]`
  - `edits to eq lines are ignored`: new without `eq0`, or with `eq0` q changed → hidden unchanged, events `[]`
  - hidden item `b2` added by someone after the DM's read (not in snap, not in new) → kept
- [ ] **Step 2: Run** `npm test` → FAIL (module missing).
- [ ] **Step 3: Implement** `inventory.js`.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `git add -- BE_dnd/adapter/inventory.js BE_dnd/test/inventory.test.js && git commit -m "DM inventory: hidden items and read-only equipment"`

### Task 3: Fields → DM Screen document

**Files:**
- Create: `BE_dnd/adapter/characters.js`, `BE_dnd/adapter/toDoc.js`
- Test: `BE_dnd/test/toDoc.test.js`, `BE_dnd/test/characters.test.js`

**Interfaces:**
- Consumes: `buildInv` (Task 2); `db` (Task 1).
- Produces (`characters.js`):
  - `getFieldsMap(db, id) → Record<string,string>` (all rows incl. `_` fields)
  - `isJournalCharacter(db, id) → boolean`
  - `listJournalIds(db) → string[]` (sorted)
  - `writeFields(db, id, changes: Record<string,string>) → void` (one transaction, `INSERT OR REPLACE`)
- Produces (`toDoc.js`):
  - `DM_KEYS = ["hp","thp","insp","ds","inv","cd","conc","concs","exh","dmm"]`
  - `parseClassAndLevel(text) → { cls, sub, lvl: number }`
  - `buildS(fields) → object` (state S)
  - `toDoc(fields) → { s: string, sum: object }`; `sum._dm` = the DM_KEYS values of S (deep copy).

Mapping exactly as the spec's table (§3). S value types follow the friend's diary: `lvl`, `str`…`cha`, `hp`, `thp`, `exh` are strings; `hpm`, `pb` numbers; `sv0..5`, `insp`, `conc` booleans; `ds` array of `"p"`/`"f"` (all `p`s then all `f`s, max 5); `inv` = `buildInv(JSON.parse(fields._inventory || "[]"), fields.equipment)`; `sp` = `[{n, l, c:false, t:""}]` from `cantrips1..8` (l 0) then `spellLevel{L}Spells{N}` (l L), non-empty only. Missing/invalid JSON in `_` fields → `[]` / `{on:false,spell:""}` / `"0"`.
`sum` = `{ nm, cls, sub, spc, lvl:number, pb, ac, init, spd, hp, hpm, thp, ab:{str..cha numbers, default 10}, sv:[6 bools], atk:[{n,hit,dmg}] (non-empty weapon names only), feat:[], dc, sat, _dm }`.

- [ ] **Step 1: Write failing tests** — `parseClassAndLevel`: `"Druid 9"` → `{cls:"Druid",sub:"",lvl:9}`; `"Druid (Stars) 9"` → `{cls:"Druid",sub:"Stars",lvl:9}`; `"Fighter 5 / Wizard 2"` → `{cls:"Fighter / Wizard",sub:"",lvl:7}`; `""` → `{cls:"?",sub:"",lvl:1}`.
  `toDoc` with fields `{characterName:"Parn", classAndLevel:"Druid (Stars) 9", race:"Human", strength:"9", wisdom:"20", strengthCheckbox:"1.0", wisdomCheckbox:"2.0", proeficiencyBonus:"4", armorClass:"15", initiative:"+1", Speed:"30 ft", currentHitPointsMaximum:"84", currentHitPoints:"72", temporaryHitPoints:"", inspiration:"1", deathSavesCheckboxSuccess1:"1.0", deathSavesCheckboxFailure1:"1.0", deathSavesCheckboxFailure2:"1.0", weaponName1:"Dagger", weaponAttackBonus1:"+4", weaponDamage1:"1d4 piercing", cantrips1:"Guidance", spellLevel1Spells1:"Bless", spellSaveDC:"16", spellAttackBonus:"+8", equipment:"Rope\nPotion x2", _conditions:'[{"n":"Poisoned"}]', _conc:'{"on":true,"spell":"Bless"}', _exh:"1", _dmMessages:"[]"}` → `JSON.parse(s)` has `nm:"Parn", cls:"Druid", sub:"Stars", lvl:"9", spc:"Human", str:"9", sv0:true, sv1:false, sv4:true, pb:4, hpm:84, hp:"72", thp:"", insp:true, ds:["p","f","f"], inv:[{n:"Rope",q:1,iid:"eq0",ro:true},{n:"Potion",q:2,iid:"eq1",ro:true}], sp:[{n:"Guidance",l:0,c:false,t:""},{n:"Bless",l:1,c:false,t:""}], cd:[{n:"Poisoned"}], conc:true, concs:"Bless", exh:"1", dmm:[]`; `sum` has `lvl:9, ac:"15", init:"+1", spd:"30 ft", hpm:84, ab.str:9, ab.wis:20, ab.dex:10, sv:[true,false,false,false,true,false], atk:[{n:"Dagger",hit:"+4",dmg:"1d4 piercing"}], dc:"16", sat:"+8"` and `sum._dm` deep-equals the S values of `DM_KEYS`.
  `characters.test.js` (`DB_FILE=":memory:"`): rows for `parn` (with `characterName`), `dummy` (with name), `empty` (only `strength`), `Bad_Id` (with name) → `listJournalIds` = `["parn"]`; `isJournalCharacter(db,"dummy") === false`; `writeFields` then `getFieldsMap` round-trips.
- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** `characters.js` and `toDoc.js`.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `git add -- BE_dnd/adapter/characters.js BE_dnd/adapter/toDoc.js BE_dnd/test/toDoc.test.js BE_dnd/test/characters.test.js && git commit -m "Translate journal fields to DM Screen document"`

### Task 4: DM write → changes + notices

**Files:**
- Create: `BE_dnd/adapter/fromDoc.js`
- Test: `BE_dnd/test/fromDoc.test.js`

**Interfaces:**
- Consumes: `buildS`, `DM_KEYS` (Task 3); `diffInventory` (Task 2).
- Produces: `fromDoc(newS, sentSum, fields, newIid = randomId) → { changes: Record<string,string>, notices: Notice[] }`
  where `Notice = { kind: "hp"|"insp"|"ds"|"item"|"cond"|"conc"|"msg", field: string|null, label: string|null, from: string|null, to: string|null, text: string, sticky: boolean, ref: string|null }`.

Rule: `cur = buildS(fields)`; `snap = sentSum?._dm ?? pick(cur, DM_KEYS)`. For each DM key, if `deepEqual(newS[k], snap[k])` skip; otherwise it's a DM change, written relative to `cur` (inventory: `diffInventory(JSON.parse(fields._inventory || "[]"), snap.inv, newS.inv, newIid)`). No notice when the resulting value equals `cur`. Never produces a change for `equipment`.

Field writes and notice texts (exact copy):

| Key | Field write | Notice |
|---|---|---|
| `hp` | `currentHitPoints = String(newS.hp)` | hp, field `currentHitPoints`, label `"HP"`, `"DM: HP {from} → {to}"`, not sticky |
| `thp` | `temporaryHitPoints = newS.thp` (`""` for 0) | hp, field `temporaryHitPoints`, label `"temp HP"`, `"DM: temp HP {from} → {to}"` (empty shown as `0`), not sticky |
| `insp` | `inspiration = newS.insp ? "1" : ""` | insp, `"DM: you got Inspiration"` / `"DM: Inspiration used"`, not sticky |
| `ds` | `deathSavesCheckboxSuccess1..3`, `Failure1..3` = `"1.0"` for the first *count* boxes, else `"0.0"` | ds, field `"deathSaves"`, `"DM: death saves {p} ✓ {f} ✗"`, not sticky |
| `inv` | `_inventory = JSON(result.hidden)` (only if events) | item, sticky, one per event: `"DM added: {n} ×{q}"` (`×{q}` only if q>1), `"DM removed: {n}"`, `"DM: {n} ×{from} → ×{to}"` |
| `cd` | `_conditions = JSON` | cond, sticky, per added name `"DM: you are {n}"`, per removed `"DM: {n} removed"` |
| `exh` | `_exh = String` | cond, sticky, `"DM: exhaustion {from} → {to}"` |
| `conc`/`concs` | `_conc = JSON {on, spell}` | conc, sticky, on: `"DM: concentrating on {spell}"`, off: `"DM: concentration on {spell} ended"` |
| `dmm` | `_dmMessages = JSON (last 200)` | msg, sticky, ref = message `i`, for each new message with `f === "dm"`: `"💬 DM: {t}"` |

- [ ] **Step 1: Write failing tests** (base fields = Task 3's fixture; `doc = toDoc(F)`, `S0 = JSON.parse(doc.s)`):
  - hp: `{...S0, hp:"60"}` → changes `{currentHitPoints:"60"}`, notices `[{kind:"hp",field:"currentHitPoints",label:"HP",from:"72",to:"60",text:"DM: HP 72 → 60",sticky:false,ref:null}]`
  - `stale resend leaves player's newer value`: fields F2 = F with `currentHitPoints:"80"`; `fromDoc({...S0, cd:[{n:"Poisoned"},{n:"Prone"}]}, doc.sum, F2)` → changes only `_conditions`, one notice `"DM: you are Prone"`
  - non-DM key ignored: `{...S0, nm:"X"}` → `{changes:{}, notices:[]}`
  - condition removed → `"DM: Poisoned removed"`; exh `"1"`→`"2"` → `"DM: exhaustion 1 → 2"`
  - conc off → `_conc` `{"on":false,"spell":"Bless"}`, `"DM: concentration on Bless ended"`
  - message `{i:"m1",f:"dm",t:"Roll perception",at:1}` added → notice `{kind:"msg",ref:"m1",text:"💬 DM: Roll perception",sticky:true}`
  - inventory add `{n:"Potion of Healing",q:2}` (no `iid`), `newIid = () => "x1"` → changes exactly `{_inventory: '[{"iid":"x1","n":"Potion of Healing","q":2}]'}` (key order as written; no `equipment` key), notice `{kind:"item",text:"DM added: Potion of Healing ×2",sticky:true}`
  - `edits to equipment lines are ignored`: `inv` with `eq0` removed, and with `eq1` q changed → each `{changes:{}, notices:[]}`
  - insp false→true → `inspiration:"1"`, `"DM: you got Inspiration"` (fixture with `inspiration:""`)
  - thp `""`→`"5"` → `"DM: temp HP 0 → 5"`
  - ds `["p","p","f"]` → Success1/2 `"1.0"`, Success3 `"0.0"`, Failure1 `"1.0"`, Failure2/3 `"0.0"`, `"DM: death saves 2 ✓ 1 ✗"`
  - no `sentSum._dm` → compares with current values (hp change still detected)
- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** `fromDoc.js`.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `git add -- BE_dnd/adapter/fromDoc.js BE_dnd/test/fromDoc.test.js && git commit -m "Diff DM writes into field changes and notices"`

### Task 5: SSE hub and friend relay

**Files:**
- Create: `BE_dnd/live/hub.js`, `BE_dnd/live/relay.js`
- Test: `BE_dnd/test/live.test.js`

**Interfaces:**
- Produces: `createHub() → { add(res), broadcast(obj), sendRaw(dataString), size() }`; `module.exports.hub` = one shared instance. `add` writes SSE headers (`text/event-stream`, `Cache-Control: no-store`, `X-Accel-Buffering: no`) and `": hello\n\n"`, removes the client on `close`; a 25 s interval writes `": ping\n\n"` (`unref()` the timer).
- Produces: `relayFriendEvents(friendUrl, hub, { retryMs = 3000 } = {}) → stop()` — `fetch(friendUrl + "/api/events")`, reads the stream, for each `data: …` line calls `hub.sendRaw(payload)` unchanged; on end/error waits `retryMs` and reconnects until `stop()`.

- [ ] **Step 1: Write failing tests** with a stub friend `http` server on port 0 whose `/api/events` writes `data: {"p":"chars/shade"}\n\n` then ends; and a fake hub recording `sendRaw` calls:
  - relays `{"p":"chars/shade"}`
  - `reconnects after the friend's stream ends` (with `retryMs: 50`, stub sees ≥ 2 connections, hub gets the payload twice)
  - `createHub` broadcast: a fake `res` (object with `writeHead`, `write`, `on`) receives `data: {"p":"x"}\n\n`
- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** `hub.js`, `relay.js`.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `git add -- BE_dnd/live BE_dnd/test/live.test.js && git commit -m "SSE hub and friend event relay"`

### Task 6: Friend API in the journal backend

**Files:**
- Create: `BE_dnd/routes/dmApi.js`, `BE_dnd/app.js`
- Modify: `BE_dnd/server.js`, `BE_dnd/routes/fields.js`, `BE_dnd/routes/filesUpload.js`
- Test: `BE_dnd/test/dmApi.test.js`

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces: `createApp() → express app` (reads `FRIEND_API_URL` at call time; mounts `dmApi` router at `/api` **before** `express.json()`, then the existing middleware/routes, `/uploads`, error handler). `server.js`: `createApp().listen(PORT)`, `relayFriendEvents(FRIEND_API_URL, hub)`, and at start-up fetches the friend's `col?p=chars` and `console.warn`s any id also in `listJournalIds`.
- Event shapes broadcast via `hub.broadcast`:
  - DM write: `{ p: "chars/<id>", source: "dm", fields: changes, notices: [Notice & { id: number, createdAt: number }] }`
  - player write (`PUT /api/fields`, image upload, image delete): `{ p: "chars/<id>", source: "player", fields: { [nameOfField]: value } }`

Routing table: the spec §1. `PUT chars/<journal id>`: body read raw (≤ 5 MB) and `JSON.parse`d; `fromDoc(JSON.parse(body.s), body.sum, fields)`; in one transaction `writeFields` + insert each notice into `notices` (non-sticky with `dismissed_at = created_at`); respond `{ ok: true }`; broadcast only if there are changes. Pass-through: `fetch(FRIEND_API_URL + req.originalUrl, { method, headers: { "content-type" }, body })`, copy status, content-type and body; friend unreachable → 502 `{ error: "friend server unavailable" }`. `GET col?p=chars` never contacts the friend.

- [ ] **Step 1: Write failing tests** (`DB_FILE=":memory:"`; seed `parn` with Task 3's fixture and `dummy` with a name; stub friend server on port 0 recording requests: `GET /api/col?p=chars` → `[{id:"shade",data:{s:"{}"}}]`, everything else → `{friend:true, method, url, bodyLength}`; `FRIEND_API_URL` = stub; app on port 0; helper that reads SSE events from `/api/events` with fetch):
  - `GET /api/col?p=chars` → ids `["parn"]`
  - `col chars works with friend server down` (stub closed) → still `["parn"]`
  - `GET /api/doc?p=chars/parn` → `exists:true`, parsed `s.nm === "Parn"`
  - `GET /api/doc?p=chars/shade` and `GET /api/col?p=img` → stub's `{friend:true,…}`
  - `passes 2 MB body through`: `PUT /api/doc?p=img/shade` with a 2 MB JSON body → 200, stub `bodyLength` = sent length
  - `PUT /api/doc?p=chars/parn` with `{s: JSON.stringify({...S0, hp:"60"}), sum}` → `{ok:true}`; `getFieldsMap(db,"parn").currentHitPoints === "60"`; SSE event `{p:"chars/parn",source:"dm",fields:{currentHitPoints:"60"}}` with one `hp` notice that has numeric `id` and `createdAt`
  - `DELETE /api/doc?p=chars/parn` → 405
  - `PUT /api/fields {id:"parn",nameOfField:"currentHitPoints",value:"50"}` → SSE `{p:"chars/parn",source:"player",fields:{currentHitPoints:"50"}}`
- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** `dmApi.js`, `app.js`; slim `server.js`; add the broadcasts to `fields.js` and `filesUpload.js` (upload: `{[nameOfField]: publicUrl}`, delete: `{[nameOfField]: ""}`).
- [ ] **Step 4: Run** `npm test` → PASS. Also `cd BE_dnd && node server.js` starts and logs the port.
- [ ] **Step 5: Commit** `git add -- BE_dnd/app.js BE_dnd/server.js BE_dnd/routes BE_dnd/test/dmApi.test.js && git commit -m "Serve the DM Screen API from the journal backend"`

### Task 7: Sticky notices API

**Files:**
- Create: `BE_dnd/routes/notices.js` (mounted in `app.js` at `/api/notices`)
- Test: `BE_dnd/test/notices.test.js`

**Interfaces:**
- Produces: `GET /api/notices/:char` → undismissed sticky notices, oldest first: `[{ id, kind, text, sticky: true, ref, createdAt }]`.
- Produces: `POST /api/notices/:noticeId/dismiss` → `{ ok: true }` (404 if unknown); sets `dismissed_at`; if `kind === "msg"` sets `sn: true` on the message with `i === ref` in `_dmMessages`; broadcasts `{ p: "chars/<id>", source: "player", dismissed: [noticeId] }` (no `fields` — hidden fields never go to the sheet; the DM Screen refetches on `p` and sees `sn`).

- [ ] **Step 1: Write failing tests** (setup as Task 6): DM PUT adding condition Prone and changing hp → `GET /api/notices/parn` returns only the cond notice `"DM: you are Prone"`; dismiss it → `GET` returns `[]` and SSE gets `{dismissed:[id]}`; DM PUT adding message `m1` then dismissing its notice → `_dmMessages` entry `m1` has `sn: true`; dismiss unknown id → 404.
- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** `notices.js`, mount in `app.js`.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `git add -- BE_dnd/routes/notices.js BE_dnd/app.js BE_dnd/test/notices.test.js && git commit -m "Sticky DM notices: list and dismiss"`

### Task 8: Toast list logic

**Files:**
- Create: `FE/src/dnd/live/toastQueue.js`
- Test: `FE/src/dnd/live/toastQueue.test.js` (ESM; runs under `npm test`)

**Interfaces:**
- Produces: `MERGE_MS = 2000`, `TTL_MS = 5000`
- Produces: `addNotice(list, notice) → list` — notice as in Task 6 events (`createdAt` in ms). Non-sticky with a `field`: if the newest item with the same `kind` + `field` is non-sticky and `notice.createdAt - item.createdAt <= MERGE_MS`, replace it in place with `{ ...notice, id: item.id, from: item.from, text }` where for `kind === "hp"` `text = "DM: " + label + " " + from + " → " + notice.to`, else `notice.text`. Otherwise append. Duplicate `id` → ignored.
- Produces: `removeNotice(list, id) → list`; `expiredIds(list, now) → id[]` (non-sticky with `now - createdAt >= TTL_MS`).

- [ ] **Step 1: Write failing tests:** hp 84→83 at 0 then 83→82 at 1000 → one item, `from:"84"`, `to:"82"`, `text:"DM: HP 84 → 82"`, first id kept, `createdAt:1000`; then 82→81 at 3500 → second item; `temporaryHitPoints` not merged with `currentHitPoints`; sticky never merged; duplicate id ignored; `expiredIds` at 6000 returns only the non-sticky item from 1000.
- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** `toastQueue.js`.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `git add -- FE/src/dnd/live/toastQueue.js FE/src/dnd/live/toastQueue.test.js && git commit -m "Toast list merge and expiry"`

### Task 9: Live sheet and toasts

**Prerequisite:** the user's uncommitted FE work is committed (Global Constraints).

**Files:**
- Create: `FE/src/dnd/live/useLiveCharacter.js`, `FE/src/dnd/live/DmToasts.jsx`, `FE/src/dnd/live/DmToasts.module.css`
- Modify: `FE/src/dnd/DND_Denik.jsx`, `FE/src/dnd/DND_Denik.module.css`, `FE/src/dnd/fields/Field.jsx`, `RadioCheckbox.jsx`, `TextField.jsx`, `ImageField.jsx`

**Interfaces:**
- Consumes: Task 8; events from Tasks 6–7; `GET /api/notices/:char`, `POST /api/notices/:id/dismiss`.
- Produces: `useLiveCharacter(charId, { onFields, onReconnect }) → { notices, dismiss(id) }` — `EventSource("/api/events")`; ignores events whose `p !== "chars/" + charId`; `source === "dm"` → `onFields(fields)` and `addNotice` each notice; any event with `dismissed` → `removeNotice`; loads sticky notices on mount and on every reconnect (and calls `onReconnect`); a 1 s interval drops `expiredIds`; `dismiss(id)` removes locally and, for sticky, POSTs dismiss.
- Produces: `<DmToasts notices onDismiss />` — fixed top-right stack; sticky items show a `✕` button (`aria-label="Zavřít"`); non-sticky show a shrinking 5 s bar; icons: hp 🛡, insp ✨, ds 💀, item 🎒, cond ⚠, conc 🔮, msg (text already has 💬).
- `DND_Denik.jsx`: `onFields` → `setSheet(prev => …)` setting `value` for those field ids (not `saveField`), and adds them to a `flash` set cleared after 1500 ms; `onReconnect` → refetch `/api/fields/${char}`; passes `flash={flash.has(field.id)}` to `Field`; renders `<DmToasts>`.
- `Field.jsx`: wraps the field content inside `foreignObject` in `<div className={flash ? Styles.flash : undefined}>` (1.5 s gold outline/background fade).
- `RadioCheckbox`, `ImageField`: keep local state in sync with `field.value` (`useEffect` on `field.value`).
- `TextField`: while `editing`, the editable div shows the value captured when editing started (not live `field.value`); `lastValue.current` follows `field.value` whenever not editing; on blur, unchanged text → no save (so the DM's newer value shows).

- [ ] **Step 1: Implement** the hook, toasts and the component changes above.
- [ ] **Step 2: Verify build** `cd FE && npm run lint && npm run build` → no errors (warnings that existed before are fine).
- [ ] **Step 3: Manual check** (backend on 3000, `cd FE && npm run dev`, open `/parn` in two tabs; use `curl -X PUT 'http://localhost:3000/api/doc?p=chars/parn'` with a modified doc to act as the DM):
  1. hp change → field updates and flashes in both tabs, toast "DM: HP 72 → 60" closes after ~5 s
  2. three quick hp changes → one toast
  3. condition added → sticky toast; ✕ in tab A removes it in tab B; reload keeps nothing
  4. typing in `currentHitPoints` while a DM hp change arrives → typed text is not replaced; blur saves it
  5. checkbox (death save) set by DM → checkbox updates without reload
- [ ] **Step 4: Commit** `git add -- FE/src/dnd/live FE/src/dnd/DND_Denik.jsx FE/src/dnd/DND_Denik.module.css FE/src/dnd/fields/Field.jsx FE/src/dnd/fields/RadioCheckbox.jsx FE/src/dnd/fields/TextField.jsx FE/src/dnd/fields/ImageField.jsx && git commit -m "Live DM updates and toasts on the sheet"`

### Task 10: Friend's link, nginx, end-to-end

**Files:**
- Create: `scripts/dev-dm-proxy.js`, `docs/deploy/nginx-dm-screen.conf`
- Modify (outside the repo): `C:\Users\rejna\Documents\Programmin\dnd-web\public\index.html`, `DMB.url` (~line 6672)

**Interfaces:**
- `scripts/dev-dm-proxy.js`: plain `http` server on `DEV_PROXY_PORT` (default 8081): `/api/*` → `http://127.0.0.1:3000`, everything else → `http://127.0.0.1:8080`; streams responses (SSE must work).
- `DMB.url: (id) => JOURNAL_URL + "/" + id` with `var JOURNAL_URL = "<journal address>"` declared right above `window.DMB` — **ask the user for the journal's public address** before editing.
- `nginx-dm-screen.conf`: on the friend's site, `location /api/events { proxy_pass http://127.0.0.1:3000; proxy_http_version 1.1; proxy_set_header Connection ""; proxy_buffering off; proxy_read_timeout 1h; }` and `location /api/ { proxy_pass http://127.0.0.1:3000; client_max_body_size 6m; }`, with a comment that the friend's `server.js` keeps listening on 8080 and the journal backend needs `FRIEND_API_URL=http://127.0.0.1:8080`.

- [ ] **Step 1: Write** the proxy, the nginx snippet, and the `DMB.url` change.
- [ ] **Step 2: End-to-end check:** friend's `node server.js` (8080, with a copy of its data dir via `DATA_DIR`), journal backend (3000), FE dev server, `node scripts/dev-dm-proxy.js`; open `http://localhost:8081/#dm`:
  1. DM Screen lists `parn` (journal), not Shade/Zeevian/Keryth
  2. DM −10 HP → journal tab updates + toast; DM sends a message → sticky toast; dismissing it shows "přečteno" in the DM Screen
  3. player edits HP in the journal → DM Screen updates within ~2 s
  4. `http://localhost:8081/#shade` opens and saves the friend's diary
  5. "open full diary" in the DM Screen opens the journal sheet
- [ ] **Step 3: Run** `npm test` → all PASS.
- [ ] **Step 4: Commit** `git add -- scripts/dev-dm-proxy.js docs/deploy/nginx-dm-screen.conf && git commit -m "Dev proxy and nginx snippet for the DM Screen"`; tell the user the friend's `index.html` was changed locally and must be deployed with the nginx change.
