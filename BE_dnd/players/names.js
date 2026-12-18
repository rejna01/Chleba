// Names of players and addresses of characters.

const PLAYER_LENGTH = 40;
const ADDRESS = /^[A-Za-z0-9_-]{1,120}$/;
const RESERVED = new Set(["player", "api", "uploads", "assets", "dummy", "dm", "dnd2"]); // in lower case

const oneLine = (text) => String(text ?? "").normalize("NFC").replace(/\s+/g, " ").trim();

// The same player however the name is typed; null when it can't be a name.
function playerKey(name) {
  if (typeof name !== "string") return null;
  const clean = oneLine(name);
  if (clean.length > PLAYER_LENGTH || /[/\\?#%]/.test(clean) || !/[\p{L}\p{N}]/u.test(clean)) return null;
  return clean.toLowerCase();
}

// Why a new character can't have this address, "" when it can (if nobody has it).
function addressProblem(id) {
  if (typeof id !== "string" || !ADDRESS.test(id)) return "Adresa může mít jen písmena bez háčků a čárek, číslice, - a _.";
  return RESERVED.has(id.toLowerCase()) ? "Tahle adresa je zabraná, zkus jinou." : "";
}

module.exports = { PLAYER_LENGTH, RESERVED, oneLine, playerKey, addressProblem };
