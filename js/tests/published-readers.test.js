import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';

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

describe('published declarations', () => {
  it('reads initializers in order and keeps the declared types', () => {
    for (const [language, source] of [
      ['javascript', 'let x = 2,\n y = x + 1; console.log(y);'],
      ['typescript', 'const x: number = 2, y: number = x + 1; console.log(y);'],
    ]) {
      expect(translator.translate(source, language, 'python')).toBe(
        'x = 2\ny = x + 1\nprint(y)\n'
      );
    }
  });

  it('keeps every initializer outside the repeated body', () => {
    const source = 'for (let i=0, stop=3; i<stop; i++) console.log(i);';
    expect(translator.translate(source, 'javascript', 'python')).toBe(
      'i = 0\nstop = 3\nwhile i < stop:\n    print(i)\n    i += 1\n'
    );
  });

  it('checks each lexical binding and keeps comma expressions unsupported', () => {
    for (const source of [
      'const a=1, b=2; b=3;',
      'const a=1, b;',
      'let x=1, x=2;',
      'a=1, b=2;',
    ]) {
      expect(() => translator.toMeta(source, 'javascript')).toThrow();
    }
  });

  it('only treats complete Rust extern crate declarations as imports', () => {
    expect(translator.toMeta('extern crate core;\n', 'rust').imports).toEqual([
      'extern crate core',
    ]);
    expect(() => translator.toMeta('extern crate core x;', 'rust')).toThrow();
  });
});

describe('Go rune and raw string literals', () => {
  const go = (expr) =>
    `package main\nimport "fmt"\nfunc main(){ fmt.Println(${expr}) }`;
  it('decodes each Go rune as one integer scalar', () => {
    for (const [literal, code] of [
      ["'a'", 97],
      ["'🚀'", 128640],
      ["'\\n'", 10],
      ["'\\''", 39],
      ["'\\377'", 255],
      ["'\\xFF'", 255],
      ["'\\u03c0'", 960],
      ["'\\U0001f680'", 128640],
    ]) {
      expect(translator.translate(go(literal), 'go', 'python')).toBe(
        `print(${code})\n`
      );
    }
  });
  it('leaves backslashes literal in raw strings and strips carriage returns', () => {
    expect(translator.translate(go('`a\\n\r\nb`'), 'go', 'python')).toBe(
      'print("a\\\\n\\nb")\n'
    );
  });
  it('rejects invalid scalars, escapes, delimiters and lengths', () => {
    for (const literal of [
      "''",
      "'xy'",
      "'\\400'",
      "'\\x1'",
      "'\\777'",
      "'\\uD800'",
      "'\\U00110000'",
      "'\\\"'",
      "'\\z'",
      "'\\+01'",
      '`oops',
    ]) {
      expect(() => translator.toMeta(go(literal), 'go')).toThrow();
    }
  });
});

describe('Go multiple assignment', () => {
  it('evaluates calls in order and binds each result to a fresh name', () => {
    const source = 'func main(){a,b := first(),second(); fmt.Println(a,b)}';
    const result = translator.translate(source, 'go', 'javascript');
    expect(result).toBe(
      'const utAssignment5 = first();\nconst utAssignment7 = second();\nconst a = utAssignment5;\nconst b = utAssignment7;\nconsole.log(`${a} ${b}`);\n'
    );
  });

  it('captures both old values for a Fibonacci update', () => {
    const source =
      'package main\nimport "fmt"\nfunc main(){a,b := 1,2; a,b = b,a+b; fmt.Println(a,b)}';
    for (const to of ['python', 'rust', 'javascript']) {
      const check = (translation) =>
        checkEquivalence(translator, {
          source,
          from: 'go',
          to,
          translation,
        });
      const report = check();
      expect(report.equivalent).toBe(true);
      expect(
        check(report.translation.replace('a + b', 'a + a')).equivalent
      ).toBe(false);
    }
  });

  it('rejects uncertain bindings, mixed declarations and non-scalar targets', () => {
    for (const statement of [
      'a,b = 1,2',
      'a := 1; a,b := 2,3',
      'a,b := a,1',
      'a,b := pair()',
      'a,b := 1,2,3',
      'a,a := 1,2',
      'n1,n_1 := 1,2',
      'a,_ := 1,2',
      'a,b[0] = 1,2',
      'a,b := 1,2; A,b = b,a',
    ]) {
      expect(() =>
        translator.toMeta(`func main(){${statement}}`, 'go')
      ).toThrow();
    }
  });
});

describe('JavaScript conditional returns', () => {
  for (const language of ['javascript', 'typescript']) {
    it(`evaluates one arm per level in ${language} returns and arrows`, () => {
      const expected = translator.translate(
        'function pick(x){if(x>0){if(x>1){return first();}else{return second();}}else if(x<0){return -1;}else{return 0;}}',
        language,
        'python'
      );
      for (const expression of [
        'x > 0 ? x > 1 ? first() : second() : x < 0 ? -1 : 0',
        '(x > 0 ? (x > 1 ? first() : second()) : (x < 0 ? -1 : 0))',
      ]) {
        for (const source of [
          `function pick(x){return ${expression}}`,
          `const pick = (x) => ${expression};`,
        ]) {
          expect(translator.translate(source, language, 'python')).toBe(
            expected
          );
        }
      }
    });
  }

  it('keeps test calls lazy and respects arrow function boundaries', () => {
    const source = 'function pick(){return check() ? first() : second();}';
    expect(translator.translate(source, 'javascript', 'python')).toBe(
      'def pick():\n    if check():\n        return first()\n    else:\n        return second()\n'
    );
    const fn = translator.toMeta(
      'function pick(){return x => x > 1 ? 1 : 0;}',
      'javascript'
    ).functions[0];
    const returned = fn.body.statements[0];
    expect(returned.kind).toBe('Return');
    expect(returned.value.kind).toBe('BlockLambda');
    expect(returned.value.body.statements[0].kind).toBe('If');
  });

  it('rejects empty arms and cannot consume the next statement', () => {
    for (const body of [
      'x ? 1',
      'x ? : 2',
      'x ? 1 :',
      'x ? 1; : 2',
      '? 1 : 2',
    ]) {
      expect(() =>
        translator.toMeta(`function f(x){return ${body};}`, 'javascript')
      ).toThrow();
    }
  });

  it('detects an altered negative arm after translation', () => {
    const source =
      'const sign = x => x > 0 ? 1 : x < 0 ? -1 : 0; console.log(sign(7));';
    for (const to of ['python', 'go', 'rust']) {
      const check = (translation) =>
        checkEquivalence(translator, {
          source,
          from: 'javascript',
          to,
          translation,
        });
      const report = check();
      expect(report.equivalent).toBe(true);
      expect(
        check(report.translation.replace('return -1', 'return -2')).equivalent
      ).toBe(false);
    }
  });
});

