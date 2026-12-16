// Rules texts of conditions and of the actions everyone has, of both editions.

const SOURCES = new Set(["XPHB", "PHB"]);
const STATUSES = new Set(["Concentration"]);
const KINDS = { action: "action", bonus: "bonus", reaction: "reaction" };

const ours = ({ source }) => SOURCES.has(source);
const brief = ({ name, source, entries }) => ({ name, source, entries: entries || [] });

const prepareConditions = ({ condition = [], status = [] }) =>
  [...condition, ...status.filter((s) => STATUSES.has(s.name))].filter(ours).map(brief);

const prepareActions = ({ action = [] }) =>
  action
    .filter(ours)
    .map((a) => ({ ...brief(a), kind: KINDS[a.time?.[0]?.unit] }))
    .filter((a) => a.kind);

module.exports = { prepareConditions, prepareActions };
