import { describe, expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';
import { walk } from '../src/meta/tree.js';

const translator = createTranslator();
const main = (statements, extra = '') => `
class Main {
    public static void main(String[] args) {
        ${statements}
    }
}
${extra}
`;

const create = 'StringBuilder builder = new StringBuilder();';
const print = 'System.out.println(builder.toString());';

function declarations(source) {
  const found = [];
  walk(translator.toMeta(source, 'java'), (item) => {
    if (item.kind === 'Declaration' && item.name === 'builder') {
      found.push(item);
    }
  });
  return found;
}

describe('Java source StringBuilder', () => {
  it('lowers statement append and snapshot to mutable text', () => {
    const source = main(`${create} builder.append("café"); ${print}`);
    const [builder] = declarations(source);
    expect(builder.type).toBe('text');
    expect(builder.mutable).toBe(true);
    walk(translator.toMeta(source, 'java'), (item) => {
      expect(item.callee === 'builder.append').toBe(false);
    });
  });

  for (const [label, source] of [
    [
      'an escaped reference',
      main(
        `${create} StringBuilder alias = builder; alias.append("!"); ${print}`
      ),
    ],
    [
      'a numeric append overload',
      main(`${create} builder.append(1); ${print}`),
    ],
    [
      'a nullable parameter',
      main(
        'Helper.build(null);',
        `class Helper {
            static void build(String word) {
                ${create} builder.append(word); ${print}
            }
        }`
      ),
    ],
    [
      'a parameter reassigned before append',
      main(
        'Helper.build("literal");',
        `class Helper {
            static void build(String word) {
                word = null;
                ${create} builder.append(word); ${print}
            }
        }`
      ),
    ],
    [
      'a shadowing class',
      main(
        `${create} ${print}`,
        'class StringBuilder { public String toString() { return "custom"; } }'
      ),
    ],
  ]) {
    it(`keeps ${label} outside the recognized text subset`, () => {
      const [builder] = declarations(source);
      expect(builder.type).toBe('source:StringBuilder');
      expect(builder.value.callee).toBe('new StringBuilder');
    });
  }
});
