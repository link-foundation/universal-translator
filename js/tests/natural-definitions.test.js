import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { naturalSources } from '../src/natural/sources.js';
import {
  parseLinks,
  readRelations,
  checkDefinitions,
} from '../src/meta/links.js';
import { productionSchema } from '../src/meta/natural-syntax.js';
import { translate } from '../src/index.js';
import {
  naturalLanguage,
  registerNaturalLanguage,
  unregisterNaturalLanguage,
  withTemplates,
} from '../src/natural/catalog.js';
import { readNatural } from '../src/natural/reader.js';

const source = readFileSync(
  new URL(
    '../../examples/natural-definitions/recursive-english.lino',
    import.meta.url
  ),
  'utf8'
);
const prefix =
  'natural:\n  id: recursive-english\n  extends: english\n  definitions:\n';

describe('executable recursive definitions', () => {
  it('reads left and right recursion beyond the canonical finite spelling', () => {
    const id = registerNaturalLanguage(source);
    try {
      assert.equal(
        translate(
          'please please Write 1 plus 2 now again again.',
          id,
          'javascript'
        ),
        'console.log(1 + 2);\n'
      );
      assert.equal(
        translate('console.log(3);', 'javascript', id),
        'Write 3 now.\n'
      );
      assert.throws(() =>
        translate('please Write now again.', id, 'javascript')
      );
      const extended = withTemplates(id, {
        'print-line': 'Report {value} now',
      });
      assert.equal(
        readNatural('Report 4 now.', id, extended).main.statements[0].kind,
        'Print'
      );
    } finally {
      unregisterNaturalLanguage(id);
    }
  });
  it('preserves recursive bindings through inherited and shadowed definitions', () => {
    registerNaturalLanguage(source);
    const child = registerNaturalLanguage(`natural:
  id: recursive-child
  extends: recursive-english
  definitions:
    terms:
      request: (sequence: (literal: 'Say ') (capture: value))
    productions:
      print: (reference: request)
`);
    try {
      assert.equal(
        translate('please Write 4 now again.', child, 'javascript'),
        'console.log(4);\n'
      );
      assert.equal(
        translate('Say 5.', child, 'javascript'),
        'process.stdout.write(String(5));\n'
      );
    } finally {
      unregisterNaturalLanguage(child);
      unregisterNaturalLanguage('recursive-english');
    }
  });
  it('supports mutual recursion and capture aliases', () => {
    const id = registerNaturalLanguage(`${prefix}    terms:
      message: (choice: (sequence: (literal: 'Tell ') (capture: content)) (sequence: (literal: 'please ') (reference: delivery)))
      delivery: (reference: message)
    productions:
      print-line: (reference: delivery (content: value))
`);
    try {
      assert.equal(
        translate('please please Tell 7.', id, 'javascript'),
        'console.log(7);\n'
      );
    } finally {
      unregisterNaturalLanguage(id);
    }
  });
  it('accepts ontology-defined technical productions and exact literal values', () => {
    const id = registerNaturalLanguage(`${prefix}    productions:
      read-file: (sequence: (literal: 'Read ') (capture: path) (literal: ' with mode 7'))
`);
    try {
      assert.equal(
        readNatural('Write Read “input.txt” with mode 7 and end the line.', id)
          .main.statements[0].value.kind,
        'ReadFile'
      );
      assert.throws(() =>
        readNatural('Write Read “input.txt” with mode 8 and end the line.', id)
      );
    } finally {
      unregisterNaturalLanguage(id);
    }
  });
  it('rejects undefined, unproductive, malformed and excessive definitions atomically', () => {
    for (const [body, error] of [
      ['print-line: (reference: missing)', /undefined reference/u],
      ['print-line: (reference: print-line)', /unproductive/u],
      ['print-line: (unknown: value)', /invalid unknown/u],
      ['print-line: (choice:)', /needs 1/u],
      [
        "print-line: (choice: (literal: 'Tell {value}') (sequence: (literal: 'Write ') (capture: value)))",
        /opaque capture syntax/u,
      ],
      [`print-line: (literal: '${'x'.repeat(4097)}')`, /too long/u],
      [
        'print-line: (sequence: (literal: Tell) (capture: typo))',
        /needs captures/u,
      ],
      [
        'print-line: (reference: print (missing: value))',
        /undefined capture binding/u,
      ],
      ['print-line: (reference: print (value:))', /invalid capture binding/u],
      [
        `print-line: (choice: ${Array.from({ length: 65 }, (_, i) => `(literal: word${i})`).join(' ')})`,
        /canonical alternatives/u,
      ],
    ]) {
      assert.throws(
        () =>
          registerNaturalLanguage(`${prefix}    productions:\n      ${body}\n`),
        error
      );
    }
    assert.throws(() => naturalLanguage('recursive-english'), /No controlled/u);
  });
});

it('keeps every shipped sentence as explicit definitions grounded in the ontology', () => {
  const check = (link) => {
    if (link.id === 'literal') {
      assert.doesNotMatch(
        link.values[0].id,
        /\{[a-zA-Z][\w-]*\}|@[a-z][\w-]*/u
      );
    }
    for (const child of link.values) {
      check(child);
    }
  };
  for (const [file, text] of Object.entries(naturalSources)) {
    assert.doesNotMatch(text, /^ *[\w-]+: +\([\w-]+:/mu, file);
    const raw = parseLinks(text);
    checkDefinitions(raw);
    const [root] = readRelations(raw);
    if (root.id !== 'natural') {
      continue;
    }
    assert.ok(
      !root.values.some(({ id }) => id === 'templates' || id === 'grammar'),
      file
    );
    const note = root.values.find(({ id }) => id === 'note');
    if (note) {
      assert.ok(
        note.values[0].values.length,
        `${file} note must be an expression`
      );
    }
    check(root);
    const language = naturalLanguage(
      root.values.find(({ id }) => id === 'id').values[0].id
    );
    for (const [key, spec] of productionSchema) {
      if (spec.required || spec.evaluate) {
        assert.ok(
          language.compiled[key]?.length,
          `${file}/${key} needs a definition`
        );
      }
    }
    for (const key of Object.keys(language.templates)) {
      assert.ok(productionSchema.has(key), `${file}/${key} needs a meaning`);
    }
  }
});

it('allows a profile to define byte-file operations using the ontology', () => {
  const definition = readFileSync(
    new URL(
      '../../examples/natural-definitions/byte-files-english.lino',
      import.meta.url
    ),
    'utf8'
  );
  const id = registerNaturalLanguage(definition);
  try {
    const text =
      'Create octets with value Take the bytes from “input.bin”.\n' +
      'Run Save octets at “output.bin”.\n';
    const output = translate(text, id, 'javascript');
    assert.match(output, /readFileBytes\("input\.bin"\)/u);
    assert.match(output, /writeFileBytes\("output\.bin", octets\)/u);
    const written = translate(output, 'javascript', id);
    assert.equal(
      written,
      'Create octets with value Take the bytes from (“input.bin”).\n' +
        'Run Save (octets) at (“output.bin”).\n'
    );
    assert.deepEqual(readNatural(written, id), readNatural(text, id));
  } finally {
    unregisterNaturalLanguage(id);
  }
});
