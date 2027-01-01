// Test-only renderer for the small integer-search examples. The input is the
// independent, executable Python solution. Only simple integer expressions,
// assignments, pre-tested loops, one-sided branches and printing are allowed.
// No production translator or grammar is involved in these templates.
import { operation } from '../../examples/rosetta/priority/recipe-operations.mjs';
import controlledProfiles from '../../examples/rosetta/priority/controlled-profiles.mjs';
import { naturalLanguage } from '../../js/src/natural/catalog.js';
import { fixtureLocals } from './integer-locals.mjs';
import { machineSources } from './integer-machines.mjs';
import { render } from './controlled-phrases.mjs';

const operators = {
  '+': ['add', 'add'],
  '-': ['subtract', 'sub'],
  '*': ['multiply', 'mul'],
  '%': ['remainder', 'rem_s'],
  '//': ['divide', 'div_s'],
  '==': ['equal', 'eq', 'ne'],
  '!=': ['not-equal', 'ne', 'eq'],
  '<': ['less', 'lt_s', 'ge_s'],
  '<=': ['less-or-equal', 'le_s', 'gt_s'],
  '>': ['greater', 'gt_s', 'le_s'],
};

const number = (value) => /^\d+$/u.test(value);

function statement(line, names, index, depth, spellings) {
  const match =
    /^(?:(while|if) (.+):|print\(([a-z]+)\)|([a-z]+) = (.+))$/u.exec(
      line.trim()
    );
  if (!match) {
    throw new Error(line);
  }
  const [, control, condition, output, name, rhs] = match;
  const parts = (condition ?? output ?? rhs).split(' ').map((word) => {
    if (!/^\d+(?:_\d+)+$/u.test(word)) {
      return word;
    }
    const digits = word.replaceAll('_', '');
    spellings.set(digits, word);
    return digits;
  });
  const [left, op, right] = parts;
  if (
    !(
      parts.length === 1 ||
      (parts.length === 3 && Object.hasOwn(operators, op))
    ) ||
    Boolean(control) !== Boolean(operators[op]?.[2])
  ) {
    throw new Error(line);
  }
  for (const input of [left, right]) {
    if (input && !number(input) && !names.has(input)) {
      throw new Error(line);
    }
  }
  if (name) {
    names.add(name);
  }
  return { control, output, name, left, op, right, index, depth };
}

export function instructions(python, readExtra) {
  const spellings = new Map();
  const names = new Set();
  const statements = [];
  const stack = [];
  for (const [index, line] of [...python.split('\n'), ''].entries()) {
    const depth = (line.length - line.trimStart().length) / 4;
    if (!Number.isInteger(depth) || depth > stack.length) {
      throw new Error(line);
    }
    while (stack.length > depth) {
      statements.push({ ...stack.pop(), end: true });
    }
    if (!line) {
      continue;
    }
    const stmt =
      readExtra?.(line, index, depth, names) ??
      statement(line, names, index, depth, spellings);
    statements.push(stmt);
    if (stmt.control) {
      stack.push(stmt);
    }
  }
  const program = { statements, names: [...names] };
  if (spellings.size) {
    program.spellings = spellings;
  }
  return program;
}

export function sentences({ statements, names }, profile) {
  const { name, phrase, block, line, text } = render(profile);
  const atom = (v) => (number(v) ? v : name(v));
  const rows = names.map((key) =>
    line(0, 'declare', { name: name(key), value: 0 })
  );
  for (const {
    end,
    depth,
    literal,
    expression,
    newline,
    control,
    output,
    name: key,
    left,
    op,
    right,
  } of statements) {
    if (end) {
      continue;
    }
    if (literal !== undefined) {
      rows.push(
        line(depth, newline ? 'print-line' : 'print', { value: text(literal) })
      );
      continue;
    }
    const value =
      expression ??
      (op
        ? phrase(operators[op][0], { left: atom(left), right: atom(right) })
        : atom(left));
    if (control) {
      rows.push(block(depth, control, { condition: value }));
    } else if (output) {
      rows.push(
        line(depth, newline === false ? 'print' : 'print-line', { value })
      );
    } else {
      rows.push(line(depth, 'assign', { name: name(key), value }));
    }
  }
  return [...rows, ''].join('\n');
}

