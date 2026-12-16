// Independent first differences. Toggle the increment every other step
// so Q(i) - Q(i-1) = floor(i/2). No multiplication builds the table.
// Reuse only the random provider and wrappers from Loops/Break.
import draws from '../../examples/rosetta/2206.json' with { type: 'json' };
import { aliases, languages } from './integer-fixtures.mjs';

const cArray = 'int squares[511];\nsquares[0] = 0;';
const cLine = 'printf("%d %d %d %d\\n", x, y, answer, direct);';
const array = {
  c: cArray,
  objc: cArray,
  cpp: 'std::vector<int> squares(511, 0);',
  d: 'long[] squares = new long[511];',
  dart: 'final squares = List.filled(511, 0);',
  java: 'int[] squares = new int[511];',
  csharp: 'int[] squares = new int[511];',
  kotlin: 'val squares = IntArray(511) { 0 }',
  scala: 'val squares: Array[Long] = Array.fill(511.toInt)(0)',
  groovy: 'List<Long> squares = [0] * 511',
  typescript: 'const squares = new Array(511).fill(0);',
  'javascript@es5': 'var squares = new Array(511);\nsquares[0] = 0;',
  go: 'squares := make([]int, 511)',
  swift: 'var squares = [Int](repeating: 0, count: 511)',
  rust: 'let mut squares: Vec<i64> = vec![0; 511 as usize];',
  php: '$squares = array_fill(0, 511, 0);',
  perl: 'my $squares = [(0) x 511];',
  r: 'squares <- rep(0L, 511L)',
  lua: 'local squares = {}\nsquares[1] = 0',
  julia: 'squares = fill(0, 511)',
  nim: 'var squares = newSeqWith(511, 0)',
  lean: 'let mut squares : Array Int := Array.replicate 511 0',
  gml: 'var squares = array_create(511, 0);',
  vb: 'Dim squares(510) As Long',
  ada: '',
  pascal: 'SetLength(squares, 511);',
  fortran: 'squares = spread(0, 1, 511)',
  bash: 'squares=()\nsquares[0]=0',
  matlab: 'squares = repmat(0, 1, 511);',
  zig: 'const squares = std.heap.page_allocator.alloc(i64, @intCast(511)) catch unreachable;\ndefer std.heap.page_allocator.free(squares);\n@memset(squares, 0);',
};
const line = {
  c: cLine,
  objc: cLine,
  cpp: 'std::cout << x << " " << y << " " << answer << " " << direct << std::endl;',
  csharp: 'System.Console.WriteLine($"{x} {y} {answer} {direct}");',
  'csharp@5':
    'System.Console.WriteLine("" + x + " " + y + " " + answer + " " + direct);',
  java: 'System.out.println("" + x + " " + y + " " + answer + " " + direct);',
  scala: 'println(s"${x} ${y} ${answer} ${direct}")',
  'scala@2.9': 'println("" + x + " " + y + " " + answer + " " + direct)',
  kotlin: 'println("${x} ${y} ${answer} ${direct}")',
  groovy: 'println("${x} ${y} ${answer} ${direct}")',
  dart: 'print("${x} ${y} ${answer} ${direct}");',
  d: 'writeln(x, " ", y, " ", answer, " ", direct);',
  typescript: 'console.log(`${x} ${y} ${answer} ${direct}`);',
  'javascript@es5':
    'console.log(String(x) + " " + String(y) + " " + String(answer) + " " + String(direct));',
  go: 'fmt.Printf("%d %d %d %d\\n", x, y, answer, direct)',
  rust: 'println!("{} {} {} {}", x, y, answer, direct);',
  swift: 'print("\\(x) \\(y) \\(answer) \\(direct)")',
  php: 'echo $x . " " . $y . " " . $answer . " " . $direct . "\\n";',
  perl: 'print($x . " " . $y . " " . $answer . " " . $direct . "\\n");',
  r: 'cat(x, " ", y, " ", answer, " ", direct, "\\n", sep = "")',
  lua: 'print(x .. " " .. y .. " " .. answer .. " " .. direct)',
  julia: 'println("$(x) $(y) $(answer) $(direct)")',
  nim: 'echo x, " ", y, " ", answer, " ", direct',
  lean: 'IO.println s!"{x} {y} {answer} {direct}"',
  gml: 'show_debug_message(string(x) + " " + string(y) + " " + string(answer) + " " + string(direct));',
  vb: 'Console.WriteLine($"{x} {y} {answer} {direct}")',
  ada: 'Put (x, 0); Put (" "); Put (y, 0); Put (" "); Put (answer, 0); Put (" "); Put (direct, 0); New_Line;',
  pascal: "WriteLn(x, ' ', y, ' ', answer, ' ', direct);",
  fortran: "print '(*(g0))', x, ' ', y, ' ', answer, ' ', direct",
  bash: 'echo "$x $y $answer $direct"',
  matlab: "fprintf('%d %d %d %d\\n', x, y, answer, direct);",
  zig: 'out.print("{d} {d} {d} {d}\\n", .{ x, y, answer, direct }) catch {};',
};
const variables =
  'cursor toggle delta total counter x y gap spot answer direct'.split(' ');