describe('absolute dotted Python imports', () => {
  it('retains the module path, aliases and wildcard in import metadata', () => {
    const source =
      'from package.module.sub import item, other as alias\nfrom package.module import *; print(1)';
    const program = translator.toMeta(source, 'python');
    expect(program.imports).toEqual([
      'from package.module.sub import item , other as alias',
      'from package.module import *',
    ]);
    expect(program.main.statements.length).toBe(1);
  });

  it('rejects incomplete or malformed dotted imports', () => {
    for (const source of [
      'from a..b import c',
      'from a.b import',
      'from a.b import x as',
      'from a.b import x as class',
      'from a.b import x,',
      'from a.b import *, x',
      'from a.b import x + 1',
    ]) {
      expect(() => translator.toMeta(source, 'python')).toThrow();
    }
  });
});

describe('Go and Rust scalar constants', () => {
  it('keeps visible file and local constants in declaration order', () => {
    const go =
      'package main\nconst limit=4\nfunc main(){const label string="count"; fmt.Println(label); fmt.Println(limit)}';
    const rust =
      'const LIMIT:usize=4; fn main(){const LABEL:&str="count"; println!("{}",LABEL); println!("{}",LIMIT);}';
    for (const [language, source] of [
      ['go', go],
      ['rust', rust],
    ]) {
      expect(translator.translate(source, language, 'python')).toBe(
        'limit = 4\nlabel = "count"\nprint(label)\nprint(limit)\n'
      );
    }
  });

  it('keeps boolean conditions and typed real values', () => {
    const go =
      'func main(){const scale float64=1.5; const flag=true; if flag {fmt.Println(scale)}}';
    const rust =
      'fn main(){const SCALE:f64=1.5; const FLAG:bool=true; if FLAG {println!("{}",SCALE);}}';
    for (const [language, source] of [
      ['go', go],
      ['rust', rust],
    ]) {
      expect(translator.translate(source, language, 'python')).toBe(
        'scale = 1.5\nflag = True\nif flag:\n    print(scale)\n'
      );
    }
  });

  it('rejects invalid initializers, writes and unsupported scope changes', () => {
    for (const [language, source] of [
      ['go', 'const limit int'],
      ['go', 'const limit = read()'],
      ['go', 'const limit bool = 1'],
      ['go', 'func main(){const n=4; n++}'],
      ['go', 'func main(){const x=1; x := 2}'],
      ['go', 'func main(){if true {const x=1};fmt.Println(x)}'],
      ['go', 'const limit=4\nfunc read() int {return limit}'],
      ['rust', 'const LIMIT=2;'],
      ['rust', 'const LIMIT:i64=2'],
      ['rust', 'const LIMIT:usize=-1;'],
      ['rust', "const LABEL:&str='a';"],
      ['rust', 'const LIMIT:i32=2147483648;'],
      ['rust', 'fn main(){const N:i64=1; N+=1;}'],
      ['rust', 'const N:i64=1; fn main(){let n=2;}'],
      ['rust', 'const N:i64=1; fn read()->i64{return N;}'],
    ]) {
      expect(() => translator.toMeta(source, language)).toThrow();
    }
  });
});

describe('Python enumeration', () => {
  it('evaluates the iterable once and advances before continue or index reassignment', () => {
    const source =
      'for i, x in enumerate(read(), -2):\n    if i == 2: continue\n    print(i)\n    i = 9\n    print(x)';
    expect(translator.translate(source, 'python', 'python')).toBe(
      'ut_enumerate1 = -2\nfor ut_element1 in read():\n    i = ut_enumerate1\n    x = ut_element1\n    ut_enumerate1 += 1\n    if i == 2:\n        continue\n    print(i)\n    i = 9\n    print(x)\n'
    );
    expect(
      translator.translate(
        'for i, x in enumerate(xs): print(x)',
        'python',
        'python'
      )
    ).toBe(
      'ut_enumerate1 = 0\nfor ut_element1 in xs:\n    i = ut_enumerate1\n    x = ut_element1\n    ut_enumerate1 += 1\n    print(x)\n'
    );
  });
  it('rejects uncertain bindings and unsupported iteration forms', () => {
    for (const source of [
      'for i, i in enumerate(xs): print(i)',
      'for i, x in enumerate(xs, read()): print(i)',
      'for i, x in zip(a,b): print(i)',
      'for i, x in enumerate(xs): print(i)\nprint(x)',
      'enumerate = custom\nfor i, x in enumerate(xs): print(i)',
    ]) {
      expect(() => translator.toMeta(source, 'python')).toThrow();
    }
  });
});

