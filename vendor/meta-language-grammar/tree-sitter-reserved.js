// Only a single literal word set has the same scope in every parse state.
// Context overrides and non-literal rules need different token lowering.
export function globalReservedWords(reserved, keywords, wordIsToken) {
  const sets = Object.values(reserved ?? {});
  if (sets.length === 0) return [];
  const [global] = sets;
  if (
    sets.length !== 1 ||
    !wordIsToken ||
    !Array.isArray(global) ||
    !global.every(
      (rule) => rule?.type === 'STRING' && keywords.has(rule.value)
    )
  ) {
    return null;
  }
  return [...new Set(global.map(({ value }) => value))];
}

export function excludeReservedWords(body, words, encode) {
  if (!words?.length) return body;
  const checks = words.map((word) => `(equal (matched) (text ${encode(word)}))`);
  // Match a whole token before checking its text. A rejected keyword must not
  // backtrack to a shorter identifier, and a longer identifier can contain it.
  return `(predicate (token ${body}) (not (some ${checks.join(' ')})))`;
}
