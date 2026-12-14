const { createApp } = require("./app");
const db = require("./db/db");
const { hub } = require("./live/hub");
const { relayFriendEvents } = require("./live/relay");
const { listJournalIds } = require("./adapter/characters");

// ===== start =====
const PORT = process.env.PORT || 3000;
const FRIEND_API_URL = process.env.FRIEND_API_URL || "http://127.0.0.1:8080";

createApp().listen(PORT, () => {
  console.log(`Server běží na portu ${PORT}`);
});

// live updates of the friend's diaries go out on our /api/events too
relayFriendEvents(FRIEND_API_URL, hub);

// a journal id that also exists in the friend's app hides the friend's diary
fetch(FRIEND_API_URL + "/api/col?p=chars")
  .then((r) => r.json())
  .then((list) => {
    const ours = new Set(listJournalIds(db));
    const clash = list.map((x) => x.id).filter((id) => ours.has(id));
    if (clash.length)
      console.warn("Pozor: tyto postavy jsou v deníku i u kamaráda, platí deník:", clash.join(", "));
  })
  .catch(() => console.warn("Kamarádův server (" + FRIEND_API_URL + ") zatím neodpovídá."));