describe('JavaScript array index spreads', () => {
  it('enumerates holes in order and preserves an empty result', () => {
    for (const language of ['javascript', 'typescript']) {
      expect(
        translator.translate(
          'const a=[...Array(4).keys()]; console.log(a[2]);',
          language,
          'python'
        )
      ).toBe('a = [0, 1, 2, 3]\nprint(a[2])\n');
      expect(
        translator.translate(
          'const a=[...Array(0).keys()];',
          language,
          'python'
        )
      ).toBe('a = []\n');
      expect(
        translator.translate(
          'const a=[...Array(4).keys()].map(x=>x+1);',
          language,
          'python'
        )
      ).toBe('a = [x + 1 for x in [0, 1, 2, 3]]\n');
    }
  });

  it('rejects uncertain constructors, lengths and iterator methods', () => {
    for (const source of [
      'const Array = custom; const a=[...Array(4).keys()];',
      'const a=[...Array(-1).keys()];',
      'const a=[...Array(1.5).keys()];',
      'const a=[...Array(1025).keys()];',
      'const a=[...Array(600).keys()]; const b=[...Array(600).keys()];',
      'const a=[...Array(read()).keys()];',
      'const a=[...Array(3).values()];',
      'const a=[...Array(3,4).keys()];',
    ]) {
      expect(() => translator.toMeta(source, 'javascript')).toThrow();
    }
  });
});

describe('Rust expression closures', () => {
  it('distinguishes empty parameters, typed blocks and logical or', () => {
    const source =
      'fn main(){let answer=|| 42; let add=|x: i64, y: i64| -> i64 { x+y }; let outside=|x| x == 0 || x > 10; println!("{}", outside(add(answer(), 1)));}';
    expect(translator.translate(source, 'rust', 'python')).toBe(
      'answer = lambda: 42\nadd = lambda x, y: x + y\noutside = lambda x: x == 0 or x > 10\nprint(outside(add(answer(), 1)))\n'
    );
  });

  it('keeps iterator methods as calls and respects a block semicolon', () => {
    const source =
      'fn main(){let it=items.map(|x| { x*2 }); let discard=|x| { x*2; };}';
    const [it, discard] = translator.toMeta(source, 'rust').main.statements;
    expect(it.value.kind).toBe('Call');
    expect(it.value.arguments[0].kind).toBe('Lambda');
    expect(discard.value.kind).toBe('BlockLambda');
    expect(discard.value.body.statements[0].kind).toBe('Evaluate');
  });

  it('rejects malformed, mutable and unsupported closure bindings', () => {
    for (const expression of [
      '|x,x| x',
      '|x_1,x1| x1',
      '|x x| x',
      '|x|',
      '|_| 1',
      '|mut x| x',
      '|&x| x',
      '|x: Custom| x',
      '|x| -> i64 x',
      '|x| { x = 2; x }',
      '|x| { total += x; }',
    ]) {
      expect(() =>
        translator.toMeta(`fn main(){let f = ${expression};}`, 'rust')
      ).toThrow();
    }
  });
});

describe('Go if initializers', () => {
  it('evaluates once, with the nested initializer restricted to the else branch', () => {
    const source =
      'package main\nfunc main(){if x := f(); x<1 {fmt.Println(x)} else if y := next(); y>0 {fmt.Println(y)} else {fmt.Println(x)}}';
    expect(translator.translate(source, 'go', 'python')).toBe(
      'x = f()\nif x < 1:\n    print(x)\nelse:\n    y = next()\n    if y > 0:\n        print(y)\n    else:\n        print(x)\n'
    );
  });

  it('rejects invalid initializers and escaping or shadowed bindings', () => {
    for (const body of [
      'if _ := 1; true {}',
      'if x := nil; x==nil {}',
      'if x := 1; true {fmt.Println(obj.x)}',
      'if x := x; x>0 {}',
      'if x := 1; x>0 {x:=3; fmt.Println(x)}',
      'x:=1; if x:=2; x>0 {}',
      'if x:=1; x>0 {}; fmt.Println(x)',
      'if x_1:=1; x_1>0 {}; x1:=3',
    ]) {
      expect(() =>
        translator.toMeta(`package main\nfunc main(){${body}}`, 'go')
      ).toThrow();
    }
  });
});

describe('Go zero values', () => {
  it('initializes each name independently with the declared scalar type', () => {
    const source =
      'package main\nfunc main(){var a, b int; var ok bool; var message string; var x,y float64; a+=1; fmt.Println(a);fmt.Println(b);fmt.Println(ok);fmt.Println(message);fmt.Println(x);fmt.Println(y)}';
    expect(translator.translate(source, 'go', 'python')).toBe(
      'a = 0\nb = 0\nok = False\nmessage = ""\nx = 0.0\ny = 0.0\na += 1\nprint(a)\nprint(b)\nprint(ok)\nprint(message)\nprint(x)\nprint(y)\n'
    );
  });

  it('keeps explicit initializers and rejects ambiguous or incomplete lists', () => {
    expect(
      translator.translate(
        'func main(){var x bool = true;fmt.Println(x)}',
        'go',
        'python'
      )
    ).toBe('x = True\nprint(x)\n');
    for (const body of [
      'var a, a int',
      'var x1, x_1 int',
      'var a, b int = 1',
      'var a, b',
    ]) {
      expect(() => translator.toMeta(`func main(){${body}}`, 'go')).toThrow();
    }
  });
});

