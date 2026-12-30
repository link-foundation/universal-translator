// A text built at run time is an owned String in Rust (issue 25): the same
// examples as rust/tests/rust_texts.rs, read from examples/texts.
import { throws } from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'test-anywhere';

import { builtTexts, mainScope } from '../src/formal/rust-texts.js';
import { createTranslator } from '../src/index.js';
import { meaningDifference } from '../src/meta/tree.js';

const translator = createTranslator();
const example = (file) => readFileSync(`examples/${file}`, 'utf8');
const rust = (source, from = 'typescript') =>
  translator.fromMeta(translator.toMeta(source, from), 'rust');

describe('Rust owned texts, written', () => {
  it('writes the repeat-a-string task', () => {
    const repeat = example('programs/repeat-a-string.js');
    expect(
      translator.unsupportedConcepts(repeat, 'javascript', 'rust')
    ).toEqual([]);
    expect(rust(repeat, 'javascript')).toBe(
      example('programs/translated/repeat-a-string/repeat-a-string.rs')
    );
  });

  it('writes every owned spelling of the example and reads it back', () => {
    const meta = translator.toMeta(
      example('texts/owned-texts.ts'),
      'typescript'
    );
    const written = translator.fromMeta(meta, 'rust');
    expect(written).toBe(example('texts/owned-texts.rs'));
    expect(
      meaningDifference(meta, translator.toMeta(written, 'rust'))
    ).toBeUndefined();
    expect(translator.translate(written, 'rust', 'rust')).toBe(written);
  });

  it('infers the built variables and functions by scope', () => {
    const texts = builtTexts(
      translator.toMeta(example('texts/owned-texts.ts'), 'typescript')
    );
    expect([...texts.returning].sort()).toEqual([
      'frame',
      'greet',
      'label',
      'repeat',
      'shout',
    ]);
    expect([...texts.variables.get('label')]).toEqual(['name']);
    expect([...texts.variables.get('pick')]).toEqual([]);
    expect([...texts.variables.get('frame')].sort()).toEqual([
      'result',
      'side',
    ]);
    expect([...texts.variables.get(mainScope)].sort()).toEqual([
      'copy',
      'first',
      'line',
      'second',
      'shown',
    ]);
  });

  it('appends with push_str and joins with format!', () => {
    const written = rust(`function build(text: string, count: number): string {
  let result = '';
  result += text;
  result = result + count;
  result = result + text + '!';
  result = text + result;
  return result;
}
console.log(build('a', 1));`);
    expect(written).toContain('fn build(text: &str, count: i64) -> String {');
    expect(written).toContain('let mut result = String::new();');
    expect(written).toContain('result.push_str(text);');
    expect(written).toContain('result = format!("{}{}", result, count);');
    expect(written).toContain('result = format!("{}{}!", result, text);');
    expect(written).toContain('result = format!("{}{}", text, result);');
    expect(written).toContain('return result;');
  });

  it('borrows a built text where a function takes a &str', () => {
    const written = rust(`function greet(person: string): string {
  return 'Hello, ' + person;
}
function size(text: string, count: number): number {
  return count;
}
const first = greet('World');
console.log(greet(first));
console.log(greet(greet('you')));
console.log(size(first, 2));
console.log(size('plain', 2));`);
    expect(written).toContain('let first = greet("World");');
    expect(written).toContain('println!("{}", greet(&first));');
    expect(written).toContain('println!("{}", greet(&greet("you")));');
    expect(written).toContain('println!("{}", size(&first, 2));');
    expect(written).toContain('println!("{}", size("plain", 2));');
  });

  it('borrows a built text where the common library takes a &str', () => {
    const library = (source, from = 'typescript') =>
      translator.translate(source, from, 'rust', { commonLibrary: true });
    expect(
      library(example('programs/repeat-a-string.js'), 'javascript')
    ).toContain('print_line(&repeat("ha", 5));');
    const written = library(`function greet(person: string): string {
  return 'Hello, ' + person;
}
const first = greet('World');
const count: number = 2;
console.log(first);
console.log(first + count + greet('you'));
console.log('plain');`);
    expect(written).toContain('print_line(&first);');
    expect(written).toContain('write_text(&first);');
    expect(written).toContain('write_integer(count);');
    expect(written).toContain('write_text(&greet("you"));');
    expect(written).toContain('print_line("plain");');
    const routed = library(example('texts/owned-texts.ts'));
    expect(routed).toContain('print_line(&greet(&format!("a{}", 1)));');
    expect(routed).toContain('print_line(pick(word, 1));');
    expect(translator.translate(routed, 'rust', 'rust')).toBe(
      example('texts/owned-texts.rs')
    );
  });

  it('copies a parameter that grows and converts what is returned', () => {
    const written = rust(`function shout(words: string, calm: boolean): string {
  if (calm) {
    return words;
  }
  words = words + '!';
  return words;
}
console.log(shout('hey', false));`);
    expect(written).toContain('fn shout(words: &str, calm: bool) -> String {');
    expect(written).toContain('let mut words = String::from(words);');
    expect(written).toContain('words.push_str("!");');
    expect(written).toContain('return words;');
  });

  it('keeps a text that is never built as a &str', () => {
    const written = rust(`function pick(text: string, count: number): string {
  if (count > 0) {
    return text;
  }
  return 'none';
}
let word = 'some';
word = 'other';
console.log(pick(word, 1));`);
    expect(written).toContain('fn pick(text: &str, count: i64) -> &str {');
    expect(written).toContain('let mut word = "some";');
    expect(written).toContain('word = "other";');
    expect(written).toContain('println!("{}", pick(word, 1));');
    expect(written).not.toContain('String');
  });
});

