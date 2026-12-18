import { Route, Routes } from "react-router-dom";

import NotFoundPage from "./pages/NotFoundPage";
import CreatePage from "./players/create/CreatePage.jsx";
import PlayerPage from "./players/PlayerPage.jsx";
import StartPage from "./players/StartPage.jsx";
import SheetSwitch from "./sheet/SheetSwitch.jsx";
import DND_Help from "./dnd/DND_Help.jsx";

function App() {
  return (
    <Routes>
      <Route path=":char" element={<SheetSwitch />} />
      <Route path="dnd2" element={<DND_Help />} />
      <Route path="/" element={<StartPage />} />
      <Route path="player" element={<StartPage />} />
      <Route path="player/:name" element={<PlayerPage />} />
      <Route path="player/:name/nova" element={<CreatePage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default App;
