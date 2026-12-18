import { useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import Styles from "./Players.module.css";
import { playerLink, rememberedPlayer } from "./address.js";

// Asks who is playing; a browser that knows goes right to the list. "/?jiny" asks again.
export default function StartPage() {
  const [params] = useSearchParams();
  const [name, setName] = useState("");
  const navigate = useNavigate();
  if (rememberedPlayer() && !params.has("jiny")) return <Navigate to={playerLink(rememberedPlayer())} replace />;
  return (
    <main className={Styles.page}>
      <h1>DnD deník</h1>
      <form
        className={Styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) navigate(playerLink(name.trim()));
        }}
      >
        <label>
          Kdo jsi?
          <input autoFocus autoComplete="nickname" placeholder="Jméno hráče" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button type="submit" className={Styles.main} disabled={!name.trim()}>
          Moje postavy
        </button>
      </form>
    </main>
  );
}