describe('Rust text return lifetimes', () => {
  it('owns returned text when a borrowed result has no unique input lifetime', () => {
    const source = `function label(value: number): string {
  if (value < 0) {
    return 'negative';
  }
  return 'nonnegative';
}
function choose(left: string, right: string, first: boolean): string {
  if (first) {
    return left;
  }
  return right;
}
console.log(choose(label(-1), label(0), false));`;
    const meta = translator.toMeta(source, 'typescript');
    const written = rust(source);
    expect(written).toContain('fn label(value: i64) -> String {');
    expect(written).toContain(
      'fn choose(left: &str, right: &str, first: bool) -> String {'
    );
    expect(written).toContain('return String::from(left);');
    expect(written).toContain('choose(&label(-1), &label(0), false)');
    expect(
      meaningDifference(meta, translator.toMeta(written, 'rust'))
    ).toBeUndefined();
  });
});

describe('Rust owned texts, read', () => {
  it('reads the owned spellings as the texts they hold', () => {
    const source = example('texts/owned-spellings.rs');
    expect(translator.translate(source, 'rust', 'python')).toBe(
      example('texts/owned-spellings.py')
    );
    const written = translator.translate(source, 'rust', 'rust');
    expect(written).toContain('let mut joined = String::new();');
    expect(written).toContain('joined.push_str(first);');
    expect(written).toContain('joined = format!("{}-{}", joined, second);');
    expect(written).toContain('let mut line = format!("{}{}", name, copy);');
    expect(written).toContain('println!("{}", join(&line, copy));');
  });

  it('reads a borrow, a mutable borrow and a format of one value', () => {
    const read = (source) => translator.translate(source, 'rust', 'python');
    expect(
      read('fn main() { let a = "x"; let b = &a; println!("{}", &mut b); }')
    ).toBe(`a = "x"
b = a
print(b)
`);
    expect(
      read(
        'fn main() { let year: i64 = 2024; let shown = format!("{}", year); println!("{}", shown); }'
      )
    ).toContain('shown = f"{year}"');
    expect(
      read(
        'fn main() { let empty = format!(""); let plain = format!("a{}", "b"); println!("{}{}", empty, plain); }'
      )
    ).toContain('empty = ""');
  });

  it('recognizes owned Rust literal methods without erasing other calls', () => {
    const read = (expression, to = 'python') =>
      translator.translate(
        `fn main() { let s = ${expression}; println!("{}", s); }`,
        'rust',
        to
      );
    for (const method of ['to_owned', 'to_string']) {
      expect(read(`"déjà".${method}()`)).toBe(read('String::from("déjà")'));
      expect(read(`"".${method}()`)).toBe(read('String::new()'));
    }
    for (const value of ['"name"', '37']) {
      const owned = (expression) =>
        translator.translate(
          `fn main() { let x = ${value}; let s = ${expression}; println!("{}", s); }`,
          'rust',
          'python'
        );
      expect(owned('x.to_string()')).toBe(
        owned(value === '37' ? 'format!("{}", x)' : 'x')
      );
    }
    expect(read('"abc".to_string(3)', 'rust')).toContain('.to_string(3)');
    expect(read('flag.to_string()', 'rust')).toContain('flag.to_string()');
  });

  it('leaves the calls it does not know and the other languages alone', () => {
    expect(
      translator.translate(
        'fn main() { let a = String::from("x", "y"); a.push_str("b", "c"); }',
        'rust',
        'rust'
      )
    ).toContain('a.push_str("b", "c");');
    expect(
      translator.translate('text.push_str(other);', 'javascript', 'javascript')
    ).toContain('text.push_str(other);');
  });
});

