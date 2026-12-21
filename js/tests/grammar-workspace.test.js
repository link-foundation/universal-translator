import { describe, expect, it } from 'test-anywhere';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import {
  createGrammarWorkspace,
  createTranslator,
  grammarEngine,
  reconstructConcrete,
} from '../src/index.js';
import { sourceNode } from '../src/grammar/concrete.js';
import * as browserGrammar from '@link-foundation/universal-translator/grammar';

const fixtures = JSON.parse(
  readFileSync(
    new URL('../../data/grammar-interchange.json', import.meta.url),
    'utf8'
  )
);
const descriptor = (id = 'one', source = 'start = "hello", " ", "мир" ;') => ({
  id,
  language: 'toy',
  format: 'ebnf',
  source,
  revision: 'v1',
});

it('preserves native scanner behavior for JavaScript, TypeScript and Rust', () => {
  const cases = JSON.parse(
    readFileSync(
      new URL('../../data/grammar-native-smoke.json', import.meta.url)
    )
  );
  for (const { language, samples } of cases) {
    const workspace = createGrammarWorkspace();
    workspace.import({
      id: language,
      language,
      format: 'links',
      source: readFileSync(
        new URL(
          `../../vendor/meta-language-grammar/src/data/native-grammars/${language}.lino`,
          import.meta.url
        ),
        'utf8'
      ),
    });
    for (const sample of samples) {
      const result = workspace.parse(sample.source, {
        sourceId: language,
        limits: {
          maxDepth: 128,
          stepLimit: 200_000,
          memoLimit: 20_000,
          memoryLimit: 40_000,
        },
      });
      expect(result.ok).toBe(sample.ok);
      expect(reconstructConcrete(result.syntax)).toBe(sample.source);
    }
  }
});

it('nests legacy Links without moving any or empty past a child expression', () => {
  const flat =
    '(grammar (start s))\n(rule s normal (seq (literal a) any empty (literal b)))';
  const original = grammarEngine.parseGrammarLinks(flat);
  const nested = grammarEngine.renderGrammarLinks(original);
  expect(nested).toContain('grammar-document:\n  grammar\n    start s');
  expect(nested).toContain('    seq (literal a) any empty\n      literal b');
  expect(grammarEngine.parseGrammarLinks(nested).normalized()).toEqual(
    original.normalized()
  );
  expect(() => grammarEngine.parseGrammarLinks(nested + nested)).toThrow();
});

