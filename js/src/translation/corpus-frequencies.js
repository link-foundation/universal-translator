import frequencies from '../../../data/translation/corpus-frequencies.json' with { type: 'json' };

export function codeTaskFrequency(id) {
  const table = frequencies.code.languageTasks;
  return Object.hasOwn(table, id) ? table[id] : 0;
}

export function readingCounts(id, phrase, meanings) {
  const groups = frequencies.prose.readings;
  if (!Object.hasOwn(groups, id)) {
    return undefined;
  }
  const entry = groups[id].find(({ forms }) => forms.includes(phrase));
  if (!entry) {
    return undefined;
  }
  const counts = meanings.map((meaning) =>
    Object.hasOwn(entry.counts, meaning) ? entry.counts[meaning] : 0
  );
  return counts.every((count) => count > 0) ? counts : undefined;
}