it('reads a static Rust string lifetime before stripping storage qualifiers', () => {
  const { sources } = JSON.parse(example('rosetta/8088.json'));
  const original = translator.toMeta(sources.rust, 'rust');
  const written = translator.fromMeta(original, 'go');
  expect(written).toContain('func parity(value int) string {');
  expect(
    meaningDifference(original, translator.toMeta(written, 'go'))
  ).toBeUndefined();
});

describe('Rust character literals', () => {
  it('distinguishes scalar text from explicit numeric conversions', () => {
    for (const [literal, output] of [
      ["'π'", '"π"'],
      ["'\\x41'", '"A"'],
      ["'\\u{1_f600}'", '"😀"'],
      ["'\\''", '"\'"'],
      ["'\\\\'", '"\\\\"'],
      ["'\\n'", '"\\n"'],
      ["'π' as u32", '960'],
      ["'π' as u8", '192'],
      ["'π' as i8", '-64'],
      ["'\\0' as u32", '0'],
    ]) {
      const source = `fn main(){println!("{}", ${literal});}`;
      expect(translator.translate(source, 'rust', 'python')).toBe(
        `print(${output})\n`
      );
    }
  });

  it('retains the Rust character type alongside a static lifetime', () => {
    const source = "fn main(){let s: &'static str = \"a\"; let c: char = '❤';}";
    expect(rust(source, 'rust')).toBe(
      'fn main() {\n    let s = "a";\n    let c = \'\\u{2764}\';\n}\n'
    );
  });

  it('rejects invalid scalar literals and unsupported casts', () => {
    for (const literal of [
      "''",
      "'ab'",
      "'\\x80'",
      "'\\u{d800}'",
      "'\\u{110000}'",
      "'\\u{0000000}'",
      "'\\u{_a}'",
      "'\\a'",
      "'\t'",
      "'a' as f32",
      "'a'; let x = c as u32",
    ]) {
      expect(() =>
        translator.toMeta(`fn main(){let c = ${literal};}`, 'rust')
      ).toThrow();
    }
  });
});

it('retains the element type of a text literal and its replacements', () => {
  const source =
    'const words = ["apple", "orange"]; words[1] = "pear"; words[0] = words[1]; const first = words[0]; console.log(first); console.log(words.length); console.log(words[1]);';
  const meta = translator.toMeta(source, 'javascript');
  expect(meta.main.statements[0].type).toBe('array<text>');
  for (const [to, literal, update] of [
    [
      'rust',
      'Vec<String> = vec![String::from("apple"), String::from("orange")]',
      ' = String::from("pear");',
    ],
    ['c', 'const char * words[] = {"apple", "orange"}', ' = "pear"'],
    ['go', '[]string{"apple", "orange"}', ' = "pear"'],
  ]) {
    const output = translator.fromMeta(meta, to);
    expect(output).toContain(literal);
    expect(output).toContain(update);
    if (to === 'rust') {
      expect(output).toContain('words[0] = words[1].clone();');
      expect(output).toContain('first = words[0].clone();');
    }
    expect(
      meaningDifference(meta, translator.toMeta(output, to))
    ).toBeUndefined();
  }
});

it('reads mutable Rust parameters and gives only changed vectors mutable bindings', () => {
  const source =
    'fn change(mut values: Vec<i64>, extra: Vec<i64>) -> i64 { values[0] = extra[0]; return values[0]; }\nfn main() { println!("{}", change(vec![7], vec![9])); }';
  const meta = translator.toMeta(source, 'rust');
  const output = translator.fromMeta(meta, 'rust');
  expect(output).toContain('let mut values');
  expect(output).not.toContain('let mut extra');
  expect(
    meaningDifference(meta, translator.toMeta(output, 'rust'))
  ).toBeUndefined();
  for (const edit of ['values[0] = 9', 'values.append(9)']) {
    const text = `def change(values):\n    ${edit}\n    return values[0]\n\nprint(change([7]))\n`;
    const program = translator.toMeta(text, 'python');
    const result = translator.fromMeta(program, 'rust');
    expect(result).toContain('let mut values');
    expect(
      meaningDifference(program, translator.toMeta(result, 'rust'))
    ).toBeUndefined();
  }
});

