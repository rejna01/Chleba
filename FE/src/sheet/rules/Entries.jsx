import Styles from "./Entries.module.css";
import { blockOf } from "./text.js";

const TAGS = { b: "strong", i: "em" };

function Words({ parts }) {
  return parts.map(({ text, style }, i) => {
    const Tag = TAGS[style];
    return Tag ? <Tag key={i}>{text}</Tag> : text;
  });
}

const name = (b) => b.name && `${b.name}${b.minLevel ? ` (od levelu ${b.minLevel})` : ""}`;

function Block({ block: b }) {
  if (b.kind === "text")
    return (
      <p>
        <Words parts={b.parts} />
      </p>
    );
  if (b.kind === "table")
    return (
      <div className={Styles.table}>
        <table>
          {b.name && <caption>{b.name}</caption>}
          {b.head.length > 0 && (
            <thead>
              <tr>
                {b.head.map((h, i) => (
                  <th key={i}>{h}</th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {b.rows.map((row, i) => (
              <tr key={i}>
                {row.map((c, j) => (
                  <td key={j}>
                    <Block block={c} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {b.notes?.map((note, i) => (
          <Block key={i} block={note} />
        ))}
      </div>
    );
  const title = name(b) && <strong className={Styles.name}>{name(b)}</strong>;
  if (b.kind === "list")
    return (
      <>
        {title}
        <ul>
          {b.items.map((item, i) => (
            <li key={i}>
              <Block block={item} />
            </li>
          ))}
        </ul>
      </>
    );
  const Tag = b.kind === "quote" ? "blockquote" : "div";
  return (
    <Tag className={Styles.group}>
      {title}
      {b.items.map((item, i) => (
        <Block key={i} block={item} />
      ))}
    </Tag>
  );
}

// The text of a feature, feat or creature from the rules data.
export default function Entries({ entries }) {
  return (
    <div className={Styles.text}>
      {entries.map(blockOf).map((block, i) => block && <Block key={i} block={block} />)}
    </div>
  );
}
