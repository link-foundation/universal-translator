import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';
import { termsOf, unsupportedReason } from '../src/meta/ontology.js';
const translator = createTranslator();

describe('library members', () => {
  it('resolves array length, text length and absolute value by meaning', () => {
    const source = readFileSync(
      new URL(
        '../../examples/programs/library-member-resolution.js',
        import.meta.url
      ),
      'utf8'
    );
    const terms = termsOf(translator.toMeta(source, 'javascript'));
    for (const term of [
      'library-array-length',
      'library-utf16-length',
      'library-absolute-value',
      'library-print-line',
    ]) {
      expect(terms.has(term)).toBe(true);
    }
    const python = translator.translate(source, 'javascript', 'python');
    expect(python).toContain('abs(signed_value)');
    expect(python).toContain('len(items)');
    expect(python).toContain('ut_utf16_length(text)');
    expect(
      termsOf(translator.toMeta(python, 'python')).has('library-utf16-length')
    ).toBe(true);
    expect(
      termsOf(translator.toMeta('print(len("a😀"))', 'python')).has(
        'library-scalar-length'
      )
    ).toBe(true);
    expect(
      translator.unsupportedConcepts('print(abs(-4))', 'python', 'bash')
    ).toEqual([]);
    expect(translator.translate('print(abs(-4))', 'python', 'bash')).toContain(
      'ut_integer_abs'
    );
  });

  it('records array construction, division wrappers, and introspection as library operations', () => {
    const source = `
const values = new Array(3).fill(0);
console.log(Math.trunc(7 / 2), Math.floor(-7 / 2));
console.log(Object.getPrototypeOf(values).constructor);
`;
    const terms = termsOf(translator.toMeta(source, 'javascript'));
    for (const term of [
      'library-array-construction',
      'library-integer-division',
      'library-floor-division',
      'library-question-type',
    ]) {
      expect(terms.has(term)).toBe(true);
    }
    const [issue] = translator.unsupportedConcepts(
      'import inspect as details\ndetails.getsource(meaning)\n',
      'python',
      'ruby'
    );
    expect(issue.concept).toBe('question');
    expect(issue.reason).toContain('"details.getsource"');
  });

  it('keeps array and string overloads in scope and honors a user function', () => {
    const source = `
function arrayCount() {
  const values = [1];
  return values.length;
}
function stringCount() {
  const values = '😀';
  return values.length;
}
console.log(arrayCount(), stringCount());
`;
    const python = translator.translate(source, 'javascript', 'python');
    expect(python).toContain('return len(values)');
    expect(python).toContain('return ut_utf16_length(values)');
    const shadowed =
      'def len(items):\n    return 17\nitems = [1]\nprint(len(items))\n';
    expect(
      termsOf(translator.toMeta(shadowed, 'python')).has('library-array-length')
    ).toBe(false);
  });

  it('requires the array length member form used by the source language', () => {
    for (const member of ['values.length()', 'values.count']) {
      const source = `const values = [1];\nconsole.log(${member});`;
      const [issue] = translator.unsupportedConcepts(
        source,
        'javascript',
        'python'
      );
      expect(issue.reason).toContain(`"${member.replace('()', '')}"`);
    }
  });

  it('preserves library operations when Python names shadow builtins', () => {
    const source = `
function abs(value) { return value; }
function len(value) { return 12; }
const values = [1, 2, 3];
console.log(Math.abs(4), abs(-4), values.length, len(values));
`;
    const python = translator.translate(source, 'javascript', 'python');
    expect(python).toContain('(4).__abs__()');
    expect(python).toContain('values.__len__()');
    const terms = termsOf(translator.toMeta(python, 'python'));
    expect(terms.has('library-absolute-value')).toBe(true);
    expect(terms.has('library-array-length')).toBe(true);
  });
});