function wat({ statements, names }) {
  const rows = [
    '(module',
    '  (import "env" "print_integer" (func $number (param i64)))',
    '  (import "env" "print_newline" (func $newline))',
    '  (func (export "main")',
    ...names.map((n) => `    (local $${n} i64)`),
  ];
  const atom = (v) => (number(v) ? `i64.const ${v}` : `local.get $${v}`);
  let indent = 2;
  for (const {
    control,
    output,
    name,
    left,
    op,
    right,
    index,
    end,
  } of statements) {
    const add = (...lines) =>
      rows.push(...lines.map((s) => '  '.repeat(indent) + s));
    const loop = control === 'while';
    if (end) {
      if (loop) {
        add(`br $next${index}`);
        indent--;
        add('end');
      }
      indent--;
      add('end');
      continue;
    }
    if (loop) {
      add(`block $stop${index}`);
      indent++;
      add(`loop $next${index}`);
      indent++;
    }
    add(atom(left));
    if (op) {
      add(atom(right), `i64.${operators[op][loop ? 2 : 1]}`);
    }
    if (loop) {
      add(`br_if $stop${index}`);
    } else if (control) {
      add('if');
      indent++;
    } else if (output) {
      add('call $number', 'call $newline');
    } else {
      add(`local.set $${name}`);
    }
  }
  return [...rows, '  )', ')', ''].join('\n');
}