describe('indexed increment statements', () => {
  it('updates the chosen slot for a nested date expression and a constant index', () => {
    for (const language of [
      'go',
      'javascript',
      'typescript',
      'c',
      'cpp',
      'java',
    ]) {
      const expected = translator.toMeta(
        'days[dates[i] % 100] += 1; days[0] -= 1;',
        language
      );
      const source = 'days[dates[i] % 100]++; days[0]--;';
      expect(translator.toMeta(source, language)).toEqual(expected);
    }
  });

  it('refuses updates that would repeat effects or have no postfix syntax', () => {
    for (const [language, source] of [
      ['go', 'days[next()]++;'],
      ['javascript', 'counts[ids[next()]]--;'],
      ['python', 'days[i]++'],
      ['rust', 'days[i]++;'],
    ]) {
      expect(() => translator.toMeta(source, language)).toThrow();
    }
  });
});

describe('Go fixed arrays', () => {
  it('keeps element types, inferred lengths and implicit trailing zero values', () => {
    const source =
      'package main\nvar labels=[...]string{"up", "down",}\nfunc main(){a:=[2]int{-1,2}; x:=[3]float64{1.5};fmt.Println(a[0]);fmt.Println(labels[1]);fmt.Println(x[2])}';
    expect(translator.translate(source, 'go', 'python')).toBe(
      'labels = ["up", "down"]\na = [-1, 2]\nx = [0.0] * 3\nx[0] = 1.5\nprint(a[0])\nprint(labels[1])\nprint(x[2])\n'
    );
  });

  it('keeps padding compact and permits range on an unchanged array', () => {
    const source =
      'func main(){a:=[1000000]int{1};fmt.Println(len(a));b:=[...]int{1,2};for _,v:=range b {fmt.Println(v)}}';
    expect(translator.translate(source, 'go', 'python')).toBe(
      'a = [0] * 1000000\na[0] = 1\nprint(len(a))\nb = [1, 2]\nfor v in b:\n    print(v)\n'
    );
  });

  it('rejects invalid bounds, mixed types, escaping copies and range mutations', () => {
    for (const body of [
      'a:=[1]int{1,2};fmt.Println(a[0])',
      'a:=[018]int{1};fmt.Println(a[0])',
      'a:=[1]int{1.5};fmt.Println(a[0])',
      'a:=[...]string{1};fmt.Println(a[0])',
      'a:=[...]int{1,2\n};fmt.Println(a[0])',
      'a:=[1]int{1};b:=a;b[0]=2;fmt.Println(a[0])',
      'a:=[1]int{1};consume(a)',
      'a:=[1]int{1};for _,v:=range a {a[0]=v}',
      'a:=[1]int{1};a=[1]int{2};fmt.Println(a[0])',
    ]) {
      expect(() => translator.toMeta(`func main(){${body}}`, 'go')).toThrow();
    }
  });
});

describe('Go tagged switches', () => {
  it('captures the tag once and tries cases in order before default', () => {
    const source =
      'func main(){switch f(){default:fmt.Println(0);case 1,second():fmt.Println(1);case 3:fmt.Println(2)}}';
    expect(translator.translate(source, 'go', 'python')).toBe(
      'ut_switch6 = f()\nif ut_switch6 == 1 or ut_switch6 == second():\n    print(1)\nelif ut_switch6 == 3:\n    print(2)\nelse:\n    print(0)\n'
    );
  });

  it('rejects unsupported switch initializers, breaks and fallthrough', () => {
    for (const body of [
      'switch x := f();x {case 1:fmt.Println(2)}',
      'switch x {case 1:break;}',
      'switch x {case 1:fallthrough;case 2:fmt.Println(2)}',
    ]) {
      expect(() => translator.toMeta(`func main(){${body}}`, 'go')).toThrow();
    }
  });
});

describe('Rust text literals', () => {
  it('distinguishes raw delimiters, newlines and escaped continuations', () => {
    for (const [literal, expected] of [
      ['r"\\n"', '\\n'],
      ['r##"t\\n"#\r\nabc"##', 't\\n"#\nabc'],
      ['"a\\\r\n \t\n b\\x21\\u{1_f980}"', 'ab!🦀'],
      ['"ab\\\\\n cd"', 'ab\\\n cd'],
    ]) {
      const source = `fn main(){println!("{}",${literal});}`;
      expect(translator.translate(source, 'rust', 'python')).toBe(
        `print(${JSON.stringify(expected)})\n`
      );
    }
  });

  it('rejects unmatched raw delimiters and invalid cooked text', () => {
    for (const literal of [
      'r##"abc"#',
      `r${'#'.repeat(256)}"x"${'#'.repeat(256)}`,
      '"a\rb"',
      '"\\x80"',
      '"\\u{d800}"',
      '"\\q"',
    ]) {
      expect(() =>
        translator.toMeta(`fn main(){let s = ${literal};}`, 'rust')
      ).toThrow();
    }
  });
});

describe('published decimal literals', () => {
  it('preserves fractional values and separators across decimal parts', () => {
    for (const [language, source] of [
      ['python', 'print(.5, 2., 1_000, 1_2.3_4e0_1)'],
      ['javascript', 'console.log(.5, 2., 1_000, 1_2.3_4e0_1);'],
      ['go', 'func main(){fmt.Println(.5, 2., 1_000, 1_2.3_4e0_1)}'],
      [
        'rust',
        'fn main(){println!("{} {} {} {}", 0.5, 2., 1_000, 1_2.3_4e0_1);}',
      ],
    ]) {
      expect(translator.translate(source, language, 'python')).toBe(
        'print(f"{0.5} {2.0} {1000} {123.4}")\n'
      );
    }
    const source = 'fn main(){for i in 1_0..1_2 {println!("{}",i);}}';
    expect(translator.translate(source, 'rust', 'python')).toBe(
      'for i in range(10, 12):\n    print(i)\n'
    );
  });

  it('rejects invalid fractions and separators, invalid octal and lossy integers', () => {
    for (const [language, source] of [
      ['python', 'x=1__2'],
      ['javascript', 'console.log(9_007_199_254_740_993);'],
      ['go', 'func main(){fmt.Println(0_8)}'],
      ['rust', 'fn main(){let x=.5;}'],
    ]) {
      expect(() => translator.toMeta(source, language)).toThrow();
    }
  });
});

