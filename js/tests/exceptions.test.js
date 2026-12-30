import { translationOnly } from './translation-only.js';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'test-anywhere';
import {
  createTranslator,
  detectLanguage,
  checkEquivalence,
} from '../src/index.js';
import { languageSyntax } from '../src/formal/languages.js';
import { parseProgram } from '../src/formal/parser.js';

const translator = createTranslator();
const source = readFileSync(
  new URL('../../examples/translation/exceptions.cpp', import.meta.url),
  'utf8'
);

function execute(source, language) {
  const result = spawnSync(
    language === 'python' ? 'python3' : 'node',
    [language === 'python' ? '-c' : '-e', source],
    { encoding: 'utf8' }
  );
  expect(result.stderr).toBe('');
  return result.status;
}

it('dispatches local C++ integer handlers on targets without native catches', () => {
  const nested =
    'int main(){try{try{throw 8;}catch(...){throw;}}catch(double x){return 2;}catch(int e){return e;}}';
  for (const input of [source, nested]) {
    for (const [target, emitted] of [
      ['rust', 'std::process::exit(8)'],
      ['go', 'import "os"'],
      ['ada', 'with Ada.Command_Line;'],
      ['agda', 'executeStatus (next (yield (integer (pos 8)))'],
      ['zig', 'pub fn main() u8'],
      ['lean', 'def main : IO UInt32'],
      ['kova', 'fn main() u8'],
      ['java', 'System.exit(8)'],
      ['wat', 'i64.const 8'],
      ['jvm', 'ldc2_w 8'],
    ]) {
      const check = checkEquivalence(translator, {
        source: input,
        from: 'cpp',
        to: target,
      });
      expect(check.translation).toContain(emitted);
      expect(check.equivalent).toBe(true);
    }
  }
  const fn =
    'int take(){try{throw 18;}catch(int e){return e;}} int main(){return 0;}';
  expect(translator.translate(fn, 'cpp', 'rust')).toContain('return 18;');
  const translation = translator.translate(source, 'cpp', 'go');
  expect(translation).toContain('os.Exit(8)');
  expect(
    checkEquivalence(translator, {
      source,
      from: 'cpp',
      to: 'go',
      translation: translation.replace('Exit(8)', 'Exit(9)'),
    }).equivalent
  ).toBe(false);
  for (const invalid of [
    source.replace('throw 8;', 'throw 256;'),
    source.replace('int i = 0;', 'notify();'),
    source.replace('catch (int e)', 'catch (double e)'),
    source.replace('throw 8;', 'throw 010;'),
    source.replace('return e;', 'throw;'),
  ]) {
    expect(() => translator.translate(invalid, 'cpp', 'rust')).toThrow();
  }
});

describe('typed exception handling', () => {
  it('reads Java qualified throws lists and local byte array declarations', () => {
    const java = `class Main {
      static void main(String[] args)
          throws java.io.IOException,
                 InterruptedException {
        byte[] contents = readBytes();
      }
    }`;
    const [mainClass] = parseProgram(java, languageSyntax('java')).items;
    const [method] = mainClass.items;
    expect(method.name).toBe('main');
    const [contents] = method.body.statements;
    expect(contents.kind).toBe('Declaration');
    expect(contents.type).toBe('source:byte [ ]');
    expect(contents.value.callee).toBe('readBytes');
    expect(() =>
      parseProgram(
        java.replace('InterruptedException {', '{'),
        languageSyntax('java')
      )
    ).toThrow();
  });

  it('distinguishes a try body, typed handler and throw value', () => {
    const meta = translator.toMeta(source, 'cpp');
    const [attempt] = meta.main.statements;
    expect(attempt.kind).toBe('Try');
    expect(attempt.body.statements[1].kind).toBe('Throw');
    expect(attempt.body.statements[1].value.value).toBe(8);
    expect(attempt.handlers[0].type).toBe('integer');
    expect(attempt.handlers[0].body.statements[0].value.type).toBe('integer');
  });

  it('executes the issue example with the same exit status', () => {
    for (const target of ['python', 'javascript']) {
      const translation = translator.translate(source, 'cpp', target);
      if (!translationOnly) {
        expect(execute(translation, target)).toBe(8);
      }
    }
  });

  it('lowers a local C++ integer throw and catch to C control flow', () => {
    const result = translator.translatePartial(source, 'cpp', 'c');
    expect(result.complete).toBe(true);
    expect(result.text).toContain('goto _ut_dispatch');
    expect(result.text).toContain('int e = _ut_payload');
  });

  it('rejects C exception paths that need a different type or unwinding', () => {
    for (const [text, error] of [
      [source.replace('throw 8;', 'throw 010;'), /portable C\+\+ int literal/],
      [
        source.replace('throw 8;', 'throw 40000;'),
        /portable C\+\+ int literal/,
      ],
      [
        source.replace('catch (int e)', 'catch (int &e)'),
        /known C\+\+ catch type/,
      ],
      [source.replace('throw 8;', 'unknown(); throw 8;'), /cannot unwind Call/],
      [
        source.replace('catch (int e)', 'catch (double e)'),
        /local matching handler/,
      ],
    ]) {
      expect(() => translator.translate(text, 'cpp', 'c')).toThrow(error);
    }
  });

  it('detects the source as C++ after a complete parse', () => {
    expect(detectLanguage(source)[0].id).toBe('cpp');
  });

  it('matches the thrown type and skips mismatched handlers', () => {
    const source =
      'int main() { try { throw 8; } catch (double realError) { return 3; } catch (int caughtError) { return caughtError; } }';
    for (const target of ['python', 'javascript']) {
      const translation = translator.translate(source, 'cpp', target);
      if (!translationOnly) {
        expect(execute(translation, target)).toBe(8);
      }
    }
  });

  it('preserves a catch-all and nested rethrow', () => {
    const source =
      'int main() { try { try { throw 8; } catch (...) { throw; } } catch (int e) { return e; } }';
    for (const target of ['python', 'javascript']) {
      const translation = translator.translate(source, 'cpp', target);
      if (!translationOnly) {
        expect(execute(translation, target)).toBe(8);
      }
    }
  });

  it('preserves user bindings around runtime carriers', () => {
    const source =
      'int main() { int _ut_error0 = 5; try { throw 8; } catch(int e) { return _ut_error0 + e; } }';
    const translation = translator.translate(source, 'cpp', 'python');
    if (!translationOnly) {
      expect(execute(translation, 'python')).toBe(13);
    }
  });

  it('retains finally execution when a function returns', () => {
    const source = `function result() {
  try { return 8; } finally { console.log(1); }
}
console.log(result());`;
    for (const target of ['python', 'javascript']) {
      const translation = translator.translate(source, 'javascript', target);
      if (!translationOnly) {
        const result = spawnSync(
          target === 'python' ? 'python3' : 'node',
          [target === 'python' ? '-c' : '-e', translation],
          { encoding: 'utf8' }
        );
        expect(result.stderr).toBe('');
        expect(result.status).toBe(0);
        expect(result.stdout).toBe('1\n8\n');
      }
    }
  });

  it('writes typed exception statements as fragments', () => {
    const result = translator.translatePartial(
      'try { throw 8; } catch (int e) { return e; }',
      'cpp',
      'python',
      { fragment: true }
    );
    expect(result.complete).toBe(true);
    expect(result.text).toContain('except BaseException');
    expect(result.text).toContain('return e');
    expect(result.text.includes('SystemExit')).toBe(false);
  });
});

