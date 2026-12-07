/**
 * Collect all `RegExp` matches in `text`. The regex should use the global (`g`) flag.
 */
export function findAll(re: RegExp, text: string): RegExpExecArray[] {
  const matches: RegExpExecArray[] = [];
  const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
  const regex = new RegExp(re.source, flags);
  for (let match = regex.exec(text); match !== null; match = regex.exec(text)) {
    matches.push(match);
  }
  return matches;
}
