import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';
import { ontologySources } from '../src/meta/ontology-sources.js';
import { createTranslator } from '../src/index.js';
import { bindingValues, resolveDefinitions } from '../src/meta/definitions.js';
import { parseLinks, readRelations } from '../src/meta/links.js';
import {
  fieldSort,
  reaches,
  librarySpellings,
  ontology,
  termsUnder,
  validateOntology,
} from '../src/meta/ontology.js';

const parents = new Map([
  ['concept', 'concept'],
  ['value', 'concept'],
  ['number', 'value'],
  ['natural', 'number'],
]);
const definitions = (body) =>
  resolveDefinitions(`definitions:\n${body}\n`, parents);

// Check the original parser tree before readers project relations onto fields.
// A named declaration is legal only directly under a declaration scope.
function checkLinks(links, scopes, parent, names) {
  for (const { id, values } of links) {
    if (scopes.includes(parent)) {
      expect(id).not.toBe(null);
      expect(values.length).toBeGreaterThan(0);
    }
    if (id === null) {
      const [head, ...args] = values;
      expect(head.id).not.toBe(null);
      expect(head.values).toEqual([]);
      checkLinks(args, scopes, head.id, names);
    } else if (values.length) {
      expect(scopes).toContain(parent);
      expect(names.has(id)).toBe(false);
      names.add(id);
      checkLinks(values, scopes, id, names);
    }
  }
}

describe('ontology link identity', () => {
  for (const [file, root, scopes] of [
    ['concepts', 'ontology', ['ontology']],
    ['definitions', 'definitions', ['definitions']],
    ['natural-syntax', 'natural-syntax', ['derivations', 'productions']],
    ['support', 'support', []],
  ]) {
    it(`reserves global IDs for declarations in ${file}.lino`, () => {
      const [document, ...rest] = parseLinks(ontologySources[`${file}.lino`]);
      expect(rest).toEqual([]);
      expect(document.id).toBe(root);
      checkLinks(document.values, scopes, root, new Set([root]));
    });
  }
});

describe('recursive concept definitions', () => {
  it('resolves mutual references and recursively follows direct children', () => {
    const sets = definitions(`  descendants:
    children
      include family
  family:
    union
      terms value
      include descendants`);
    expect([...sets.get('family')].sort()).toEqual([
      'natural',
      'number',
      'value',
    ]);
    expect([...sets.get('descendants')].sort()).toEqual(['natural', 'number']);
  });
  for (const [name, body, problem] of [
    [
      'undefined term',
      '  sample:\n    union\n      terms value\n      children\n        terms missing',
      'sample/union/children/terms: missing is not defined',
    ],
    [
      'undefined set',
      '  sample:\n    include missing',
      'sample/include: missing is not defined',
    ],
    [
      'unproductive cycle',
      '  first:\n    include second\n  second:\n    include first',
      'no grounded members',
    ],
    [
      'duplicate definition',
      '  sample:\n    terms value\n  sample:\n    terms number',
      'unique field',
    ],
    ['shadowed term', '  value:\n    terms number', 'distinct definition'],
    [
      'hidden nested reference',
      '  sample:\n    terms\n      number missing',
      'Expected a reference',
    ],
    ['unknown operator', '  sample:\n    unknown value', 'unknown expression'],
    [
      'second document',
      '  sample:\n    terms value\nextra: missing',
      'single nonempty definitions',
    ],
  ]) {
    it(`rejects ${name}`, () => {
      expect(() => definitions(body)).toThrow(problem);
    });
  }
  it('validates every registered language and the resolved relation ranges', () => {
    const ids = createTranslator()
      .languages()
      .map(({ id }) => id)
      .sort();
    expect(termsUnder('language').sort()).toEqual(ids);
    expect(validateOntology()).toEqual([]);
    const members = (name) =>
      ontology()
        .get(name)
        .keys.find((link) => link.key === 'members').values;
    expect(members('binding-languages')).toEqual(ids);
    expect(members('field-sorts')).toContain('CountingLoop');
    expect(members('scalar-result-types')).toEqual([
      'boolean',
      'integer',
      'map',
      'nothing',
      'real',
      'tcp-listener',
      'tcp-stream',
      'text',
      'thread-handle',
    ]);
    expect(
      librarySpellings('library-array-length', 'call', 'python')
    ).toContain('len');
  });
  it('rejects a spelling bound to an undeclared language and a non-language term', () => {
    const { keys } = ontology().get('library-array-length');
    keys.push({ key: 'binding', values: ['call', 'len', 'pythno', 'integer'] });
    try {
      const problems = validateOntology();
      for (const id of ['pythno', 'integer']) {
        expect(problems).toContain(
          `library-array-length: binding language ${id} is not defined`
        );
      }
    } finally {
      keys.pop();
    }
  });

  it('rejects stray binding fields and preserves literal punctuation', () => {
    const row = (source) =>
      bindingValues(
        readRelations(
          parseLinks(
            `binding:\n  form bind-stream\n  literal 'std::cout'\n  ${source}\n`
          )
        )[0].values
      );
    expect(row('languages cpp')).toEqual(['stream', 'std::cout', 'cpp']);
    expect(() => row('typo cpp')).toThrow('Unknown binding field typo');
    expect(() => row('languages\n    cpp missing')).toThrow(
      'Expected a reference'
    );
  });
});