const draw = {
  'javascript@es5': 'Math.floor(Math.random() * 256)',
  typescript: 'Math.floor(Math.random() * 256)',
  lua: 'math.random(0, 255)',
  lean: '(← ut_random_below2 256)',
  scala: 'ut_random_below2(256L)',
  r: 'ut_random_below2(256L)',
  bash: '$(ut_random_below2 256; echo $REPLY)',
  fortran: 'ut_random_below2(256_8)',
};
const access = {
  ada: 'squares (%s)',
  perl: '$squares->[%s]',
  php: '$squares[%s]',
  zig: 'squares[@intCast(%s)]',
  lean: 'squares[Int.toNat %s]!',
  scala: 'squares(%s.toInt)',
  rust: 'squares[%s as usize]',
  julia: 'squares[%s + 1]',
  lua: 'squares[%s + 1]',
  r: 'squares[%s + 1]',
  fortran: 'squares(%s + 1)',
  matlab: 'squares(%s + 1)',
  vb: 'squares(%s)',
};
const declaration = {
  d: 'long %s = 0;',
  scala: 'var %s: Long = 0',
  groovy: 'long %s = 0',
};

function wrappers(id, lang, syntax) {
  const text = draws.sources[id];
  const start = [
    ...text.matchAll(
      /^\s*(?:while |While |for true|_root_\.scala\.Predef\.locally)/gm
    ),
  ];
  let head = text
    .slice(0, (lang === 'scala' ? start[0] : start.at(-1)).index)
    .trimEnd();
  let tail = syntax.tail ?? '';
  if (lang === 'cpp') {
    head = `#include <vector>\n${head}`;
  }
  if (lang === 'nim') {
    head = `import std/sequtils\n\n${head}`;
  }
  if (lang === 'julia') {
    head += '\n\nfunction report()';
  }
  if (lang === 'matlab') {
    tail = '';
  }
  if (lang === 'ada') {
    const declarations = variables.map((v) => `    ${v} : Long_Long_Integer;`);
    head = head.replace(
      '    Chosen, Other : Long_Long_Integer;',
      [
        '    type Integer_Array is array (Long_Long_Integer range <>) of Long_Long_Integer;',
        '    squares : Integer_Array (0 .. 510) := [others => 0];',
        ...declarations,
      ].join('\n')
    );
  }
  if (lang === 'pascal') {
    head = head.replace(
      '    chosen, other: Int64;',
      [
        '    squares: array of Int64;',
        ...variables.map((v) => `    ${v}: Int64;`),
      ].join('\n')
    );
  }
  return { head, tail };
}

function enclosure(id, lang, syntax) {
  if (lang === 'fortran') {
    const text = draws.sources.fortran;
    return {
      head: [
        'program multiply',
        '    implicit none',
        '    integer(8), allocatable, dimension(:) :: squares',
        ...variables.map((v) => `    integer(8) :: ${v}`),
      ].join('\n'),
      tail: text
        .slice(text.indexOf('contains\n'))
        .trimEnd()
        .replace('end program draw_until_ten', 'end program multiply'),
    };
  }
  return wrappers(id, lang, syntax);
}

