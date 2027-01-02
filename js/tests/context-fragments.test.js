import { describe, expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';

const t = createTranslator();
const js = (source, from = 'python') =>
  t.translateFragment(source, from, 'javascript');
const compare =
  'if (a = b):\n    pritn("Equal")\nelse:\n    print("Not equal")';
const fn = `def main():\n    a = 10\n    b = 20\n    ${compare.replaceAll(
  '\n',
  '\n    '
)}\n`;
const create = 'let mut items = HashMap::new();';
const insert = 'items.insert("key", "value")';
const module = 'mod helper;\nuse crate::helper::greet;';
const rustFn = `fn main () { ${create} ${insert}; }`;

describe('context recovery and independent fragments', () => {
  it('recovers simple invalid comparisons while retaining valid user calls', () => {
    for (const snippet of [compare, fn, `${fn}\nmain()`]) {
      const out = js(snippet);
      expect(out).toContain('if (a === b)');
      expect(out).toContain('console.log("Equal")');
      expect(out).toContain('console.log("Not equal")');
    }
    expect(js('pritn("user function")')).toContain('pritn(');
    expect(js(`def pritn(x):\n    print(x)\n\n${compare}`)).toContain(
      'pritn("Equal")'
    );
  });
  it('limits spelling recovery to corresponding calls in the damaged branches', () => {
    const out = js(`pritn("before")\n${compare}\npritn("after")`);
    expect(out).toContain('pritn("before");');
    expect(out).toContain('console.log("Equal");');
    expect(out).toContain('pritn("after");');
    const unrelated = compare.replace('print(', 'other(');
    expect(js(`${unrelated}\nprint("outside")`)).toContain('pritn("Equal");');
    const multiple = compare.replace('\nelse:', '\n    another()\nelse:');
    expect(js(multiple)).toContain('pritn("Equal");');
    const compound = compare.replace('\nelse:', ' + another()\nelse:');
    expect(js(compound)).toContain('pritn("Equal") + another()');
    const reversed = compare
      .replace('pritn(', 'print(')
      .replace('print("Not', 'prnit("Not');
    expect(js(reversed)).toContain('console.log("Not equal");');
  });
  it('preserves independent Python assignments, calls and expression operands', () => {
    for (const [text, expected] of [
      ['a = 10', 'const a = 10;'],
      ['b = 20', 'const b = 20;'],
      ['a = b', 'const a = b;'],
      ['a == b', 'a === b;'],
      ['pritn("Equal")', 'pritn("Equal");'],
      ['print("Not equal")', 'console.log("Not equal");'],
      ['main()', 'main();'],
    ]) {
      expect(js(text).trim()).toBe(expected);
    }
    for (const expr of ['a', 'b', '"Equal"', '"Not equal"', '10', '20']) {
      expect(js(expr).trim()).toBe(`${expr};`);
    }
  });
  it('keeps both a definition and its call when writing a mixed fragment', () => {
    const source = `${fn}\nmain()`;
    const meta = t.toMeta(source, 'python');
    const written = t.fromMeta(meta, 'javascript', {
      from: 'python',
      fragment: true,
    });
    expect(written).toBe(js(source));
    expect(written).toContain('main();');
  });
  it('separates script and function map bindings and translates module items', () => {
    const code = [create, module, rustFn].join('\n');
    const result = js(code, 'rust');
    expect(result.match(/new Map\(\)/gu).length).toBe(2);
    expect(result).toContain('function main()');
    expect(result).toContain('items.set("key", "value");');
    expect(result).toContain('import { greet } from "./helper.js";');
    expect(js('mod helper;', 'rust')).toContain('import * as helper');
    expect(js('use crate::helper::greet;', 'rust')).toContain(
      'import { greet }'
    );
    for (const text of [rustFn, create, 'HashMap::new()']) {
      expect(js(text, 'rust')).toContain('new Map()');
    }
    for (const text of [insert, `${insert};`]) {
      expect(js(text, 'rust')).toContain('items.set(');
    }
    for (const text of ['"key"', '"value"', 'items']) {
      expect(js(text, 'rust')).toContain(text);
    }
  });
});