it('keeps named text vectors usable by the next call', () => {
  const source =
    'def size(words):\n    return len(words)\n\nitems = ["apple", "plum"]\nprint(size(items))\nprint(size(items))\n';
  const program = translator.toMeta(source, 'python');
  const output = translator.fromMeta(program, 'rust');
  expect(output.split('size(items.clone())').length).toBe(3);
  expect(
    meaningDifference(program, translator.toMeta(output, 'rust'))
  ).toBeUndefined();
});

it('propagates text and text arrays through calls from untyped wrappers', () => {
  const source = `function search(text, entries) {
  if (entries[0] === text) { return 1; }
  return 0;
}
function forward(value, names) {
  return search(value, names);
}
console.log(forward("plum", ["plum", "apple"]));`;
  const meta = translator.toMeta(source, 'javascript');
  expect(meta.functions[0].parameters.map((item) => item.type)).toEqual([
    'text',
    'array<text>',
  ]);
  for (const [to, signature] of [
    ['go', 'search(text string, entries []string)'],
    ['rust', 'search(text: &str, entries: Vec<String>)'],
  ]) {
    const out = translator.fromMeta(meta, to);
    expect(out).toContain(signature);
    expect(meaningDifference(meta, translator.toMeta(out, to))).toBeUndefined();
  }
});

it('uses a text array type in both the parameter and the call', () => {
  const program = translator.toMeta(
    'function pick(names) { return names[names.length - 1]; } console.log(pick(["Amy", "Bea"]));',
    'javascript'
  );
  for (const [target, parameter, call] of [
    ['csharp', 'Pick(string[] names)', 'Pick(new string[]{"Amy", "Bea"})'],
    ['csharp@5', 'Pick(string[] names)', 'Pick(new string[]{"Amy", "Bea"})'],
    ['kotlin', 'pick(names: Array<String>)', 'pick(arrayOf("Amy", "Bea"))'],
    ['scala', 'pick(names: Array[String])', 'pick(Array("Amy", "Bea"))'],
    ['scala@2.9', 'pick(names: Array[String])', 'pick(Array("Amy", "Bea"))'],
    ['d', 'pick(string[] names)', 'pick(["Amy", "Bea"])'],
    ['groovy', 'pick(List<String> names)', 'pick(["Amy", "Bea"])'],
    ['nim', 'pick(names: seq[string])', 'pick(@["Amy", "Bea"])'],
    ['vb', 'Pick(names As String())', 'Pick({"Amy", "Bea"})'],
    [
      'pascal',
      'Pick(const Names: array of UTF8String)',
      "Pick(['Amy', 'Bea'])",
    ],
  ]) {
    const emitted = translator.fromMeta(program, target);
    expect(emitted).toContain(parameter);
    expect(emitted).toContain(call);
    const parsed = translator.toMeta(emitted, target);
    expect(parsed.functions[0].parameters[0].type).toBe('array<text>');
    expect(meaningDifference(program, parsed)).toBeUndefined();
  }
});

it('uses a later text list to type an empty slice argument in Go', () => {
  const source =
    'function size(words) { return words.length; } console.log(size([])); console.log(size(["apple"]));';
  const program = translator.toMeta(source, 'javascript');
  const output = translator.fromMeta(program, 'go');
  expect(output).toContain('size([]string{})');
  expect(
    meaningDifference(program, translator.toMeta(output, 'go'))
  ).toBeUndefined();
});

describe('Python text with nested literals', () => {
  it('keeps quotes, escapes and braces outside f-string expressions', () => {
    const source = `function echo(word) { return word; }
console.log(\`Hi \${echo("sky")}!\`);
console.log("test " + echo("a\\n}b"));`;
    const python = translator.translate(source, 'javascript', 'python');
    expect(python).toContain('print("Hi " + echo("sky") + "!")');
    expect(python).toContain('print("test " + echo("a\\n}b"))');
    expect(
      meaningDifference(
        translator.toMeta(source, 'javascript'),
        translator.toMeta(python, 'python')
      )
    ).toBeUndefined();
  });
});