function localTemplate(lang, syntax, name) {
  let template = declaration[lang] ?? syntax.declare;
  if (['x', 'y', 'spot', 'answer', 'direct'].includes(name)) {
    if (lang === 'zig') {
      template = template.replace('var ', 'const ');
    }
    if (lang === 'rust' || lang === 'lean') {
      template = template.replace('let mut ', 'let ');
    }
    if (lang === 'swift' || lang === 'nim') {
      template = template.replace('var ', 'let ');
    }
  }
  return template;
}

function assignment(lang, syntax, name, value, initial) {
  if (lang === 'bash') {
    const word =
      value.startsWith('$(') || /^\d+$/u.test(value) ? value : `$((${value}))`;
    return `${name}=${word}`;
  }
  if (initial && syntax.declare && !syntax.begin && lang !== 'fortran') {
    const template = localTemplate(lang, syntax, name);
    return template.replace('%s', name).replace('= 0', `= ${value}`);
  }
  return `${name} ${syntax.assign ?? '='} ${value}${syntax.term ?? ';'}`;
}

function render(id, lang) {
  const syntax = languages[lang];
  const { head, tail } = enclosure(id, lang, syntax);
  const out = head ? [head] : [];
  let depth = syntax.level ?? (syntax.head ? 1 : 0);
  const emit = (value) => {
    if (value) {
      out.push('    '.repeat(depth) + value);
    }
  };
  const open = (kind, condition) => {
    emit((syntax[kind] ?? `${kind} (%s) {`).replace('%s', condition));
    depth++;
  };
  const close = (token) => {
    depth--;
    emit(token ?? syntax.close ?? '}');
  };
  const symbol = (name) => (syntax.prefix ?? '') + name;
  const item = (index) =>
    (access[lang] ?? 'squares[%s]').replace('%s', symbol(index));
  const expr = (s) => s.replace(/[a-z]+/gu, symbol);
  const set = (name, value, initial = false) =>
    emit(assignment(lang, syntax, symbol(name), value, initial));
  array[lang].split('\n').forEach(emit);
  set('cursor', '1', true);
  set('toggle', '1', true);
  set('delta', '0', true);
  set('total', '0', true);
  open('while', expr('cursor < 511'));
  set('toggle', expr('1 - toggle'));
  set('delta', expr('delta + toggle'));
  set('total', expr('total + delta'));
  if (lang === 'lean') {
    emit('squares := squares.set! (Int.toNat cursor) total');
  } else {
    emit(assignment(lang, syntax, item('cursor'), symbol('total'), false));
  }
  set('cursor', expr('cursor + 1'));
  close(syntax.endWhile);
  set('counter', '10', true);
  open('while', expr('counter > 0'));
  for (const name of ['x', 'y']) {
    set(name, draw[lang] ?? 'ut_random_below2(256)', true);
  }
  set('gap', expr('y - x'), true);
  open('if', expr('gap < 0'));
  set('gap', expr('x - y'));
  close(syntax.endIf);
  set('spot', expr('y + x'), true);
  set('answer', `${item('spot')} - ${item('gap')}`, true);
  set('direct', expr('x * y'), true);
  emit(line[id] ?? line[lang]);
  set('counter', expr('counter - 1'));
  close(syntax.endWhile);
  if (tail) {
    out.push(tail);
  }
  const source = [...out, ''].join('\n');
  // Delta is a reserved word in Ada.
  return lang === 'ada'
    ? source.replaceAll(/\bdelta\b/gu, 'increment')
    : source;
}

export function quarterPrograms(python) {
  const sources = {};
  for (const id of [...Object.keys(array), ...Object.keys(aliases)]) {
    const lang = aliases[id] ?? id;
    sources[id] =
      lang === 'python'
        ? python.replace(
            'f"{x} {y} {result} {expected}"',
            'str(x) + " " + str(y) + " " + str(result) + " " + str(expected)'
          )
        : render(id, lang);
  }
  return sources;
}