it('separates entry returns from returns in a nested callable', () => {
  const local =
    'const n = (() => {if(flag){return 1;}else{return 3;}})(); console.log(n);';
  const main = 'int main(){if(1>0){return 8;}}';
  for (const to of ['javascript', 'typescript']) {
    const nested = translator.translate(local, 'javascript', to);
    expect(nested.includes('process.exit(')).toBe(false);
    expect(nested).toContain('return 3;');
    expect(translator.translate(main, 'cpp', to)).toContain('process.exit(');
  }
});

it('keeps input guards and the original payload across a C++ rethrow', () => {
  const input = readFileSync(
    new URL(
      '../../examples/translation/exceptions-control.cpp',
      import.meta.url
    ),
    'utf8'
  );
  expect(translator.fromMeta(translator.toMeta(input, 'cpp'), 'cpp')).toContain(
    'catch (long ignored)'
  );
  for (const target of ['python', 'javascript', 'typescript']) {
    const code = translator.translate(input, 'cpp', target);
    expect(code).toContain('"cpp:long"');
    if (!translationOnly && target !== 'typescript') {
      expect(execute(code, target)).toBe(42);
    }
  }
  for (const to of [
    'rust',
    'go',
    'wat',
    'jvm',
    'bash',
    'ada',
    'lean',
    'java',
    'elixir',
    'zig',
  ]) {
    const check = checkEquivalence(translator, {
      source: input,
      from: 'cpp',
      to,
    });
    expect(check.equivalent).toBe(true);
  }
  const rust = translator.translate(input, 'cpp', 'rust');
  for (const expected of [
    'if ut_payload0 == 0',
    'return 4;',
    'if ut_payload0 == 1',
    'return 10;',
    'return 14;',
    'std::process::exit(42)',
  ]) {
    expect(rust).toContain(expected);
  }
  const changed = input.replace('throw;', 'return caught;');
  expect(translator.translate(changed, 'cpp', 'rust')).toContain('return 9;');
  for (const invalid of [
    input.replace('caught = 9;', 'notify();'),
    input.replace('caught = 9;', '_ut_raised0 = 9;'),
    input.replace('value + _ut_raised0', 'value + 32767'),
    input.replace('throw 6;', 'throw 6.0;'),
  ]) {
    expect(() => translator.translate(invalid, 'cpp', 'rust')).toThrow();
  }
});

it('keeps local integer guards in both arms and resolves octal initializers', () => {
  const code =
    'int f(int p){int a=010;try{if(p<0){throw 7;}else{throw 8;}}catch(int x){return a*x;}} int main(){return 0;}';
  const rust = translator.translate(code, 'cpp', 'rust');
  expect(rust).toContain('return 56;');
  expect(rust).toContain('return 64;');
});