it('balances interpolation brackets outside nested quoted arguments', () => {
  const input = `function echo(word) { return word; }
console.log(\`braces \${echo("}")} \${echo('{')} \${echo("x\\"}y")}!\`);`;
  const python = translator.translate(input, 'javascript', 'python');
  expect(python).toContain('echo("}")');
  expect(python).toContain('echo("{")');
  expect(python).toContain('echo("x\\"}y")');
  expect(
    meaningDifference(
      translator.toMeta(input, 'javascript'),
      translator.toMeta(python, 'python')
    )
  ).toBeUndefined();
  const ruby = translator.translate(input, 'javascript', 'ruby');
  expect(
    meaningDifference(
      translator.toMeta(input, 'javascript'),
      translator.toMeta(ruby, 'ruby')
    )
  ).toBeUndefined();
  expect(() => translator.toMeta('puts "#{echo("}")"', 'ruby')).toThrow();
  expect(() =>
    translator.toMeta('console.log(`${echo("}")`);', 'javascript')
  ).toThrow();
});

describe('text arrays allocated from a length', () => {
  for (const [from, source] of [
    [
      'javascript',
      'let words = new Array(3).fill(""); words[0] = "one"; console.log(words[0]);',
    ],
    ['python', 'words = ["💡"] * 3\nwords[0] = "one"\nprint(words[1])\n'],
    [
      'go',
      'package main\nimport "fmt"\nfunc main() { words := make([]string, 3); words[0] = "one"; fmt.Println(words[0]) }',
    ],
    [
      'rust',
      'fn main() { let mut words = vec![String::new(); 3]; words[0] = String::from("one"); println!("{}", words[0]); }',
    ],
  ]) {
    it(`keeps the string fill and stores when reading ${from}`, () => {
      const input = translator.toMeta(source, from);
      for (const to of ['javascript', 'go', 'rust', 'python', 'c']) {
        const output = translator.fromMeta(input, to);
        if (to === 'c') {
          expect(output).toContain('const char * words[3];');
        }
        if (to === 'go') {
          expect(output).toContain('make([]string, 3)');
          expect(output.includes('for ')).toBe(from === 'python');
        }
        if (to === 'rust') {
          expect(output).toContain('Vec<String> = vec![String::');
        }
        expect(
          meaningDifference(input, translator.toMeta(output, to))
        ).toBeUndefined();
      }
    });
  }
});

it('does not turn a single text-producing call into a call per slot in Go', () => {
  const input = translator.toMeta(
    'function get() { console.log(1); return "x"; } const words = new Array(3).fill(get()); console.log(words[0]);',
    'javascript'
  );
  const output = translator.fromMeta(input, 'go');
  expect(output).toContain('}(3, get())');
  expect(
    meaningDifference(input, translator.toMeta(output, 'go'))
  ).toBeUndefined();
});

it('retains the conversion to text when a single computed value is formatted', () => {
  const sources = [
    [
      'go',
      'package main\nimport "fmt"\nfunc main() { width := 3; result := fmt.Sprint(width); fmt.Println(result) }',
    ],
    [
      'go',
      'package main\nimport "fmt"\nfunc main() { width := 3; result := fmt.Sprintf("%v", width); fmt.Println(result) }',
    ],
    [
      'r',
      'width <- 3L\nresult <- paste0(width)\ncat(result, "\\n", sep = "")\n',
    ],
    [
      'd',
      'import std.stdio; import std.conv; void main() { auto width = 3; auto result = text(width); writeln(result); }',
    ],
    [
      'php',
      '<?php\n$width = 3;\n$result = "" . $width;\necho $result, "\\n";\n',
    ],
  ];
  for (const [from, source] of sources) {
    const input = translator.toMeta(source, from);
    expect(input.main.statements[1].value.kind).toBe('Interpolation');
    const output = translator.fromMeta(input, 'rust');
    expect(output).toContain('format!("{}", width)');
    expect(
      meaningDifference(input, translator.toMeta(output, 'rust'))
    ).toBeUndefined();
  }
});

it('resolves fmt.Sprint only for imported single integer and text arguments', () => {
  const program = (args, imports = 'import "fmt"') =>
    `package main\n${imports}\nfunc main() { result := fmt.Sprint(${args}); fmt.Println(result) }`;
  expect(rust(program('"ok"'), 'go')).toContain('result = "ok"');
  for (const source of [
    program('1, 2'),
    program('[]int{1, 2}'),
    program('true'),
    program('1.5'),
    program('1', ''),
  ]) {
    expect(() => rust(source, 'go')).toThrow('"fmt.Sprint"');
  }
});

