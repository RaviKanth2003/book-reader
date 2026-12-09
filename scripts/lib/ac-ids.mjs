// Collects the acceptance-criterion numbers from a feature spec's text: lines that start with
// "- AC-n:" or "- AC-n (a note):", except "removed" ones. A note in brackets must not hide an AC (F-028 review, finding 1).
export function findAcIds(spec) {
  // A criterion the learner dropped is written "- AC-n: removed (...)" and has no test (F-032 AC-3).
  return [...spec.matchAll(/^- AC-(\d+)(?:\s*\([^)\n]*\))?:(?!\s*removed\s*(?:[(:.;,]|$))/gm)].map((match) => Number(match[1]))
}