describe('Python logical lines and text', () => {
  it('decodes each adjacent literal according to its own prefix', () => {
    for (const [literal, expected] of [
      ['r"\\n" "\\x21" u"\\u03c0\\U0001f980"', '\\n!π🦀'],
      ['R"""a\\t\r\nb"""', 'a\\t\nb'],
      ['r"a\\"b"', 'a\\"b'],
      ['("\\1"\n  "23" "\\041" "\\d")', '\x0123!\\d'],
      ['"a\\\r\nb" \\\n   r"c\\\nd"', 'abc\\\nd'],
      ['"\\a\\b\\f\\v\\t\\n\\r"', '\x07\b\f\v\t\n\r'],
    ]) {
      const program = translator.toMeta(`x = ${literal}`, 'python');
      expect(program.main.statements[0].value.value).toBe(expected);
    }
  });

  it('retains the first physical line indentation and the next suite boundary', () => {
    const source = 'if True:\n    x = 1 + \\\r\n 2\n    print(x)\nprint(0)\n';
    expect(translator.translate(source, 'python', 'python')).toBe(
      'if True:\n    x = 1 + 2\n    print(x)\nprint(0)\n'
    );
    const program = translator.toMeta('x = "a"\n"b"\n', 'python');
    expect(program.main.statements.length).toBe(2);
  });

  it('rejects broken continuations and unsupported text forms', () => {
    for (const source of [
      'x = 2 \\\n',
      'x = 1 + \\ \n2',
      'x = r"abc\\"',
      'x = "\\x1" "2"',
      'x = "\\uD800"',
      'x = "\\U00110000"',
      'x = "\\N{SPACE}"',
      'x = b"bytes"',
      'x = rf"{x}"',
    ]) {
      expect(() => translator.toMeta(source, 'python')).toThrow();
    }
  });
});

describe('JavaScript conditional values', () => {
  const source =
    'const answer = combine(first(), check() ? left() : other() ? third() : right(), last());';
  const explicit =
    'const answer = combine(first(), (() => {if(check()){return left();}else if(other()){return third();}else{return right();}})(), last());';

  it('evaluates a conditional argument between its neighbours, once and lazily', () => {
    for (const language of ['javascript', 'typescript']) {
      const translate = (input) =>
        translator.translate(input, language, language);
      expect(translate(source)).toBe(translate(explicit));
      const check = (translation) =>
        checkEquivalence(translator, {
          source,
          from: language,
          to: language,
          translation,
        });
      const report = check();
      expect(report.equivalent).toBe(true);
      const changed = report.translation.replace(
        'return third()',
        'return left()'
      );
      expect(check(changed).equivalent).toBe(false);
    }
  });

  it('keeps arithmetic outside both arms of a nested return operand', () => {
    const input = 'function pick(n){return 1 + (n > 0 ? 2 : 3);}';
    const output = translator.translate(input, 'javascript', 'javascript');
    expect(output).toContain('return 1 + (() => {');
    expect(output).toContain('return 3;');
  });

  it('rejects empty arms and operations sensitive to a new call frame', () => {
    for (const expression of [
      'x ? : 2',
      'x ? 1 :',
      'x ?? y',
      'x?.flag ? 1 : 0',
      'x ? return : 0',
      'x ? 1 : break',
      'this.x ? 1 : 2',
      'x ? eval("x") : y',
      'x ? 1 : arguments[0]',
    ]) {
      expect(() =>
        translator.toMeta(`const n = ${expression};`, 'javascript')
      ).toThrow();
    }
  });
});

describe('conditional values across languages', () => {
  const input =
    'function pick(n){return 1 + (n > 0 ? n < 3 ? 2 : 3 : n < -1 ? 4 : 5);} console.log(pick(7));';
  const languages = ['javascript', 'python', 'go', 'rust'];

  it('preserves both nested choices in every direction', () => {
    for (const from of languages) {
      const source =
        from === 'javascript'
          ? input
          : translator.translate(input, 'javascript', from);
      for (const to of languages) {
        const report = checkEquivalence(translator, { source, from, to });
        expect(report.equivalent).toBe(true);
        const translation = report.translation.replace('5', '6');
        expect(
          checkEquivalence(translator, { source, from, to, translation })
            .equivalent
        ).toBe(false);
      }
    }
  });

  it('writes lazy branches at the original call argument', () => {
    const source =
      'const x = combine(first(), check() ? left() : right(), last());';
    const write = (target) =>
      translator.translate(source, 'javascript', target);
    expect(write('python')).toContain(
      'combine(first(), (left() if check() else right()), last())'
    );
    expect(write('rust')).toContain(
      'combine(first(), (if check() { left() } else { right() }), last())'
    );
  });

  it('requires a common result type in Go and Rust', () => {
    const source = 'const x = true ? 1 : "no";';
    for (const to of ['go', 'rust']) {
      expect(() => translator.translate(source, 'javascript', to)).toThrow(
        /common result type/u
      );
    }
    expect(translator.translate(source, 'javascript', 'python')).toContain(
      '1 if True else "no"'
    );
  });

  it('keeps general statement closures unsupported in Python', () => {
    for (const expression of [
      '(() => {if (x) {return 1;}})()',
      '(() => {if (x) {log();return 1;} else {return 2;}})()',
      '((x) => {if (x) {return 1;} else {return 2;}})(true)',
      'consume(() => {if (x) {return 1;} else {return 2;}})',
    ]) {
      const source = `const a = x ? 1 : 2; const b = ${expression};`;
      expect(() =>
        translator.translate(source, 'javascript', 'python')
      ).toThrow(/statement-closure/u);
    }
  });

  it('rejects partial, malformed and scope-sensitive choices', () => {
    for (const [language, source] of [
      ['python', 'x = a if else b'],
      ['python', 'x = a if b if c else d else e'],
      ['python', 'x = locals() if a else b'],
      ['rust', 'fn main(){ let x = if true { 1 }; }'],
      ['rust', 'fn main(){ let x = if true { 1; } else { 2 }; }'],
      ['go', 'func main(){ x := (func() int { if true {return 1} })() }'],
      [
        'go',
        'func main(){ x := (func() int { if true {return 1} else {return 0} })(5) }',
      ],
    ]) {
      expect(() => translator.toMeta(source, language)).toThrow();
    }
  });
});