describe('compound values', () => {
  it('keeps the C array bound and fills omitted initializer elements with zero', () => {
    const translate = (declaration, format = '%d') =>
      translator.translate(
        `int main(void) { ${declaration} printf("${format}\\n", values[3]); return 0; }`,
        'c',
        'javascript'
      );
    expect(translate('int values[4] = {0};')).toContain(
      'const values = new Array(4).fill(0);'
    );
    const mixed = translate('int values[4] = {5, 0, 7};');
    expect(mixed).toContain(
      'const values = new Array(4).fill(0);\nvalues[0] = 5;\nvalues[2] = 7;'
    );
    expect(translate('int values[4] = {1, 2, 3, 4};')).toContain(
      'const values = [1, 2, 3, 4];'
    );
    expect(translate('int values[] = {1, 2, 3, 4};')).toContain(
      'const values = [1, 2, 3, 4];'
    );
    expect(translate('double values[4] = {-0.0, 2.5};', '%g')).toContain(
      'const values = new Array(4).fill(0.0);\nvalues[0] = -0.0;\nvalues[1] = 2.5;'
    );
    expect(() => translate('int values[2] = {1, 2, 3};')).toThrow(
      'Too many elements in C array initializer'
    );
  });

  it('reads fixed Rust repeat arrays and preserves Rust vector growth', () => {
    for (const [array, emitted] of [
      ['[\n7\n;\n3\n]', 'new Array(3).fill(7)'],
      ['[-7; 0]', 'new Array(0).fill(-7)'],
      ['[7,\n9,]', '[7, 9]'],
      ['[]', '[]'],
    ]) {
      const source = `fn main() { let values = ${array}; println!("{}", values.len()); }`;
      const output = translator.translate(source, 'rust', 'javascript');
      expect(output).toContain(`const values = ${emitted};`);
      expect(output).toContain('console.log(values.length);');
    }

    const vector = `fn main() {
        let count = 3;
        let mut values = vec![\n7; count\n];
        values.push(8);
    }`;
    const output = translator.translate(vector, 'rust', 'javascript');
    expect(output).toContain('const values = new Array(count).fill(7);');
    expect(output).toContain('values.push(8);');
    expect(() =>
      translator.translate(
        vector.replace('vec![\n7; count\n]', '[7; 3]'),
        'rust',
        'javascript'
      )
    ).toThrow('does not support unknown-member');

    for (const array of [
      '[7; -1]',
      '[7; 2.0]',
      '[7; count]',
      '[effect(); 3]',
      '["x"; 3]',
    ]) {
      expect(() =>
        translator.toMeta(`fn main() { let values = ${array}; }`, 'rust')
      ).toThrow(
        'Rust array repetition requires a numeric literal and a nonnegative literal length'
      );
    }
  });

  it('resolves array append receivers in their own lexical scope', () => {
    const source = `
function total() {
  const values = [1];
  if (true) { values.push(2); }
  return values.length;
}
function scalar() {
  const values = 4;
  return values;
}
console.log(total(), scalar());
`;
    expect(translator.translate(source, 'javascript', 'python')).toContain(
      'values.append(2)'
    );
    const unresolved = source.replace('return values;', 'values.push(3);');
    expect(() =>
      translator.translate(unresolved, 'javascript', 'python')
    ).toThrow('python does not support unknown-member');
  });

  it('reports the declared collection capability even on the common library route', () => {
    const source = readFileSync('examples/programs/stack.js', 'utf8');
    const options = { commonLibrary: true };
    expect(
      termsOf(translator.toMeta(source, 'javascript')).has('common-collections')
    ).toBe(true);
    expect(
      translator.unsupportedConcepts(source, 'javascript', 'c', options)
    ).toEqual([]);
    expect(
      translator.unsupportedConcepts(
        source,
        'javascript',
        'javascript@es5',
        options
      )
    ).toEqual([]);
    expect(
      translator.unsupportedConcepts(source, 'javascript', 'agda')
    ).toEqual([]);
    const withPower = `${source}\nconsole.log(2 ** 3);`;
    expect(
      translator.unsupportedConcepts(withPower, 'javascript', 'agda')
    ).toEqual([]);
    // The equation runtime cannot preserve a signed zero.
    const unsupported = `${source}\nconsole.log(-0.0);`;
    expect(
      translator
        .unsupportedConcepts(unsupported, 'javascript', 'agda')
        .filter(({ concept }) => concept === 'common-collections')
    ).toEqual([
      {
        concept: 'common-collections',
        reason: `${unsupportedReason('common-collections', 'agda')}: "stackCreate", "stackPeek", "stackPop", "stackPush", "stackSize"`,
      },
    ]);
  });
});

it('validates the operation and arity of every collection phrase', async () => {
  const { collectionOperations } = await import('../src/meta/collections.js');
  const { collectionPhrase, collectionNode } =
    await import('../src/meta/collection-phrases.js');
  const { productionSchema } = await import('../src/meta/natural-syntax.js');
  for (const [operation, { arity }] of collectionOperations) {
    const input = {
      kind: 'CollectionCall',
      operation,
      arguments: Array.from({ length: arity }, (_, value) => ({
        kind: 'Number',
        value,
      })),
    };
    const { key, slots } = collectionPhrase(input);
    expect(key).toBe(operation);
    expect(Object.keys(slots)).toEqual([
      ...productionSchema.get(key).captures.keys(),
    ]);
    expect(collectionNode(key, slots)).toEqual(input);
    expect(() =>
      collectionPhrase({ ...input, arguments: [...input.arguments, input] })
    ).toThrow('Invalid arguments');
  }
});