// Each slot is a complete integer spelling or a block delimiter. %s is
// replaced with an identifier, condition or print operand.
const c = {
  head: '#include <stdio.h>\n\nint main(void) {',
  tail: '    return 0;\n}',
  declare: 'int %s = 0;',
  print: 'printf("%d\\n", %s);',
};
export const languages = {
  c,
  objc: c,
  cpp: {
    ...c,
    head: '#include <iostream>\n\nint main() {',
    print: 'std::cout << %s << std::endl;',
  },
  d: {
    ...c,
    head: 'import std.stdio;\n\nvoid main() {',
    tail: '}',
    print: 'writeln(%s);',
  },
  dart: { ...c, head: 'void main() {', tail: '}', print: 'print(%s);' },
  csharp: {
    head: 'using System;\n\npublic static class Program {\n    public static void Main() {',
    tail: '    }\n}',
    level: 2,
    declare: 'int %s = 0;',
    print: 'Console.WriteLine(%s);',
  },
  java: {
    head: 'public final class Main {\n    public static void main(String[] args) {',
    tail: '    }\n}',
    level: 2,
    declare: 'int %s = 0;',
    print: 'System.out.println(%s);',
  },
  scala: {
    head: 'object Main {\n  def main(args: Array[String]): Unit = {',
    tail: '  }\n}',
    level: 2,
    declare: 'var %s: Int = 0',
    print: 'println(%s)',
    term: '',
  },
  kotlin: {
    head: 'fun main() {',
    tail: '}',
    declare: 'var %s: Int = 0',
    print: 'println(%s)',
    term: '',
  },
  groovy: { declare: 'int %s = 0', print: 'println(%s)', term: '' },
  'javascript@es5': { declare: 'var %s = 0;', print: 'console.log(%s);' },
  typescript: { declare: 'let %s: number = 0;', print: 'console.log(%s);' },
  gml: { declare: 'var %s = 0;', print: 'show_debug_message(%s);' },
  rust: {
    head: 'fn main() {',
    tail: '}',
    declare: 'let mut %s: i64 = 0;',
    print: 'println!("{}", %s);',
    while: 'while %s {',
    if: 'if %s {',
  },
  go: {
    head: 'package main\n\nimport "fmt"\n\nfunc main() {',
    tail: '}',
    declare: 'var %s int = 0',
    print: 'fmt.Println(%s)',
    while: 'for %s {',
    if: 'if %s {',
    term: '',
  },
  swift: {
    declare: 'var %s: Int = 0',
    print: 'print(%s)',
    while: 'while %s {',
    if: 'if %s {',
    term: '',
  },
  php: { head: '<?php', level: 0, prefix: '$', print: 'echo %s, "\\n";' },
  perl: {
    head: 'use strict;\nuse warnings;',
    level: 0,
    prefix: '$',
    declare: 'my %s = 0;',
    print: 'print "%s\\n";',
  },
  r: {
    assign: '<-',
    remainder: '%%',
    term: '',
    print: 'cat(%s, "\\n", sep = "")',
  },
  julia: {
    head: 'function report()',
    tail: 'end\n\nreport()',
    while: 'while %s',
    if: 'if %s',
    close: 'end',
    term: '',
    print: 'println(%s)',
  },
  ruby: {
    while: 'while %s',
    if: 'if %s',
    close: 'end',
    term: '',
    print: 'puts %s',
  },
  lua: {
    while: 'while %s do',
    if: 'if %s then',
    close: 'end',
    declare: 'local %s = 0',
    different: '~=',
    term: '',
    print: 'print(%s)',
  },
  nim: {
    declare: 'var %s: int = 0',
    print: 'echo %s',
    while: 'while %s:',
    if: 'if %s:',
    close: '',
    term: '',
    remainder: 'mod',
  },
  lean: {
    head: 'def main : IO Unit := do',
    declare: 'let mut %s : Int := 0',
    print: 'IO.println %s',
    assign: ':=',
    while: 'while %s do',
    if: 'if %s then',
    close: '',
    term: '',
  },
  vb: {
    head: 'Module Program\n    Sub Main()',
    tail: '    End Sub\nEnd Module',
    level: 2,
    declare: 'Dim %s As Long = 0',
    while: 'While %s',
    if: 'If %s Then',
    endWhile: 'End While',
    endIf: 'End If',
    print: 'Console.WriteLine(%s)',
    term: '',
    equal: '=',
    different: '<>',
    remainder: 'Mod',
  },
  ada: {
    head: 'with Ada.Text_IO; use Ada.Text_IO;\n\nprocedure Main is\n    package Decimal_IO is new Integer_IO (Long_Long_Integer);\n    use Decimal_IO;',
    declare: '%s : Long_Long_Integer := 0;',
    begin: 'begin',
    tail: 'end Main;',
    while: 'while %s loop',
    if: 'if %s then',
    endWhile: 'end loop;',
    endIf: 'end if;',
    print: 'Put (%s, 0); New_Line;',
    assign: ':=',
    equal: '=',
    different: '/=',
    remainder: 'rem',
  },
  pascal: {
    head: 'program Search;\nvar',
    declare: '%s: Int64;',
    begin: 'begin',
    tail: 'end.',
    while: 'while %s do begin',
    if: 'if %s then begin',
    close: 'end;',
    print: 'WriteLn(%s);',
    assign: ':=',
    equal: '=',
    different: '<>',
    remainder: 'mod',
  },
  zig: {
    head: 'const std = @import("std");\n\npub fn main(init: std.process.Init) void {\n    var buffer: [4096]u8 = undefined;\n    var writer = std.Io.File.stdout().writer(init.io, &buffer);\n    const out = &writer.interface;\n    defer out.flush() catch {};',
    declare: 'var %s: i64 = 0;',
    tail: '}',
    print: 'out.print("{d}\\n", .{%s}) catch {};',
    mod: '@rem',
  },
  fortran: {
    head: 'program search\n    implicit none',
    tail: 'end program search',
    declare: 'integer :: %s',
    while: 'do while (%s)',
    if: 'if (%s) then',
    endWhile: 'end do',
    endIf: 'end if',
    term: '',
    different: '/=',
    print: "write (*, '(I0)') %s",
    mod: 'mod',
  },
  matlab: {
    head: '1;\n\nfunction report()',
    tail: 'end\n\nreport();',
    while: 'while %s',
    if: 'if %s',
    close: 'end',
    different: '~=',
    print: "fprintf('%d\\n', %s);",
    mod: 'rem',
  },
  bash: {
    head: '#!/usr/bin/env bash',
    level: 0,
    while: 'while (( %s )); do',
    if: 'if (( %s )); then',
    endWhile: 'done',
    endIf: 'fi',
    print: 'printf \'%s\\n\' "$((@))"',
    term: '',
  },
};
export const aliases = {
  'php@5': 'php',
  'csharp@5': 'csharp',
  'lua@5.1': 'lua',
  'scala@2.9': 'scala',
  'java@1.4': 'java',
  'python@2': 'python',
  'python@3.5': 'python',
  'python@3.12': 'python',
  'python@3.13': 'python',
};