describe('Go grouped scalar constants', () => {
  it('repeats literals, counts declarations and resets iota at each group', () => {
    const source =
      'package main\nconst (base=8\none int=iota // index\ntwo\nleft=4; right)\nfunc main(){const (first=iota; second); fmt.Println(base,one,two,left,right,first,second)}';
    const explicit =
      'package main\nconst base=8\nconst one int=1 // index\nconst two int=2\nconst left=4\nconst right=4\nfunc main(){const first=0; const second=1; fmt.Println(base,one,two,left,right,first,second)}';
    for (const to of ['go', 'rust', 'python', 'javascript']) {
      const report = checkEquivalence(translator, { source, from: 'go', to });
      expect(report.equivalent).toBe(true);
      expect(report.translation).toBe(translator.translate(explicit, 'go', to));
      const translation = report.translation.replace('8', '9');
      expect(
        checkEquivalence(translator, { source, from: 'go', to, translation })
          .equivalent
      ).toBe(false);
    }
  });

  it('rejects missing separators, unsafe bindings and nonliteral specifications', () => {
    for (const source of [
      'const (x; y = 2)',
      'const (x=1 y=2)',
      'const (x int\n= 2)',
      'const (x=`a\nb` y=2)',
      'const (x=1; x=2)',
      'const (x=1; y int)',
      'const (x=read())',
      'const (x=iota+1)',
      'const (x bool=iota)',
      'const iota=9\nconst (x=iota)',
      'func main(){const (x=1; y); y++}',
      'const (x=1; y)\nfunc read() int {return y}',
    ]) {
      expect(() => translator.toMeta(source, 'go')).toThrow();
    }
  });
});

describe('Python scalar defaults in closed programs', () => {
  it('fills only omitted arguments and recognizes changed defaults', () => {
    const source =
      'def scale(n, factor=2, offset=1):\n    return n * factor + offset\n\nprint(scale(3))\nprint(scale(4, 3))\nprint(scale(6, offset=4))';
    const explicit =
      'def scale(n, factor, offset):\n    return n * factor + offset\n\nprint(scale(3, 2, 1))\nprint(scale(4, 3, 1))\nprint(scale(6, 2, 4))';
    for (const to of ['python', 'javascript', 'go', 'rust']) {
      const report = checkEquivalence(translator, {
        source,
        from: 'python',
        to,
      });
      expect(report.equivalent).toBe(true);
      expect(report.translation).toBe(
        translator.translate(explicit, 'python', to)
      );
      const translation = report.translation.replace('6, 2, 4', '6, 3, 4');
      expect(
        checkEquivalence(translator, {
          source,
          from: 'python',
          to,
          translation,
        }).equivalent
      ).toBe(false);
    }
  });

  it('preserves explicit call order and recursive overrides', () => {
    const source =
      'def step(n: int, count: int=0):\n    if n < 1: return count\n    return step(n-1,count+1)\n\nprint(step(4))';
    const result = translator.translate(source, 'python', 'javascript');
    expect(result).toContain('return step(n - 1, count + 1);');
    expect(result).toContain('console.log(step(4, 0));');
    const call =
      'def choose(x, label="ok", flag=True):return x\nprint(choose(first(), flag=second()))';
    expect(translator.translate(call, 'python', 'python')).toContain(
      'choose(first(), "ok", second())'
    );
  });

  it('rejects mutable defaults, indirect uses, reordered arguments and unsafe scopes', () => {
    for (const source of [
      'def f(x: str=1):return x\nprint(f())',
      'def f(x=1):return x\nprint(f("s"))\nprint(f())',
      'def f(x=1):return x\nprint(f(x=True))\nprint(f())',
      'def f(x=1):return x\nprint(f())\nprint(f"{f.__defaults__}")',
      'def f(x=[]):return x\nprint(f())',
      'def f(x=factory()):return x\nprint(f())',
      'def f(x=None):return x\nprint(f())',
      'def f(x=1, y):return y\nprint(f(2,3))',
      'def f(x, x=1):return x\nprint(f(2))',
      'def f(x=1):return x',
      'def f(x=1):return f(x)',
      'def f(x=1):return x\ng=f\nprint(f())',
      'def f(x=1):return x\nf=other\nprint(f())',
      'def outer():\n    def f(x=1):return x\n    return f()\nprint(outer())',
      'def f(x,y=1):return x\nprint(f())',
      'def f(x=1):return x\nprint(f(2,x=3))',
      'def f(x=1):return x\nprint(f(z=2))',
      'def f(x=1,y=2):return x\nprint(f(y=first(),x=last()))',
      'print(f())\ndef f(x=1):return x',
      '@wrap\ndef f(x=1):return x\nprint(f())',
    ]) {
      expect(() => translator.toMeta(source, 'python')).toThrow();
    }
  });
});