describe('ontology coverage in both engines', () => {
  it('inherits the path and binding for SQLite file output plans', () => {
    for (const kind of ['ReadFilePrint', 'ReadFileLinesReverse']) {
      expect(fieldSort(kind, 'c')).toBe('word');
      expect(fieldSort(kind, 'k')).toBe('Text');
    }
    expect(fieldSort('ReadFileLinesReverse', 'y')).toBe('word');
  });

  it('distinguishes carried fields from relations and follows inherited fields', () => {
    expect(fieldSort('ReferenceFragment', 'binding')).toBe('AddressBinding');
    expect(fieldSort('SourceItem', 'field')).toBe('word');
    expect(fieldSort('SourceItem', 'start')).toBe('count');
    expect(fieldSort('SqlAlias', 'value')).toBe('expression');
    expect(fieldSort('SqlAlias', 'alias')).toBe('word');
    expect(fieldSort('ScalarRank', 'value')).toBe('expression');
    expect(fieldSort('IntegerPower', 'arguments')).toBe('expressions');
    expect(fieldSort('CField', 'spelling')).toBe('word');
    expect(librarySpellings('byte-length', 'native-call', 'cpp')).toEqual([
      'std::strlen',
    ]);
  });

  // Complement execution over the example corpus with coverage of transient
  // nodes that only occur inside parsers, recovery and lowering passes.
  for (const [directory, extension, constructor] of [
    ['js/src', '.js', /(?:\bnode\(\s*|\bkind:\s*)'([A-Z][A-Za-z0-9]*)'/gu],
    [
      'rust/src',
      '.rs',
      /(?:\bNode::new\(\s*|\.kind\s*=\s*)"([A-Z][A-Za-z0-9]*)"/gu,
    ],
  ]) {
    it(`defines the literal node kinds constructed under ${directory}`, () => {
      const known = new Set();
      const missing = new Set();
      for (const file of readdirSync(directory, { recursive: true })) {
        if (!file.endsWith(extension) || file.endsWith('-sources.js')) {
          continue;
        }
        const source = readFileSync(`${directory}/${file}`, 'utf8');
        for (const [, kind] of source.matchAll(constructor)) {
          if (reaches(kind, 'node')) {
            known.add(kind);
          } else {
            missing.add(`${file} uses undefined node ${kind}`);
          }
        }
      }
      expect([...missing]).toEqual([]);
      expect(known.size).toBeGreaterThan(90);
    });
  }
});
