// For a focused --add run, preserve the previously verified bytes exactly.
// Full rebuilds (the default and CI) never reuse the existing manifest.
import { readFileSync } from 'node:fs';

export function binarySelection(file) {
  const add = process.argv.includes('--add');
  const previous = new Map();
  if (add) {
    for (const line of readFileSync(file, 'utf8').trimEnd().split('\n')) {
      const { pageid } = JSON.parse(line);
      if (previous.has(pageid)) {
        throw new Error(`Duplicate binary on page ${pageid}`);
      }
      previous.set(pageid, line);
    }
  }
  return {
    needsBuild: (pageid) => !previous.has(pageid),
    manifest(entries, pages) {
      const result = new Map(previous);
      for (const line of entries) {
        const { pageid } = JSON.parse(line);
        if (result.has(pageid)) {
          throw new Error(`Duplicate binary on page ${pageid}`);
        }
        result.set(pageid, line);
      }
      if (result.size !== pages.length || pages.some((id) => !result.has(id))) {
        throw new Error('Binary manifest and controlled page IDs disagree');
      }
      return `${pages.map((id) => result.get(id)).join('\n')}\n`;
    },
  };
}
