import { describe, expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();

describe('control flow in published programs', () => {
  it('keeps unconditional loops and their exits in Go and Rust', () => {
    const go =
      'package main\nimport (\n"fmt"\n)\nfunc main(){for { fmt.Println(0xfe); break }}';
    const rust = 'fn main(){loop { println!("{}", 0xfe); break; }}';
    const expected = 'while True:\n    print(254)\n    break\n';
    expect(translator.translate(go, 'go', 'python')).toBe(expected);
    expect(translator.translate(rust, 'rust', 'python')).toBe(expected);
  });

  it('retains each Go import separately', () => {
    expect(
      translator.toMeta('import (\n"fmt"\n"math"\n)\n', 'go').imports
    ).toEqual(['import "fmt"', 'import "math"']);
  });

  it('ends a Python suite at the logical newline', () => {
    const source =
      'if True: print(0xde); print(0xfe)\nelse: print(1)\nprint(2)';
    expect(translator.translate(source, 'python', 'javascript')).toBe(
      'if (true) {\n    console.log(222);\n    console.log(254);\n} else {\n    console.log(1);\n}\nconsole.log(2);\n'
    );
  });

  it('binds an unbraced else to the nearest JavaScript if', () => {
    const source =
      'if (x) if (y) console.log(0xde); else console.log(0xfe);\nwhile (z) break;';
    expect(translator.translate(source, 'javascript', 'python')).toBe(
      'if x:\n    if y:\n        print(222)\n    else:\n        print(254)\nwhile z:\n    break\n'
    );
  });

  it('rejects invalid suites, imports, lexical declarations and unsupported values', () => {
    for (const [language, source] of [
      ['python', 'if True: if True: print(1)'],
      ['go', 'import ("fmt" "os")'],
      ['javascript', 'if (a) let x = 1;'],
      ['javascript', 'console.log(0x20000000000001);'],
      ['rust', 'loop { break 42; }'],
    ]) {
      expect(() => translator.toMeta(source, language)).toThrow();
    }
  });
});
