import Frame from "../ui/Frame.jsx";
import Shield from "../ui/Shield.jsx";
import Portrait from "../fields/Portrait.jsx";
import { Text, Tick, Labelled } from "./parts.jsx";
import { labelOf } from "./labels.js";
import { coinsText } from "../coins/money.js";
import { coinsShown } from "../coins/wallets.js";

export function LabelledSection(p) {
  const wide = p.section.props?.wide || [];
  const banner = p.section.props?.banner;
  return (
    <Frame title={p.section.title}>
      {banner && (
        <label className="sheet-banner">
          <Text p={p} id={banner} className="sheet-banner-input" />
          <span className="sheet-label">{labelOf(p, banner)}</span>
        </label>
      )}
      <div className="sheet-labelled-grid">
        {p.section.fields.filter((id) => id !== banner).map((id) => (
          <div key={id} className={wide.includes(id) ? "sheet-span-all" : ""}>
            {id === "classAndLevel" && p.onPickClass && p.editable ? (
              <div className="sheet-with-button">
                <Labelled p={p} id={id} />
                <button type="button" className="sheet-add" title="Vybrat povolání z knih" onClick={p.onPickClass}>
                  Vybrat
                </button>
              </div>
            ) : id === "level" && p.onLevelUp && p.editable ? (
              <div className="sheet-with-button">
                <Labelled p={p} id={id} />
                <button type="button" className="sheet-add" disabled={Boolean(p.levelUpProblem)} title={p.levelUpProblem || undefined} onClick={p.onLevelUp}>
                  Level up
                </button>
              </div>
            ) : (
              <Labelled p={p} id={id} />
            )}
          </div>
        ))}
      </div>
    </Frame>
  );
}

export function StatSection(p) {
  const id = p.section.fields[0];
  const input = <Text p={p} id={id} className="sheet-big" />;
  return (
    <Frame title={p.section.title} variant={p.section.props?.shape} fill>
      {p.section.props?.shape === "shield" ? <Shield>{input}</Shield> : input}
    </Frame>
  );
}

export function LongtextSection(p) {
  const [main, ...extra] = p.section.fields;
  return (
    <Frame title={p.section.title}>
      <Text p={p} id={main} tooltips />
      {extra.map((id) => (
        <Labelled key={id} p={p} id={id} />
      ))}
    </Frame>
  );
}

export function InspirationSection(p) {
  return (
    <Frame title={p.section.title} fill>
      <div className="sheet-row sheet-center">
        <Tick p={p} id={p.section.fields[0]} label={p.section.title} />
      </div>
    </Frame>
  );
}

export function PortraitSection(p) {
  const id = p.section.fields[0];
  return (
    <Frame title={p.section.title}>
      <Portrait id={id} value={p.values[id]} editable={p.editable} charId={p.charId} />
    </Frame>
  );
}

// `p.coins`: readWallets with onOpen, which is missing without editing and while arranging boxes.
export function CoinsSection(p) {
  const { wallets, ep, onOpen } = p.coins;
  const shown = coinsShown(p.coins);
  const fields = p.section.fields.filter((id) => shown.includes(id));
  const button = onOpen && (
    <button type="button" className="sheet-mini sheet-corner" aria-label="Přidat nebo utratit mince" title="Přidat nebo utratit mince, peněženky" onClick={() => onOpen()}>
      ±
    </button>
  );
  return (
    <Frame title={p.section.title} corner={button}>
      <div className="sheet-coins" style={{ "--coins": fields.length }}>
        {fields.map((id) => (
          <label key={id} className="sheet-coin">
            <span className="sheet-label">{(id === "ep" && ep.kind === "own" ? ep.name : labelOf(p, id)).toUpperCase()}</span>
            <Text p={p} id={id} className="sheet-number" />
          </label>
        ))}
      </div>
      {wallets.slice(1).map((w) => {
        const line = (
          <>
            <span>{w.name}</span>
            <span>{coinsText(w.coins, ep)}</span>
          </>
        );
        return onOpen ? (
          <button key={w.id} type="button" className="sheet-wallet" onClick={() => onOpen(w.id)}>
            {line}
          </button>
        ) : (
          <div key={w.id} className="sheet-wallet">
            {line}
          </div>
        );
      })}
    </Frame>
  );
}

// 2014 allies: the text on the left, a framed name + symbol picture on the right.
export function AlliesSection(p) {
  const [text, name, symbol] = p.section.fields;
  return (
    <Frame title={p.section.title}>
      <div className="sheet-allies">
        <div className="sheet-grow">
          <Text p={p} id={text} tooltips />
        </div>
        <div className="sheet-allies-symbol">
          <Labelled p={{ ...p, section: { props: { labels: { [name]: "Name" } } } }} id={name} />
          <Portrait id={symbol} value={p.values[symbol]} editable={p.editable} charId={p.charId} />
          <span className="sheet-label">Symbol</span>
        </div>
      </div>
    </Frame>
  );
}