describe('explicit parallel bindings', () => {
  it('preserves independent writes and rejects a changed captured value', () => {
    for (const [from, source] of [
      ['javascript', 'let [a,b]=[41,1]; a+=b; console.log(a);'],
      ['typescript', 'const [a,b,]=[41,1,];console.log(a+b);'],
      ['rust', 'fn main(){let (mut a,b,)=(41,1,);a+=b;println!("{}",a);}'],
      ['python', 'a,b=(41),1\n(a,b)=(b,a+b)\nprint(b)'],
    ]) {
      for (const to of ['python', 'javascript', 'go', 'rust']) {
        const check = (translation) =>
          checkEquivalence(translator, { from, source, to, translation });
        const report = check();
        expect(report.equivalent).toBe(true);
        expect(check(report.translation.replace('41', '42')).equivalent).toBe(
          false
        );
      }
    }
  });

  it('evaluates every initializer once before exposing either target', () => {
    expect(
      translator.translate(
        'let [a,b]=[first(),second()];',
        'javascript',
        'python'
      )
    ).toBe(
      'ut_assignment2 = first()\nut_assignment4 = second()\na = ut_assignment2\nb = ut_assignment4\n'
    );
  });

  it('rejects unknown shapes, holes, shadowing and writes to immutable names', () => {
    for (const [language, source] of [
      ['javascript', 'let [x,y]=pair;'],
      ['javascript', 'let [x,,y]=[1,2,3];'],
      ['javascript', 'let [x,...y]=[1,2];'],
      ['javascript', 'const [x,x]=[1,2];'],
      ['javascript', 'const [x,y]=[1,2];y++;'],
      ['javascript', 'let [x,y]=[1,y];'],
      ['javascript', 'let [x,y]=[1,`${x}`];'],
      ['typescript', 'let [x,y]=[1];'],
      ['rust', 'let (x,y)=pair();'],
      ['rust', 'let (x,y)=(1,2); x=3;'],
      ['rust', 'let x=2;let (x,y)=(3,4);'],
      ['rust', 'let (x,y)=(1,2)'],
      ['python', '(x,y)=(1,2,3)'],
      ['python', '(x,x)=(1,2)'],
    ]) {
      expect(() => translator.toMeta(source, language)).toThrow();
    }
  });
});

describe('typed Java array expressions', () => {
  it('passes explicit array constructors and fully initializes text slots', () => {
    for (const [source, expected] of [
      [
        'function label(words,numbers) { const result = new Array(2).fill(""); result[0] = words[0]; return result[0] + numbers[0]; }\nconsole.log(label(["k"],[7]));',
        'label(new String[]{"k"}, new int[]{7})',
      ],
      [
        'function count(words){return words.length;} console.log(count(["yes"])); console.log(count([]));',
        'count(new String[]{})',
      ],
      [
        'function first(v){return v[0];} console.log(first([2.5, 3.5]));',
        'first(new double[]{2.5, 3.5})',
      ],
    ]) {
      const report = checkEquivalence(translator, {
        source,
        from: 'javascript',
        to: 'java',
      });
      expect(report.equivalent).toBe(true);
      expect(report.translation).toContain(expected);
      if (source.includes('label')) {
        expect(report.translation).toContain(
          'String[] result = new String[2];'
        );
        expect(report.translation).toContain('result[index] = "";');
      }
    }
  });

  it('distinguishes null slots, incomplete loops and empty strings', () => {
    const allocation = 'String[] words = new String[2];';
    const fill = (end) => `for(int i=0;i<${end};i++){words[i]="";}`;
    const initial = (source) =>
      translator.toMeta(allocation + source, 'java').main.statements[0].value
        .fill;
    expect(initial('').kind).toBe('Null');
    expect(initial(fill(1)).kind).toBe('Null');
    expect(initial(fill(2)).kind).toBe('Text');
    expect(() => translator.toMeta('show(new int[]{"x"});', 'java')).toThrow();
    expect(() =>
      translator.toMeta('show(new boolean[]{true});', 'java')
    ).toThrow();
  });
});

describe('wide intermediate integer products', () => {
  it('widens before comparison and remainder without changing return types', () => {
    const source =
      'function step(a,b){if(a*10 < b*2147483647){return a*48271%2147483647;}return 0;}console.log(step(100000,2));';
    for (const to of ['java', 'cpp']) {
      const report = checkEquivalence(translator, {
        source,
        from: 'javascript',
        to,
      });
      expect(report.equivalent).toBe(true);
      const suffix = to === 'java' ? 'L' : 'LL';
      expect(report.translation).toContain(
        `a * 10${suffix} < b * 2147483647${suffix}`
      );
      expect(report.translation).toContain(
        to === 'java'
          ? 'return (int) (a * 48271L % 2147483647);'
          : 'return a * 48271LL % 2147483647;'
      );
    }
  });

  it('preserves Java casts that truncate or narrow', () => {
    for (const source of [
      'double d=2.25; int a=(int)(d*3L%3);',
      'int d=2; int a=(int)(d*4L%3000000000L);',
    ]) {
      const value = translator.toMeta(source, 'java').main.statements[1].value;
      expect(value.callee).toBe('int');
    }
  });
});