// The fixture domain is nonnegative, with a strictly positive divisor.
// This keeps floor and truncation identical in the older language editions.
const quotient = {
  crystal: 'A // B',
  dart: 'A ~/ B',
  gml: 'A div B',
  groovy: 'A.intdiv(B)',
  'javascript@es5': '~~(A / B)',
  julia: 'div(A, B)',
  lean: 'Int.tdiv A B',
  lua: 'A // B',
  'lua@5.1': 'math.floor(A / B)',
  matlab: 'fix(A / B)',
  nim: 'A div B',
  pascal: 'A div B',
  perl: 'int(A / B)',
  php: 'intdiv(A, B)',
  'php@5': '(int) (A / B)',
  r: 'A %/% B',
  typescript: 'Math.trunc(A / B)',
  vb: 'A \\ B',
  zig: '@divTrunc(A, B)',
};

function formalValue(left, op, right, syntax, atom, id) {
  if (op === '//') {
    // Make truncation explicit for constant Fortran integer division.
    if (
      id === 'fortran' &&
      number(left) &&
      number(right) &&
      BigInt(left) % BigInt(right) !== 0n
    ) {
      return `((${left} - mod(${left}, ${right})) / ${right})`;
    }
    return (quotient[id] ?? 'A / B')
      .replace('A', atom(left))
      .replace('B', atom(right));
  }
  const ops = {
    '%': syntax.remainder,
    '==': syntax.equal,
    '!=': syntax.different,
  };
  let value = atom(left);
  if (op) {
    value =
      op === '%' && syntax.mod
        ? `${syntax.mod}(${value}, ${atom(right)})`
        : `${value} ${ops[op] ?? op} ${atom(right)}`;
  }
  return value;
}

function formalStatement(
  { control, output, name, left, op, right, end },
  id,
  syntax,
  atom,
  dynamic
) {
  if (end) {
    const close = control === 'if' ? syntax.endIf : syntax.endWhile;
    return close ?? syntax.close ?? '}';
  }
  const value = formalValue(left, op, right, syntax, atom, id);
  if (control) {
    return (syntax[control] ?? `${control} (%s) {`).replace('%s', value);
  }
  if (output) {
    return syntax.print.replace(id === 'bash' ? '@' : '%s', value);
  }
  if (id === 'bash') {
    return `${name}=$((${value}))`;
  }
  const rhs =
    dynamic && name === dynamic ? `Ut_Input_integer (${value})` : value;
  return `${atom(name)} ${syntax.assign ?? '='} ${rhs}${syntax.term ?? ';'}`;
}

function initializeJuliaLocals(statements, add) {
  // Julia gives new loop locals a fresh binding on each iteration. An
  // update outside the branch that first supplies its value may need
  // the previous iteration's value when the branch is skipped.
  const depths = new Map();
  for (const { name, depth, left, right } of statements) {
    if (!name) {
      continue;
    }
    const previous = depths.get(name) ?? depth;
    if (depth < previous && (left === name || right === name)) {
      add(0, `${name} = 0`);
      depths.set(name, 0);
    } else {
      depths.set(name, Math.min(previous, depth));
    }
  }
}

