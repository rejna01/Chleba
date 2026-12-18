# EP as an own currency

**Why:** one party uses EP as the currency of the Underdark, not as half a gold. Nothing may change for the others.

**What:** each character says in the coins window (Nastavení) what EP is:

- *Normální* (default): 1 EP = 1/2 gp, as before.
- *Vlastní měna* with a name (16 characters): the name replaces EP in the Coins box and the window. It never pays
  a price in other coins, never comes back as change and isn't in the gold total ("223.7 gp + 15 Underdark").
  It can be added, spent and moved. There is no exchange rate: spend one, add the other.
- *Nepoužíváme*: the EP box is hidden. While any wallet has EP (or a text that can't be read), it stays visible,
  and counts apart like an own currency.

**How:** `_wallets.ep` = `{ kind: "own", name }` or `{ kind: "off" }`; missing or unknown is normal. The amounts stay
in the field `ep` and in `coins.ep` of the wallets, so nothing is converted and the old sheet still says EP.

**Approaches:** one setting for the party (one person would change everybody's sheet); any number of own
currencies (needs new boxes, later if wanted); a setting of each character (chosen).
