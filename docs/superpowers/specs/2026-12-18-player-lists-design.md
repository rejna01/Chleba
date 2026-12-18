# Player lists

**Why:** a player has several characters (Zeevian, the older Obr) and opens them only by typing addresses. They want
one list, the same on the phone and the PC, without showing every character to everybody. People outside the party
use the journal too, with the old sheet.

**Goals:** `/` asks for the player's name and opens `/player/Tonda`; there one can open, add, create, rename, order,
take off, delete and restore characters; a home button in both sheets.
**Non-goals:** passwords and accounts (a PIN may come later), changing a character's address, guided creation
(class, species, abilities), erasing for good.
**Anti-goals:** a list of everybody's characters anywhere, lost character data, an old address that stops working.

## What a person sees

- **`/`**: "Kdo jsi?" with one box. An unknown name asks "Hráč X ještě neexistuje. Založit?", so a typo makes no list.
  The browser remembers the player, so next time `/` goes right to the list; "Jiný hráč" there goes back to the box.
- **`/player/:name`**: lines with name, class and level; one click opens the character. ⋯ has Přejmenovat (only in this list),
  Nahoru, Dolů, Odebrat ze seznamu, Smazat postavu.
- **+ Přidat postavu** by its address. The exact address first, else the only one that differs in capitals (`Shade` and
  `shade` both exist: then it says to write it exactly). Nothing found says so and offers creating it.
- **Suggestions:** characters whose Player Name is the same as this player's (spaces and capitals aside), not on the list yet.
- **+ Nová postava:** name and address; the address is suggested from the name without accents and refused when
  taken, also in other capitals. Name and Player Name are stored, the character joins the list and opens.
- **Smazat postavu:** type the name to confirm. The character goes to **Koš** at the bottom of every list it is on,
  with Obnovit. Its address then shows "Postava je v koši" with Obnovit instead of the sheet.
- **🏠 Postavy** in the ☰ of both sheets.
- **Which sheet:** the old one, unless the player ticks "Otevírat v novém deníku" on the page (my addition: plain
  addresses always open the old sheet, so this saves the party from typing `?sheet=new`). It is stored with the player.

## How

- Tables `players(id, name, new_sheet, created_at)`, `player_characters(player_id, entity_id, label, position)` and
  `trashed(entity_id, deleted_at)`. `id` of a player is the name in NFC, with single spaces, in lower case.
- The trash is only a mark: no row of `fields` is moved or removed. A marked character isn't in the DM Screen,
  can't be written to (410) and its address stays taken.
- Each request changes one thing and answers with the whole list, so two devices don't overwrite each other.
- A character exists when it has a field that isn't empty and isn't marked.
- No request lists other people's characters. Suggestions are only for the exact player name.

**Known limit:** without a password, anyone who types "Tonda" sees and changes that list. Accepted by the user.

**Approaches:** a list in the browser (not on the phone); everybody's characters on one page (refused);
a list of the player on the server (chosen).