function dynamicAdaOperand(statements, names) {
  // GNAT diagnoses a comparison of two statically initialized locals as
  // constant. Keep one operand dynamic without changing its integer value.
  const firstGuard = statements.find((row) => row.control);
  return firstGuard?.control === 'if' &&
    names.includes(firstGuard.right) &&
    names.includes(firstGuard.left)
    ? firstGuard.left
    : undefined;
}

// Keep grouping on decimal operands where the independent source supports
// it. Never rewrite digits in generated names, machine frames or strings.
const underscores = new Set([
  'ada',
  'crystal',
  'csharp',
  'd',
  'dart',
  'elixir',
  'go',
  'groovy',
  'java',
  'julia',
  'kotlin',
  'nim',
  'perl',
  'php',
  'ruby',
  'rust',
  'swift',
  'typescript',
  'zig',
]);

export function decimalOperand(program, id, digits) {
  const spelling = program.spellings?.get(digits);
  if (!spelling) {
    return digits;
  }
  if (id === 'cpp') {
    return spelling.replaceAll('_', "'");
  }
  return underscores.has(id) ? spelling : digits;
}

export function structured(program, id, syntax) {
  const { statements, names } = fixtureLocals(program, id);
  const rows = syntax.head ? [syntax.head] : [];
  const level = syntax.level ?? rows.length;
  const atom = (v) =>
    number(v)
      ? decimalOperand(program, id, v) + (syntax.integerSuffix ?? '')
      : (syntax.prefix ?? '') + v;
  function add(depth, value) {
    if (value) {
      rows.push('    '.repeat(level + depth) + value);
    }
  }
  if (id === 'julia') {
    initializeJuliaLocals(statements, add);
  }
  const dynamic =
    id === 'ada' ? dynamicAdaOperand(statements, names) : undefined;
  if (dynamic) {
    add(
      0,
      'function Ut_Input_integer (Item : Long_Long_Integer) return Long_Long_Integer is (Item);'
    );
  }
  if (syntax.declare) {
    for (const name of names) {
      add(0, syntax.declare.replace('%s', atom(name)));
    }
  }
  if (syntax.begin) {
    rows.push(syntax.begin);
  }
  for (const item of statements) {
    const value =
      item.literal === undefined
        ? formalStatement(
            item,
            id,
            item.newline === false
              ? { ...syntax, print: syntax.inline }
              : syntax,
            atom,
            dynamic
          )
        : syntax.printLiteral(item.literal, item.newline);
    add(item.depth, value);
  }
  if (syntax.tail) {
    rows.push(syntax.tail);
  }
  return [...rows, ''].join('\n');
}

// R's cat can switch to scientific notation. Choose decimal output from
// the integer program type alone, independently of the expected output.
function rSyntax() {
  const helpers = new Map();
  const fn = operation('integer-text', 'r', helpers, '#');
  return {
    ...languages.r,
    head: helpers.get(fn),
    level: 0,
    print: languages.r.print.replace('%s', `${fn}(%s)`),
  };
}

export function independentSources(python, sqlTemporaries, narrowRocqState) {
  const program = instructions(python);
  const sources = {
    python: `${python}\n`,
    wat: wat(program),
    ...machineSources(program, sqlTemporaries, narrowRocqState),
  };
  for (const [id, syntax] of Object.entries(languages)) {
    const profile = id === 'r' ? rSyntax() : syntax;
    sources[id] = structured(program, id, profile);
  }
  sources['swift@1'] = structured(program, 'swift@1', {
    ...languages.swift,
    print: 'println(%s)',
  });
  for (const [id, base] of Object.entries(aliases)) {
    if (program.spellings && ['python@2', 'python@3.5'].includes(id)) {
      sources[id] = sources.python.replace(/(?<=\d)_(?=\d)/gu, '');
      continue;
    }
    sources[id] =
      quotient[id] || (program.spellings && underscores.has(base))
        ? structured(program, id, languages[base])
        : sources[base];
  }
  for (const id of controlledProfiles) {
    sources[id] = sentences(program, naturalLanguage(id));
  }
  return sources;
}
