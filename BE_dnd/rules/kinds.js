// Which kind of action a feature is, from its text: what the cheat sheet lists for a turn.

const { partsOf, plain } = require("./uses");

const YOURS = String.raw`(?:as|use|uses|using|take|taking|spend|spending|expend|with) (?:an?|your|one|this)`;
const KINDS = {
  action: [
    /\bas an action\b(?!, (?:a|an|the|any|another) (?:creature|target|ally))/i,
    /\bas an? (?:magic|utilize) action\b/i,
    /\b(?:use|take|spend|using|taking) (?:an|your) action\b/i,
    /\b(?:use|take|using|taking) (?:a|an|the|your) (?:magic|utilize) action\b/i,
  ],
  bonus: [new RegExp(String.raw`\b${YOURS} bonus action\b`, "i"), /\buse the bonus action granted\b/i, /\b(?:action|or) (?:as |or )?a bonus action\b/i],
  reaction: [new RegExp(String.raw`\b${YOURS} (?:special )?reaction\b`, "i")],
};
// "When you use your action to …" is about another action, "can't take a reaction" about none
const NOT_OWN = /\b(?:when|whenever|if|after|once|before|can't|cannot|can’t|unable to)\b[^,;.]*$/i;
// "command it to take an action" is the companion's, "rather than as an action" none
const NOT_THIS = /\b(?:(?:it|them|(?:the|your) [\w' ]{1,40})(?<!\byou) to|rather than|instead of) $/i;
// "the target can only take an action or a bonus action"
const OTHERS = /\b(?:it|they|targets?|creatures?|ally|allies) (?:can|must|may|uses?|takes?)\b(?!.*\byou\b)/i;

const says = (text, kind) =>
  text.split(/(?<=[.!?])\s+/).some((sentence) =>
    KINDS[kind].some((re) => {
      const found = re.exec(sentence);
      if (!found) return false;
      const before = sentence.slice(0, found.index);
      return !NOT_THIS.test(before) && (/^as /i.test(found[0]) || !NOT_OWN.test(before) && !OTHERS.test(before));
    }),
  );

// [{ kind, name }]; `name` is the named part of the feature that says so
function kindsOf(name, entries) {
  const found = partsOf(name, entries || []).flatMap((part) => {
    const text = plain(part.text);
    return Object.keys(KINDS).filter((kind) => says(text, kind)).map((kind) => ({ kind, name: part.name }));
  });
  return found.filter((k, i) => found.findIndex((o) => o.kind === k.kind && o.name === k.name) === i);
}

module.exports = { kindsOf };
