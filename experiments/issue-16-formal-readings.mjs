// Recount the complete JS and Python contract solutions, without executing them.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createTranslator } from '../js/src/index.js';
import { languageSyntax } from '../js/src/formal/languages.js';
import { tokenize } from '../js/src/formal/lexer.js';
import { parseProgram } from '../js/src/formal/parser.js';
import { walk } from '../js/src/meta/tree.js';

const fixture = new URL(
  '../rust/tests/fixtures/formal-readings.json',
  import.meta.url
);

// Hand counts per complete source, independent of either parser. Columns:
// negative literals, subtractions, array literals, index reads, index writes.
// The final two contracts also form a single-plus contrast.
const annotations = [
  [121, [0, 2, 0, 0, 0], [0, 2, 0, 0, 0]],
  [625, [0, 2, 0, 0, 0], [0, 3, 0, 0, 0]],
  [780, [6, 0, 4, 1, 0], [6, 0, 5, 0, 0]],
  [1216, [5, 0, 6, 3, 0], [5, 0, 6, 1, 0]],
  [1331, [0, 1, 0, 0, 0], [0, 0, 0, 0, 0]],
  [3854, [0, 2, 0, 0, 0], [0, 3, 0, 0, 0]],
  [3965, [0, 0, 0, 1, 2], [0, 0, 1, 1, 2]],
  [9255, [0, 2, 0, 0, 0], [0, 1, 0, 0, 0]],
  [1022, [0, 0, 0, 0, 0], [0, 1, 0, 0, 0], 'integer'],
  [1595, [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], 'text'],
];

function observe(translator, language, source, plus) {
  const syntax = languageSyntax(language);
  const symbols = tokenize(source, syntax).filter((t) => t.type === 'symbol');
  const count = (op) => symbols.filter((t) => t.value === op).length;
  const counts = { negative: 0, subtract: 0, array: 0, read: 0, write: 0 };
  let adds = 0;
  walk(parseProgram(source, syntax), (item) => {
    if (item.kind === 'Number' && item.value < 0) {
      counts.negative++;
    }
    if (item.kind === 'Binary' && item.operator === 'subtract') {
      counts.subtract++;
    }
    if (item.kind === 'ArrayLiteral') {
      counts.array++;
    }
    if (item.kind === 'Index') {
      counts.read++;
    }
    if (item.kind === 'IndexAssignment') {
      counts.write++;
    }
    if (item.kind === 'Binary' && item.operator === 'add') {
      adds++;
    }
  });
  assert.equal(count('-'), counts.negative + counts.subtract);
  assert.equal(count('['), counts.array + counts.read + counts.write);
  if (plus) {
    assert.equal(count('+'), 1);
    assert.equal(adds, 1);
    const readings = [];
    walk(translator.toMeta(source, language), (item) => {
      if (item.kind === 'Binary' && item.operator === 'add') {
        readings.push(['add', item.type]);
      }
      if (item.kind === 'Interpolation') {
        readings.push(['join', item.type]);
      }
    });
    assert.deepEqual(readings, [[plus === 'text' ? 'join' : 'add', plus]]);
  }
  return counts;
}

export function measure() {
  const translator = createTranslator();
  const programs = [];
  const totals = {};
  for (const [page, javascript, python, plus] of annotations) {
    const file = new URL(`../examples/rosetta/${page}.json`, import.meta.url);
    const contract = JSON.parse(readFileSync(file, 'utf8'));
    for (const [language, expected] of Object.entries({ javascript, python })) {
      const source =
        language === 'javascript' ? contract.source : contract.sources.python;
      const counts = observe(translator, language, source, plus);
      assert.deepEqual(Object.values(counts), expected, `${page} ${language}`);
      const sha256 = createHash('sha256').update(source).digest('hex');
      programs.push({
        page,
        revision: contract.revision,
        language,
        sha256,
        source,
        counts,
        plus,
      });
      const row = (totals[language] ??= {});
      for (const [key, value] of Object.entries(counts)) {
        row[key] = (row[key] ?? 0) + value;
      }
      if (plus) {
        row[plus] = (row[plus] ?? 0) + 1;
      }
    }
  }
  return `${JSON.stringify({ totals, programs }, null, 2)}\n`;
}

export function verify() {
  assert.equal(measure(), readFileSync(fixture, 'utf8'));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    verify();
  } else {
    process.stdout.write(measure());
  }
}