describe('wide arithmetic across function and array boundaries', () => {
  it('keeps array arguments, storage, and floor division at the same width', () => {
    const source =
      'function scale(items,n){const slots=new Array(n).fill(0);slots[n-1]=Math.floor(items[0] * n / 3);return slots[n-1];}console.log(scale([6000000000],3));';
    for (const [to, expected] of [
      [
        'cpp',
        [
          '#include <cstdint>',
          'std::int64_t ut_integer_floor_divide',
          'std::vector<std::int64_t> slots',
          '6000000000LL',
        ],
      ],
      [
        'java',
        [
          'long utIntegerFloorDivide',
          'new long[]{6000000000L}',
          'new long[Math.toIntExact(n)]',
          'slots[Math.toIntExact(n - 1L)]',
        ],
      ],
    ]) {
      const report = checkEquivalence(translator, {
        source,
        from: 'javascript',
        to,
      });
      expect(report.equivalent).toBe(true);
      for (const written of expected) {
        expect(report.translation).toContain(written);
      }
    }
  });

  it('widens constant products before evaluation but keeps small integers narrow', () => {
    for (const to of ['cpp', 'java']) {
      const suffix = to === 'cpp' ? 'LL' : 'L';
      const source =
        'function area(){return 50000 * 50000;}console.log(area());';
      expect(translator.translate(source, 'javascript', to)).toContain(
        `50000${suffix} * 50000${suffix}`
      );
      expect(
        translator.translate(source.replaceAll('50000', '50'), 'javascript', to)
      ).toContain('int area(');
    }
  });

  it('retains explicit Java narrowing outside index positions and rejects real long elements', () => {
    const source = 'long x=4000000000L; int k=Math.toIntExact(x);';
    expect(
      translator.toMeta(source, 'java').main.statements[1].value.callee
    ).toBe('Math.toIntExact');
    expect(() => translator.toMeta('show(new long[]{1.5});', 'java')).toThrow();
  });
});

it('passes both wide slice positions through the checked Java conversion', () => {
  const source = `${readFileSync(
    'examples/programs/substring.js',
    'utf8'
  )}\nconsole.log(6000000000);`;
  const report = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'java',
  });
  expect(report.equivalent).toBe(true);
  expect(report.translation).toContain(
    'Math.toIntExact(1L), Math.toIntExact(4L)'
  );
});

describe('Go variable specifications', () => {
  it('reads simultaneous literal initializers outside a group', () => {
    expect(
      translator.translate(
        'func main(){var x,y int = 2,4;fmt.Println(x+y)}',
        'go',
        'python'
      )
    ).toBe('x = 2\ny = 4\nprint(x + y)\n');
  });

  it('creates independent zero-filled fixed arrays for each name', () => {
    const source =
      'func main(){var a,b [3]int;var words [2]string; a[1]=7; fmt.Println(b[1]); fmt.Println(len(words)); fmt.Println(a[1])}';
    expect(translator.translate(source, 'go', 'python')).toBe(
      'a = [0] * 3\nb = [0] * 3\nwords = [""] * 2\na[1] = 7\nprint(b[1])\nprint(len(words))\nprint(a[1])\n'
    );
  });

  it('keeps zeroes, literal lists and semicolons in grouped declarations', () => {
    const source = `package main
import "fmt"
func main() {
    var (
        count int
        title, other = "ok", "two"
        x, y int = 2, 4; done bool
        weights [3]float64
    )
    count = x + y
    fmt.Println(count)
    fmt.Println(title)
    fmt.Println(other)
    fmt.Println(done)
    fmt.Println(weights[0])
}`;
    expect(translator.translate(source, 'go', 'python')).toBe(
      'count = 0\ntitle = "ok"\nother = "two"\nx = 2\ny = 4\ndone = False\nweights = [0.0] * 3\ncount = x + y\nprint(count)\nprint(title)\nprint(other)\nprint(done)\nprint(weights[0])\n'
    );
  });

  it('rejects malformed, aliased or order-sensitive variable lists', () => {
    for (const body of [
      'var a [3]int;b:=a;fmt.Println(b[0])',
      'var a [...]int;fmt.Println(a[0])',
      'var a [-1]int;fmt.Println(a[0])',
      'var (n int n string)',
      'var (n int;n bool)',
      'var (x,y int = 1)',
      'var x,y = 1,2,3',
      'var (a bool = 1)',
      'var (n = f();m = n)',
      'var (n\nint)',
      'var (k = 1\n,n = 2)',
      'var (k int\n= 2)',
    ]) {
      expect(() => translator.toMeta(`func main(){${body}}`, 'go')).toThrow();
    }
  });
});

describe('raw ECMAScript templates', () => {
  for (const language of ['javascript', 'typescript']) {
    it(`preserves the literal parts and reads substitutions in ${language}`, () => {
      const source =
        'const count = 2; console.log(String.raw`a\\n${count}\\x42`);';
      const plain = 'const count = 2; console.log(`a\\\\n${count}\\\\x42`);';
      const { equivalent } = checkEquivalence(translator, {
        source,
        from: language,
        to: 'javascript',
        translation: plain,
      });
      expect(equivalent).toBe(true);
      for (const [body, expected] of [
        ['a\\nb', 'a\\nb'],
        ['a\r\nb\rc', 'a\nb\nc'],
        ['\\${x}\\`', '\\${x}\\`'],
        ['\\u{bad', '\\u{bad'],
      ]) {
        const input = `console.log(String.raw\`${body}\`);`;
        expect(translator.translate(input, language, 'python')).toBe(
          `print(${JSON.stringify(expected)})\n`
        );
      }
    });
    it(`rejects a shadowed template tag in ${language}`, () => {
      expect(() =>
        translator.toMeta(
          'const String = other; console.log(String.raw`x`);',
          language
        )
      ).toThrow();
    });
  }
});

it('distinguishes physical line breaks and escaped CR in ECMAScript templates', () => {
  for (const language of ['javascript', 'typescript']) {
    const source = 'const n = 2; console.log(`a\r\nb\rc\\\r\nd${n}\\r`);';
    const target = translator.translate(source, language, 'python');
    expect(target).toContain('a\\nb\\ncd{n}\\r');
    const back = translator.translate(target, 'python', language);
    expect(back).toContain('${n}\\r');
    expect(back).not.toContain('\r');
  }
});
