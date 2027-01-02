import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';
import { languageSyntax } from '../src/formal/languages.js';
import { translatePair } from '../src/live/translate-pair.js';
import { foldingRanges } from '../../examples/universal-app/src/folding.js';
import {
  highlightText,
  metaWords,
  sourceLexicon,
} from '../../examples/universal-app/src/highlight.js';
import { regionLink } from '../../examples/universal-app/src/region-map.js';

const dir = new URL('../../examples/programs/', import.meta.url);
const translator = createTranslator();
const options = { mode: 'context-dependent' };

function counterpart(link, side, line, start, length, target) {
  const ranges = link.mapSelection(side, {
    startLineNumber: line,
    startColumn: start + 1,
    endLineNumber: line,
    endColumn: start + 1 + length,
  });
  return ranges
    .map(({ start: a, end: b }) => target.subarray(a, b).toString())
    .join('');
}

function checkPane({ language, source, program }, side, link, target) {
  const lexicon = sourceLexicon(languageSyntax(language), metaWords(program));
  const tokens = highlightText(source, lexicon);
  const folds = foldingRanges(source, lexicon);
  const [name, other] = side
    ? ['Python', 'JavaScript']
    : ['JavaScript', 'Python'];
  const bytes = Buffer.from(target);
  let highlightedDefinitions = 0;
  source.split('\n').forEach((line, index) => {
    const row = index + 1;
    if (/^(function |def )/u.test(line)) {
      expect(folds.some(({ start, end }) => start === row && end > start)).toBe(
        true
      );
      if (tokens[index].some(({ type }) => type === 'function')) {
        highlightedDefinitions++;
      }
    }
    if (line.includes(`in ${name}`)) {
      expect(tokens[index][0].type).toBe('comment');
      expect(
        counterpart(link, side, row, line.indexOf(name), name.length, bytes)
      ).toBe(other);
    }
    tokens[index].forEach(({ type, from }, i, parts) => {
      if (type === 'function') {
        expect(
          link.groupAt(side, { lineNumber: row, column: from + 1 })
        ).not.toBe(undefined);
      }
      if (side === 0 && type === 'string') {
        const literal = line.slice(from, parts[i + 1]?.from).trimEnd();
        const mapped = counterpart(
          link,
          side,
          row,
          from,
          literal.length,
          bytes
        );
        expect(mapped.length > 0).toBe(true);
        // Module paths change with the target and template strings contain
        // expressions. Ordinary quoted data should still be selectable.
        if (
          !line.slice(0, from).endsWith(' from ') &&
          literal.startsWith("'")
        ) {
          expect(mapped).toContain(literal.slice(1, -1));
        }
      }
    });
  });
  // Generated runtime helpers also fold, but only user-defined functions
  // belong to the parsed program that supplies the editor's vocabulary.
  expect(highlightedDefinitions).toBe(program.functions.length);
}

// Exercise the app's entire random pool without retries masking a failing
// draw with the portable addition example.
for (const file of readdirSync(dir).filter((name) => name.endsWith('.js'))) {
  it(`maps both panes and reads back the Python translation of ${file}`, () => {
    const input = readFileSync(new URL(file, dir), 'utf8');
    const from = 'javascript';
    const to = 'python';
    const pair = translatePair({ input, from, to, ...options });
    expect(pair.complete).toBe(true);
    expect(pair.regionMap.length > 0).toBe(true);
    const link = regionLink(pair.regionMap, [input, pair.text]);
    checkPane(pair.views[0], 0, link, pair.text);
    checkPane(pair.views[1], 1, link, input);
    // Compare normalized programs including argument order and writes.
    expect(translator.translate(pair.text, to, from, options)).toBe(
      translator.translate(input, from, from, options)
    );
  });
}