it('translates shared Rust slices and vector references to typed Go parameters', () => {
  for (const [type, element] of [
    ['i64', 'int'],
    ['String', 'string'],
    ['f64', 'float64'],
  ]) {
    for (const spelling of [`&[${type}]`, `&Vec<${type}>`]) {
      const source = `fn count(items: ${spelling}) -> i64 { return items.len() as i64; }
fn main() {}`;
      const meta = translator.toMeta(source, 'rust');
      const output = translator.fromMeta(meta, 'go');
      expect(output).toContain(`func count(items []${element}) int`);
      expect(
        meaningDifference(meta, translator.toMeta(output, 'go'))
      ).toBeUndefined();
    }
  }
});

it('infers a recursive result from the base case after call-site inference', () => {
  for (const [language, source] of [
    [
      'javascript',
      'function wrap(value, n) { if (n > 0) { return wrap(value, n - 1); } return value; } console.log(wrap("abc", 2));',
    ],
    [
      'python',
      'def wrap(value, n):\n    if n > 0:\n        return wrap(value, n - 1)\n    return value\nprint(wrap("abc", 2))',
    ],
  ]) {
    const meta = translator.toMeta(source, language);
    expect(meta.functions[0].returnType).toBe('text');
    expect(translator.fromMeta(meta, 'rust')).toContain(
      'fn wrap(value: &str, n: i64) -> &str'
    );
  }
});

it('rejects implicit null pointers in partially filled C string arrays', () => {
  throws(
    () =>
      translator.toMeta(
        'int main(void) { const char * words[2] = {"one"}; }',
        'c'
      ),
    /null pointers/
  );
});

it('appends a Ruby newline even when the value already ends in a newline', () => {
  const input =
    'function echo(x) { return x; } console.log(echo("a\\n")); console.log("b\\n");';
  const output = translator.translate(input, 'javascript', 'ruby');
  expect(output).toContain('print(echo("a\\n"), "\\n")');
  expect(output).toContain('print("b\\n", "\\n")');
  expect(
    meaningDifference(
      translator.toMeta(input, 'javascript'),
      translator.toMeta(output, 'ruby')
    )
  ).toBeUndefined();
  expect(translator.translate('puts "a\\n"', 'ruby', 'javascript')).toBe(
    'console.log("a");\n'
  );
});

it('keeps grouped arithmetic inside the printed expression', () => {
  const input = 'const index = 0; console.log((1 - index) * 7);';
  const expected = translator.toMeta(input, 'javascript');
  for (const language of ['ruby', 'python@2']) {
    const emitted = translator.translate(input, 'javascript', language);
    expect(
      meaningDifference(expected, translator.toMeta(emitted, language))
    ).toBeUndefined();
  }
  expect(
    meaningDifference(
      expected,
      translator.toMeta('index = 0\nprint(1 - index) * 7\n', 'python@2')
    )
  ).toBeUndefined();
  for (const [language, call] of [
    ['ruby', 'puts'],
    ['python', 'print'],
  ]) {
    const other = translator.toMeta(
      `index = 0\n${call}(1 - index) * 7\n`,
      language
    );
    expect(meaningDifference(expected, other) !== undefined).toBe(true);
  }
});

it('appends owned text to file lines and preserves the operation on readback', () => {
  const source = `from common_library import read_file_lines
rows = read_file_lines("input.txt")
rows.append("extra")
print(len(rows))
`;
  const meta = translator.toMeta(source, 'python');
  for (const [target, append] of [
    ['rust', 'rows.push(String::from("extra"));'],
    ['javascript', 'rows.push("extra");'],
    ['go', 'rows = append(rows, "extra")'],
  ]) {
    const written = translator.fromMeta(meta, target);
    expect(written).toContain(append);
    if (target === 'rust') {
      expect(written).toContain('let mut rows = read_file_lines(');
    }
    expect(
      meaningDifference(meta, translator.toMeta(written, target))
    ).toBeUndefined();
  }
  throws(
    () =>
      translator.translate(
        source.replaceAll('read_file_lines', 'read_file'),
        'python',
        'rust'
      ),
    /unknown-member/
  );
});

it('carries text array lengths through C and Objective-C calls', () => {
  const source =
    'function last(words) { return words[words.length - 1]; } console.log(last(["a", "b c"]));';
  const original = translator.toMeta(source, 'javascript');
  for (const target of ['c', 'objc']) {
    const output = translator.fromMeta(original, target);
    expect(output).toContain('ut_array_length');
    expect(
      meaningDifference(original, translator.toMeta(output, target))
    ).toBeUndefined();
    throws(() => translator.toMeta(output.replace('}, 2)', '}, 1)'), target));
  }
});