describe('executable grammar interchange', () => {
  it('exposes the same grammar APIs from the browser-safe package entry', () => {
    expect(browserGrammar.createGrammarWorkspace).toBe(createGrammarWorkspace);
    expect(browserGrammar.reconstructConcrete).toBe(reconstructConcrete);
    expect(browserGrammar.grammarEngine.Grammar).toBe(grammarEngine.Grammar);
  });
  it('verifies the pinned external runtime and its recorded patches', () => {
    const result = spawnSync(
      'node',
      ['scripts/update-meta-grammar.mjs', '--check'],
      { encoding: 'utf8' }
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('201 pinned grammar files');
  });

  it('writes JavaScript for escaped names, literal text and clamped casts', async () => {
    const { translateProgram } =
      await import('../../vendor/meta-language-grammar/src/program-translation.js');
    const source = readFileSync(
      new URL(
        '../../examples/translation/portable-emission.lean',
        import.meta.url
      ),
      'utf8'
    );
    const program = translateProgram(source, 'Lean', 'JavaScript');
    expect(program.diagnostic).toBe(null);
    const execute = (...args) =>
      spawnSync('node', ['--input-type=module', '-', ...args], {
        input: program.code,
        encoding: 'utf8',
      });
    const result = execute();
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("0\n42\nC:\\draft's\n");
    const theorem = execute('--ml-check-theorems');
    expect(theorem.stderr).toBe('');
    expect(theorem.status).toBe(0);
    expect(theorem.stdout).toBe(
      "theorem answer': holds on the bounded domain\ntheorem allPackets: holds on the bounded domain\n"
    );
  });

  it('imports all nine formats into executable, byte-preserving CSTs', () => {
    expect(fixtures.map(({ format }) => format).sort()).toEqual(
      [...grammarEngine.grammarImportFormats].sort()
    );
    for (const fixture of fixtures) {
      const workspace = createGrammarWorkspace();
      workspace.import({ ...descriptor(), ...fixture });
      const result = workspace.parse('hello мир', { language: 'toy' });
      expect(result.ok).toBe(true);
      expect(reconstructConcrete(result.syntax)).toBe('hello мир');
      expect(result.syntax.end).toBe(12);
      expect(result.syntax.productions.length > 0).toBe(true);
      expect(result.syntax.grammar).toEqual([
        { id: 'one', revision: 'v1', url: undefined },
      ]);
      expect(workspace.parse('bye мир', { language: 'toy' }).ok).toBe(false);
      const converted = workspace.export('native', { language: 'toy' });
      const copy = createGrammarWorkspace();
      copy.import({
        ...descriptor('copy'),
        format: 'native',
        source: converted,
      });
      expect(copy.parse('hello мир', { language: 'toy' }).ok).toBe(true);
    }
  });

  it('imports and exports native Links with concept and source metadata', () => {
    const source = readFileSync(
      new URL('../../data/grammar-links.lino', import.meta.url),
      'utf8'
    );
    const workspace = createGrammarWorkspace();
    const entry = workspace.import({
      ...descriptor(),
      format: 'links',
      source,
    });
    expect(workspace.parse('hello мир', { sourceId: 'one' }).ok).toBe(true);
    const output = workspace.export('links', { sourceId: 'one' });
    expect(grammarEngine.parseGrammarLinks(output).normalized()).toEqual(
      entry.grammar.normalized()
    );
    expect(output).toBe(source);
    expect(output).toContain('    concept greeting');
    expect(output).toContain('    source-names\n      upstream greeting');
    workspace.import({
      ...descriptor('copy'),
      format: 'links',
      source: output,
    });
    expect(workspace.merge().groups.length).toBe(1);
    expect(workspace.parse('bye мир', { sourceId: 'copy' }).ok).toBe(false);
  });

  it('preserves nesting, trivia, CRLF and error records', () => {
    const workspace = createGrammarWorkspace();
    workspace.import({
      ...descriptor(),
      format: 'native',
      source:
        'start start\nextra repeat1(class(char(" "), char("\\r"), char("\\n")))\nrule start = normal seq(literal("hello"), ref(word))\nrule word = normal literal("мир")\n',
    });
    const source = 'hello \r\n мир';
    const result = workspace.parse(source, { language: 'toy' });
    expect(result.ok).toBe(true);
    expect(reconstructConcrete(result.syntax)).toBe(source);
    expect(result.syntax.children.some(({ kind }) => kind === 'Trivia')).toBe(
      true
    );
    expect(result.syntax.productions.some(({ rule }) => rule === 'word')).toBe(
      true
    );
    const failed = workspace.parse('hello ???', { language: 'toy' });
    expect(failed.ok).toBe(false);
    expect(reconstructConcrete(failed.syntax)).toBe('hello ???');
    expect(failed.syntax.errors.length).toBe(1);
  });

  it('retains explicit missing and error leaves during bounded recovery', () => {
    const workspace = createGrammarWorkspace();
    workspace.import(descriptor('one', 'start = "hello", "!" ;'));
    for (const source of ['hello', 'hello?']) {
      const result = workspace.parse(source, {
        sourceId: 'one',
        limits: { errorRecovery: true, maxRepairs: 2 },
      });
      expect(result.ok).toBe(false);
      expect(result.rejection.reason).toBe('recovered');
      expect(reconstructConcrete(result.syntax)).toBe(source);
      expect(result.syntax.errors[0]).toEqual({
        kind: 'Error',
        start: 5,
        end: 5,
        message: 'missing',
      });
      if (source.endsWith('?')) {
        expect(result.syntax.children.at(-1).kind).toBe('Error');
        expect(result.syntax.errors.length).toBe(2);
      }
    }
  });
});

describe('grammar updates and transforms', () => {
  it('keeps unchanged merge identities while updating only changed grammars', async () => {
    const workspace = createGrammarWorkspace();
    workspace.import(descriptor('one', 'start = "hello" ;'));
    workspace.import(descriptor('two', 'root = "hello" ;'));
    const first = workspace.merge();
    expect(first.groups.length).toBe(1);
    expect(first.groups[0].identities['one:start']).toBe(
      first.groups[0].identities['two:root']
    );
    expect(workspace.merge().reused).toEqual(['toy@']);
    await workspace.refresh('two', () => ({
      source: 'root = "bye" ;',
      revision: 'v2',
    }));
    expect(workspace.parse('bye', { sourceId: 'two' }).ok).toBe(true);
    expect(workspace.parse('hello', { sourceId: 'one' }).ok).toBe(true);
    const changed = workspace.merge();
    expect(changed.groups[0].identities['one:start']).not.toBe(
      changed.groups[0].identities['two:root']
    );
    expect(workspace.sources().find(({ id }) => id === 'two').revision).toBe(
      'v2'
    );
    await workspace.refresh('two', () => 'root = "ciao" ;');
    expect(workspace.parse('ciao', { sourceId: 'two' }).ok).toBe(true);
    workspace.remove('two');
    expect(workspace.sources().length).toBe(1);
  });

  it('keeps language editions and independent source grammars separate', () => {
    const workspace = createGrammarWorkspace();
    workspace.import({ ...descriptor('old', 'start = "old" ;'), edition: '1' });
    workspace.import({ ...descriptor('new', 'start = "new" ;'), edition: '2' });
    expect(workspace.merge().groups.length).toBe(2);
    expect(workspace.parse('new', { language: 'toy', edition: '2' }).ok).toBe(
      true
    );
    expect(workspace.parse('new', { language: 'toy', edition: '1' }).ok).toBe(
      false
    );
    expect(workspace.parse('old', { sourceId: 'old' }).ok).toBe(true);
  });

  it('resolves imported dependencies again after an upstream update', () => {
    const workspace = createGrammarWorkspace();
    workspace.import(descriptor('words', 'word = "hello" ;'));
    workspace.import({
      ...descriptor('main'),
      format: 'native',
      source: 'start start\nimport words\nrule start = normal ref(word)\n',
    });
    expect(workspace.parse('hello', { sourceId: 'main' }).ok).toBe(true);
    workspace.update('words', { source: 'word = "bye" ;', revision: 'v2' });
    expect(workspace.parse('bye', { sourceId: 'main' }).ok).toBe(true);
    expect(workspace.parse('hello', { sourceId: 'main' }).ok).toBe(false);
  });

  it('bounds actual parsing work and retains the rejected input', () => {
    const workspace = createGrammarWorkspace();
    workspace.import(descriptor());
    const result = workspace.parse('hello мир', {
      language: 'toy',
      limits: { stepLimit: 1 },
    });
    expect(result.ok).toBe(false);
    expect(result.rejection.reason).toBe('stepLimit');
    expect(reconstructConcrete(result.syntax)).toBe('hello мир');
    expect(result.syntax.errors[0].message).toBe('stepLimit');
  });

  it('reapplies transformations to updates and exposes opt-in stage traces', () => {
    const seen = [];
    const workspace = createGrammarWorkspace({
      beforeImport: [(source) => source.replace('GREETING', 'hello')],
      afterImport: (grammar) =>
        grammarEngine.renameGrammarRule(grammar, 'start', 'program').grammar,
      beforeCompile: (grammar) => grammar,
      afterParse: (result) => result,
      beforeExport: (grammar) => grammar,
      afterExport: (source) => `${source}\n`,
      trace: (stage) => seen.push(stage),
    });
    workspace.import(descriptor('one', 'start = "GREETING" ;'));
    expect(workspace.parse('hello', { language: 'toy' }).ok).toBe(true);
    expect(workspace.export('ebnf', { language: 'toy' })).toContain('program');
    workspace.update('one', { source: 'start = "GREETING" ;', revision: 'v2' });
    expect(workspace.parse('hello', { language: 'toy' }).ok).toBe(true);
    expect(seen).toEqual([
      'beforeImport',
      'afterImport',
      'beforeCompile',
      'afterParse',
      'beforeExport',
      'afterExport',
      'beforeImport',
      'afterImport',
      'beforeCompile',
      'afterParse',
    ]);
  });
});

describe('grammar translator integration', () => {
  it('uses an imported grammar in the ordinary translator and preserves its source record', () => {
    const workspace = createGrammarWorkspace();
    workspace.import({
      ...descriptor(
        'say',
        'start = "say ", amount, "." ; amount = "5" | "7" ;'
      ),
      language: 'javascript',
    });
    const lower = (tree, context) => {
      const amount = tree.children.find(({ kind }) => kind === 'amount');
      const value = context.node(
        'Number',
        { value: Number(context.source.slice(amount.start, amount.end)) },
        amount
      );
      return {
        kind: 'SourceProgram',
        items: [context.node('Print', { value, newline: true }, tree)],
      };
    };
    let concrete;
    const translator = createTranslator({
      decorate: { parse: workspace.decorateParser({ javascript: lower }) },
      trace(stage, tree) {
        if (stage === 'parsed') {
          concrete = tree.syntax;
        }
      },
    });
    expect(translator.translate('say 7.', 'javascript', 'python')).toBe(
      'print(7)\n'
    );
    expect(reconstructConcrete(concrete)).toBe('say 7.');
    expect(translator.translate('print(5)', 'python', 'javascript')).toBe(
      'console.log(5);\n'
    );
    expect(() =>
      workspace.read('say 8.', { language: 'javascript' }, lower)
    ).toThrow('syntax error');
    expect(() =>
      workspace.read('say 7.', { language: 'javascript' }, () => ({}))
    ).toThrow('SourceProgram');
  });

  it('rejects invalid imports atomically and reports bad configuration', () => {
    const workspace = createGrammarWorkspace();
    workspace.import(descriptor());
    expect(() => workspace.update('one', { source: 'broken =' })).toThrow();
    expect(workspace.parse('hello мир', { sourceId: 'one' }).ok).toBe(true);
    expect(() => workspace.import({ ...descriptor(), id: 'bad:id' })).toThrow(
      'colon'
    );
    expect(() =>
      workspace.import({ ...descriptor(), format: 'unknown' })
    ).toThrow('Unsupported grammar');
    expect(() => workspace.parse('\ud800', { sourceId: 'one' })).toThrow(
      'Unicode'
    );
    expect(() => workspace.parse('', { language: 'unknown' })).toThrow(
      'No imported grammar'
    );
    expect(() => workspace.update('unknown', {})).toThrow('Unknown grammar');
    expect(() => workspace.remove('unknown')).toThrow('Unknown grammar');
    expect(() => workspace.export('unknown', { language: 'toy' })).toThrow(
      'Unsupported grammar'
    );
    expect(() => createGrammarWorkspace({ unknown: () => {} })).toThrow(
      'Unknown grammar stage'
    );
    expect(() => createGrammarWorkspace({ afterParse: 5 })).toThrow(
      'needs functions'
    );
    const invalid = createGrammarWorkspace({ afterImport: () => null });
    expect(() => invalid.import(descriptor())).toThrow('must return a Grammar');
    const lossy = createGrammarWorkspace();
    lossy.import({
      ...descriptor(),
      format: 'native',
      source:
        'start start\nrule start = normal capture("answer", literal("hello"))\n',
    });
    expect(() => lossy.export('ebnf', { language: 'toy' })).toThrow(
      'would lose'
    );
  });

  it('rejects transforms that manufacture invalid concrete source ranges', () => {
    const workspace = createGrammarWorkspace({
      afterParse: (result) => ({
        ...result,
        tree: { type: 'token', start: 0, end: 999 },
      }),
    });
    workspace.import(descriptor());
    expect(() => workspace.parse('hello мир', { language: 'toy' })).toThrow(
      'invalid source range'
    );
    expect(() => sourceNode('мир', 'Name', {}, { start: 1, end: 2 })).toThrow();
    expect(() => sourceNode('x', 'Name', {}, { start: -1, end: 2 })).toThrow(
      'invalid source range'
    );
    for (const tree of [
      {
        type: 'node',
        start: 0,
        end: 1,
        children: [{ type: 'token', start: 0, end: 2 }],
      },
      { type: 'node', start: 0, end: 1, children: [] },
      {
        type: 'node',
        start: 0,
        end: 6,
        children: [
          { type: 'token', start: 0, end: 4 },
          { type: 'token', start: 3, end: 6 },
        ],
      },
    ]) {
      const invalid = createGrammarWorkspace({
        afterParse: (result) => ({ ...result, tree }),
      });
      invalid.import(descriptor('one', 'start = "мир" ;'));
      expect(() => invalid.parse('мир', { sourceId: 'one' })).toThrow();
    }
  });
});

it('composes original productions by substitution and preserves their source aliases', () => {
  const workspace = createGrammarWorkspace();
  workspace.import(descriptor('base', 'start = item, "!" ; item = "a" ;'));
  workspace.import({
    ...descriptor('extension', '<item> ::= "b"'),
    format: 'bnf',
  });
  const document = readFileSync(
    new URL('../../data/grammar-substitutions.lino', import.meta.url),
    'utf8'
  );
  const options = { language: 'toy' };
  const before = workspace.export('links', { sourceId: 'base' });
  const replay = (source) => {
    const grammar = workspace.compose(source, options);
    const links = grammarEngine.renderGrammarLinks(grammar);
    const copy = createGrammarWorkspace();
    copy.import({ ...descriptor('result', links), format: 'links' });
    expect(copy.grammar(options).start).toBe('start');
    return (input) => copy.parse(input, { sourceId: 'result' });
  };
  const combined = replay(document);
  for (const text of ['a!', 'b!']) {
    const result = combined(text);
    expect(result.ok).toBe(true);
    expect(reconstructConcrete(result.syntax)).toBe(text);
  }
  expect(combined('c!').ok).toBe(false);
  const replaced = replay(document.replace('extend', 'replace'));
  expect(replaced('b!').ok).toBe(true);
  expect(replaced('a!').ok).toBe(false);
  expect(workspace.compose(document, options).rule('item').sourceNames).toEqual(
    [{ source: 'base', name: 'item' }]
  );
  expect(workspace.export('links', { sourceId: 'base' })).toBe(before);
  expect(workspace.parse('b!', { sourceId: 'base' }).ok).toBe(false);
  workspace.import({ ...descriptor('old', 'item = "c" ;'), edition: 'old' });
  for (const invalid of [
    '',
    'start base missing',
    'extend base item old item',
    'replace base item base item',
    'start base start\n  start extension item',
    'extend base item extension item\n  replace extension item base item',
    'extend base item extension item\n  replace base item extension item',
    'discard base item',
    'start base start extra',
  ]) {
    expect(() =>
      workspace.compose(`grammar-substitutions:\n  ${invalid}`, options)
    ).toThrow();
  }
});
