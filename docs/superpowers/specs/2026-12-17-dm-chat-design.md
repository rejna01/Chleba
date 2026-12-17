# Chat with the DM — design

Part 2 of the automatic fields, the last item the user named for it ("chat with DM"). The friend's diary
has it; the DM Screen already shows the whole conversation, so only the player's side is missing.
The details below are **my calls** unless the text says otherwise. Status: waiting for approval.

## Intent

Today the DM writes to a player and the player sees a toast, which they can only close. The DM learns
"přečteno, bez reakce" and nothing more. The player can't answer, can't start, and can't find an old
message again. All of that is kept on our server already, and the DM Screen already draws answers (👍 👎 ❓),
the players' messages and an alert when one comes.

## Goals

- The player reads the whole conversation, writes to the DM and reacts to the DM's messages.
- The DM sees it in the DM Screen within a second or two, and nothing changes in the friend's code.
- No message is lost: not by two people writing at once, nor by a lost connection.

## Non-goals

- Chat between players, pictures, dice, editing or deleting own messages (the DM can delete any).
- A mark "the DM has read it": the DM Screen doesn't say so.
- A chat box or page in the layouts. The window opens over any page; a page type can come with Notes.
- Emanations: they share nothing with chat and get their own small design.
- Passwords: as everywhere in the journal, who opens a character's address reads its chat.

## What the player sees

**Toast of a DM message** gets three reactions and a way to answer. A reaction closes it and reaches the DM.
✕ stays "read, no reaction". The old sheet gets the reactions too; "Odpovědět" is only in the new one.

```
💬 DM: Hoď si na Perception          ✕
   [👍] [👎] [❓]        [Odpovědět]
```

**Button** "💬 Chat s DM" at the top right of the sheet, with the number of unread messages. It has to be
visible, so it isn't only in ☰; it is there too. Not shown while arranging the layout.

**Window** like Tahák: over the sheet, can be moved and resized, from the bottom on a phone. It remembers its own place.

```
┌ Chat s DM ───────────────── ✕ ┐
│ ───── Session 4 · 12. 12. ─── │
│ DM: Hoď si na Perception      │
│     18:02 · [👍] [👎] [❓]    │
│            Mám 17. Co vidím?  │
│                    Ty · 18:03 │
├───────────────────────────────┤
│ Napiš zprávu DMovi…  [Odeslat]│
└───────────────────────────────┘
```

- Enter sends, Shift+Enter makes a new line. At most 2,000 characters.
- It opens at the newest message. A new one scrolls the list only if the player was at the end.
- One reaction per message. It can be changed later (the friend's diary locks it), because a mis-click is easy on a phone.
- Reading: messages shown in the open window on a visible browser tab count as read, so their toasts
  close on every device and the DM sees "přečteno".
- While the window is open, DM messages come only there, not as toasts too.
- The text being written stays when the window is closed or sending fails. A failure says
  "Neodesláno. Zkus to znovu." Sending again never makes two messages.
- The DM Screen lists only characters of its party. For any other the window says
  "DM tuhle postavu ve svém DM Screenu nemá, zprávu neuvidí." Sending still works.

**Zakázat editaci** protects the sheet's values. Chat writes none of them, so it works when locked too.

## How it is stored

The same hidden list `_dmMessages`, at most 200 messages, in the friend's form:
`{ i, f: "dm" | "pl" | "ses", t, at, sn?, r?: "u" | "d" | "q", ra? }`. No new field and no change of existing data.

### Approaches

- **A. Own small API for messages (chosen).** The server adds one message, one reaction or one read mark to
  the list it has now. Nobody sends the whole list, so writing at once can't lose anything.
- **B. Let the sheet save `_dmMessages` like `_conditions`.** Less server code, but each side would send up
  to 200 messages for one 👍, with conflicts exactly when people chat quickly.
- **C. A table of messages.** Cleaner, but needs a move of the data and the DM Screen needs the list anyway.

### The server

| Request | What it does |
|---|---|
| `GET /api/messages/:char` | `{ messages, dm }`; `dm`: the character is in the DM Screen's party |
| `POST /api/messages/:char` `{ i, t }` | adds the player's message; the same `i` again changes nothing |
| `POST /api/messages/:char/seen` `{ ids }` | marks DM messages read, closes their toasts |
| `POST /api/messages/:char/:i/react` `{ r }` | stores the reaction, marks read, closes the toast |

Every change broadcasts `{ p, source: "player", messages: true, dismissed? }`: the DM Screen reads the character
again, open sheets fetch the messages again. Times are the server's.

**The DM's side must merge.** Now the DM Screen's list replaces ours whole. If a player writes while the DM
does, the DM's older list would delete the player's message, or its reaction. As with conditions, only what
differs from the list the DM Screen got is the DM's change: its new messages are added, what it deleted is
deleted, everything else stays as it is now. A deleted message also closes its toast.

The event after a DM's write no longer carries the text of all messages (it goes to every open sheet); it says
`messages: true` instead. The toast keeps its own text.

## Constraints

- `equipment`, `_inventory`, `_dm` are never written by this; `_dmMessages` still can't be saved through `/api/fields`.
- Friend's code unchanged; friend's own diaries keep working.
- Titles and game terms English, buttons and messages Czech. Layouts and arranged views don't change.
- Message text is shown as text, never as HTML.
