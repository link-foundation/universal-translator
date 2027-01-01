import { readFileSync } from 'node:fs';
import { expect, it } from 'test-anywhere';
import { createTranslator, checkEquivalence } from '../src/index.js';
import { writeRuntimeOperation } from '../src/formal/runtime-operations.js';
import { meaningDifference } from '../src/meta/tree.js';
const translator = createTranslator();
it('lowers nested integer arithmetic in Elixir reduction bounds', () => {
  const source = `items = [14, 4]
total = 0
{total} = for n <- 0..((rem(div(Enum.fetch!(items, 0), 2), 5) - 1))//1, reduce: {total} do
  {total} ->
    total = total + n
    {total}
end
IO.puts(total)
`;
  expect(translator.translate(source, 'elixir', 'javascript')).toContain(
    'Math.trunc(items[0] / 2) % 5'
  );
});

it('lowers list indices and integer arithmetic inside Elixir interpolation', () => {
  const source =
    'items = [2, 4]\nIO.puts("n=#{Enum.fetch!(items, rem(div(6, 2), 2))}")\n';
  expect(translator.translate(source, 'elixir', 'javascript')).toContain(
    'n=${items[Math.trunc(6 / 2) % 2]}'
  );
});

it('reads explicitly wide Crystal decimal integers without splitting the suffix', () => {
  const wide = 'puts 4_294_967_296_i64 + 2_i64\n';
  const plain = 'puts 4294967296 + 2\n';
  expect(
    meaningDifference(
      translator.toMeta(wide, 'crystal'),
      translator.toMeta(plain, 'crystal')
    )
  ).toBe(undefined);
  for (const invalid of ['1.5_i64', '2_i64extra', '2_i64_']) {
    expect(() => translator.toMeta(`puts ${invalid}\n`, 'crystal')).toThrow();
  }
  expect(() => translator.toMeta('puts 2_i64\n', 'ruby')).toThrow();
});

function verify(task, targets) {
  const source = readFileSync(
    new URL(`../../examples/programs/${task}.js`, import.meta.url),
    'utf8'
  );
  const meta = translator.toMeta(source, 'javascript');
  for (const id of targets) {
    const code = translator.fromMeta(meta, id, { from: 'javascript' });
    expect(meaningDifference(meta, translator.toMeta(code, id))).toBe(
      undefined
    );
  }
}
it('reads shared and mutable borrows in Rattle print arguments', () => {
  const source = `fn main() {
    let mut value: i64 = 7;
    println!("{}", value);
}`;
  const expected = translator.toMeta(source, 'rattle');
  for (const arg of ['&value', '&mut value']) {
    const actual = translator.toMeta(
      source.replace(', value', `, ${arg}`),
      'rattle'
    );
    expect(meaningDifference(expected, actual)).toBe(undefined);
  }
});

it('round trips Unicode scalar runtime operations', () => {
  for (const task of [
    'library-member-resolution',
    'string-length',
    'substring',
    'string-comparison',
    'reverse-a-string',
    'palindrome-detection',
    'count-occurrences-of-a-substring',
  ]) {
    verify(task, ['blood', 'crystal', 'elixir', 'kova', 'rattle']);
  }
});

it('keeps Elixir early returns local to each recursive call', () => {
  for (const task of [
    'factorial',
    'ackermann-function',
    'mutual-recursion',
    'primality-by-trial-division',
  ]) {
    verify(task, ['elixir']);
  }
  const source = translator.translate(
    'function f(n){if(n>0){return 2;}return 1;} console.log(f(0));',
    'javascript',
    'elixir'
  );
  expect(() =>
    translator.toMeta(source.replace('catch', 'rescue'), 'elixir')
  ).toThrow();
});

it('round trips array construction, iteration and indexed updates', () => {
  for (const task of [
    'loops-foreach',
    'greatest-element-of-a-list',
    'linear-search',
    'sum-and-product-of-an-array',
    'bubble-sort',
    'sieve-of-eratosthenes',
  ]) {
    verify(task, ['blood', 'crystal', 'elixir', 'kova', 'rattle']);
  }
});

it('round trips process inputs and UTF-8 file helpers', () => {
  for (const task of [
    'user-input-text',
    'command-line-arguments',
    'read-a-file-line-by-line',
    'write-entire-file',
  ]) {
    verify(task, [
      'crystal',
      'elixir',
      'rattle',
      'fortran',
      'matlab',
      'bash',
      'kova',
      'blood',
    ]);
  }
});

it('requires a stored Fortran text array for iteration', () => {
  expect(() =>
    translator.translate(
      'for(const arg of process.argv.slice(2)){console.log(arg);}',
      'javascript',
      'fortran'
    )
  ).toThrow(/named text array/u);
});

it('round trips OpenGML arguments and UTF-8 file buffers', () => {
  verify('command-line-arguments', ['gml']);
  verify('read-a-file-line-by-line', ['gml', 'objc']);
  verify('write-entire-file', ['gml', 'objc']);
});

it('retains binary64 arrays and function signatures in the scalar dialects', () => {
  for (const task of ['temperature-conversion', 'real-array']) {
    verify(task, [
      'agda',
      'bash',
      'blood',
      'crystal',
      'elixir',
      'kova',
      'rattle',
    ]);
  }
  expect(
    translator.translate('console.log(1.5);', 'javascript', 'agda')
  ).toContain('(decimal 1.5)');
});

it('recovers mixed operations after numeric promotion', () => {
  const meta = translator.toMeta(
    'const n=3; console.log(n+1.5);',
    'javascript'
  );
  for (const id of ['kova', 'blood', 'rattle']) {
    const code = translator.fromMeta(meta, id, { from: 'javascript' });
    expect(meaningDifference(meta, translator.toMeta(code, id))).toBe(
      undefined
    );
  }
});

it('threads I/O through calls while preserving ordinary arguments', () => {
  const source =
    'function leaf(n) { console.log(n); }\nfunction nested(n) { leaf(n); }\nnested(1);';
  const meta = translator.toMeta(source, 'javascript');
  for (const id of ['blood', 'kova']) {
    const code = translator.fromMeta(meta, id, { from: 'javascript' });
    expect(code).toContain(
      id === 'blood'
        ? 'fn nested(n: i64) needs { std.sys.Stdio } fails { std.sys.IoError }'
        : 'fn nested(n: i64, io: std::Io) !std::IoError'
    );
    expect(code).toContain(id === 'blood' ? 'leaf(n)?' : 'try leaf(n, io)');
    if (id === 'kova') {
      const legacy = code
        .replaceAll('n: i64, io: std::Io', 'io: std::Io, n: i64')
        .replace('leaf(n, io)', 'leaf(io, n)')
        .replace('nested(1, io)', 'nested(io, 1)');
      expect(meaningDifference(meta, translator.toMeta(legacy, id))).toBe(
        undefined
      );
    }
    expect(meaningDifference(meta, translator.toMeta(code, id))).toBe(
      undefined
    );
  }
});

it('preserves sequences of scalars in text array backends', () => {
  verify('reverse-a-string', [
    'gml',
    'fortran',
    'matlab',
    'lean',
    'rocq',
    'bash',
  ]);
  const source = readFileSync(
    new URL('../../examples/programs/reverse-a-string.js', import.meta.url),
    'utf8'
  );
  for (const [id, fragment] of [
    ['bash', 'characters=("${REPLY_BYTES[@]}")'],
    ['fortran', 'ut_map_key_text(characters(index + 1))'],
    ['rocq', 'ut_scalar_characters_item characters index'],
  ]) {
    expect(translator.translate(source, 'javascript', id)).toContain(fragment);
  }
});
it('retains bare early returns and tail calls in recursive procedures', () => {
  verify('towers-of-hanoi', ['blood', 'crystal', 'elixir', 'kova', 'rattle']);
});
it('uses the numeric operand type for absolute value helpers', () => {
  verify('library-member-resolution', ['bash', 'lean', 'rocq']);
  const source = 'const delta = -2.25; console.log(Math.abs(delta));';
  const meta = translator.toMeta(source, 'javascript');
  for (const id of ['bash', 'lean', 'rocq', 'blood', 'kova', 'rattle']) {
    const code = translator.fromMeta(meta, id, { from: 'javascript' });
    expect(code).toContain('ut_real_abs');
    expect(meaningDifference(meta, translator.toMeta(code, id))).toBe(
      undefined
    );
  }
});
it('round trips named worker launches and borrowed TCP streams', () => {
  for (const task of ['concurrent-computing', 'sockets']) {
    const source = readFileSync(
      new URL(
        `../../examples/programs/objects-and-concurrency/${task}.py`,
        import.meta.url
      ),
      'utf8'
    );
    const meta = translator.toMeta(source, 'python');
    for (const id of [
      'elixir',
      'crystal',
      'rattle',
      'blood',
      'lean',
      'rocq',
      'kova',
      'matlab',
      'gml',
      'bash',
    ]) {
      const code = translator.fromMeta(meta, id, { from: 'python' });
      if (id === 'kova' && task === 'concurrent-computing') {
        expect(code).toContain('taskgroup (io) {');
        expect(code.match(/ = spawn /g).length).toBe(2);
      }
      expect(meaningDifference(meta, translator.toMeta(code, id))).toBe(
        undefined
      );
    }
  }
});

it('refuses Kova launches outside a task group or requiring I/O', () => {
  for (const source of [
    'def compute():\n    return 7\n\nprint(thread_join(thread_start(compute)))',
    'def compute():\n    print(7)\n    return 7\n\nh = thread_start(compute)\nprint(thread_join(h))',
  ]) {
    const meta = translator.toMeta(
      `from common_library import thread_start, thread_join\n\n${source}\n`,
      'python'
    );
    expect(() => translator.fromMeta(meta, 'kova', { from: 'python' })).toThrow(
      /Kova/u
    );
  }
});

it('limits runtime worker names to identifiers in direct and quoted calls', () => {
  for (const id of ['elixir', 'crystal', 'gml', 'blood', 'kova']) {
    const emitter = {
      syntax: { id },
      runtimeOperations: new Map([['ThreadStart', 'ut_thread_start']]),
    };
    const launch = (name) =>
      writeRuntimeOperation(emitter, {
        kind: 'ThreadStart',
        arguments: [
          { kind: 'FunctionReference', type: 'function<;integer>', name },
        ],
      });
    expect(launch('compute_2')).toContain('compute_2');
    for (const name of [
      '',
      undefined,
      'two words',
      'call()',
      '"quoted"',
      '#{name}',
      'line\nbreak',
    ]) {
      expect(() => launch(name)).toThrow(/named worker/u);
    }
  }
});

it('rebinds real array results alongside integer results in C and Objective-C', () => {
  for (const initial of ['weights()', '[0.5]']) {
    const source = `function bounds() { return [1, 2]; } function weights() { return [0.25, 0.75]; } const limits = bounds(); let a = ${initial}; a = weights(); console.log(limits[1]); console.log(a[0]);`;
    const meta = translator.toMeta(source, 'javascript');
    for (const id of ['c', 'objc']) {
      const code = translator.fromMeta(meta, id, { from: 'javascript' });
      expect(code).toContain('void *ut_heap_adopt');
      expect(meaningDifference(meta, translator.toMeta(code, id))).toBe(
        undefined
      );
      const changed = code.replace(
        'ut_heap_replace(a, weights())',
        'ut_heap_replace(a, bounds())'
      );
      expect(() => translator.toMeta(changed, id)).toThrow();
    }
  }
});

it('keeps integer and real C array results distinct', () => {
  verify('collections/numeric-array-results', ['c', 'objc']);
});

it('round trips array growth and numeric array parameters in scalar profiles', () => {
  for (const task of [
    'array-growth',
    'numeric-array-arguments',
    'numeric-array-assumed-shape',
    'numeric-array-counts',
    'numeric-array-lengths',
    'numeric-array-results',
  ]) {
    verify(`collections/${task}`, [
      'blood',
      'crystal',
      'elixir',
      'kova',
      'rattle',
    ]);
  }
  for (const [task, from] of [
    ['collections/empty-array-growth.rs', 'rust'],
    ['library/cpp-stream-extraction.cpp', 'cpp'],
  ]) {
    const source = readFileSync(
      new URL(`../../examples/programs/${task}`, import.meta.url),
      'utf8'
    );
    const meta = translator.toMeta(source, from);
    const code = translator.fromMeta(meta, 'crystal', { from });
    expect(code).toContain('[] of Int64');
    expect(code).toContain('.push(');
    const check = checkEquivalence(translator, {
      source,
      from,
      to: 'crystal',
      translation: code,
    });
    expect(check.equivalent).toBe(true);
  }
});

it('seeds decimal accumulation in Crystal with a signed 64-bit integer', () => {
  const { source } = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/469.json', import.meta.url))
  );
  const check = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'crystal',
  });
  expect(check.translation).toContain('number = 0_i64');
  expect(check.translation).toContain('first = decimal(ut_read_line())');
  expect(check.equivalent).toBe(true);
});

it('rejects Crystal Int64 conversions that would truncate real values', () => {
  for (const source of [
    'items = [Int64.new(1.9)]',
    'x = 1.9\nitems = [1_i64, Int64.new(x)]',
    'items = [1_i64]\nitems[0] = Int64.new(2.5)',
    'items = [1_i64]\nitems.push(Int64.new(2.5))',
    'puts example(1, Int64.new(2.5))',
  ]) {
    expect(() => translator.toMeta(`${source}\n`, 'crystal')).toThrow(
      'Int64.new needs one integer operand'
    );
  }
});

it('widens Crystal sizes inside interpolated array indices', () => {
  const source = `ends = [4_i64, 6_i64]
counts = [10_i64, 20_i64, 30_i64]
puts "last #{counts[ends.size.to_i64]}"
`;
  const translate = (code) =>
    translator.translate(code, 'crystal', 'javascript');
  expect(translate(source)).toContain('counts[ends.length]');
  expect(() => translate(source.replace('to_i64', 'to_i32'))).toThrow();
});

it('reads Crystal integer conversions in array literals and updates', () => {
  const source =
    'const n = 4; const items = [n, n + 1]; items[1] = items[0] + 2; console.log(items[1]);';
  const check = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'crystal',
  });
  expect(check.translation).toContain('Int64.new(n)');
  expect(check.equivalent).toBe(true);
});

it('uses the same integer width for filled, populated and empty Crystal arrays', () => {
  const source =
    'function copy(a) { const buffer = new Array(a.length).fill(0); for (let i = 0; i < a.length; i++) { buffer[i] = a[i]; } return buffer.length; } console.log(copy([7, -3])); console.log(copy([]));';
  const check = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'crystal',
  });
  expect(check.translation).toContain('Array.new(a.size, 0_i64)');
  expect(check.translation).toContain('[7_i64, -3_i64]');
  expect(check.translation).toContain('buffer[i] = Int64.new(a[i])');
  expect(check.translation).toContain('[] of Int64');
  expect(check.equivalent).toBe(true);
});

it('copies borrowed text array elements only when retained', () => {
  const source =
    'function first(words) { const second = words[1]; console.log(second); return words[0]; } console.log(first(["hi", "there"]));';
  const mutation =
    'function replace(words) { words[0] = "changed"; return words[0]; } console.log(replace(["old"]));';
  for (const to of ['blood', 'crystal', 'elixir', 'kova', 'rattle']) {
    const check = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    expect(check.equivalent).toBe(true);
    if (['blood', 'kova'].includes(to)) {
      expect(check.translation).toContain('words[0].clone()');
      expect(check.translation).toContain('words[1].clone()');
    }
    expect(() => translator.translate(mutation, 'javascript', to)).toThrow();
  }
});

it('copies named and indexed text stored into a list', () => {
  const source =
    'const words = ["", ""]; const word = "elm"; words[0] = word; words[1] = words[0]; console.log(word); console.log(words[1]);';
  for (const to of ['blood', 'kova']) {
    const check = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    expect(check.equivalent).toBe(true);
    expect(check.translation).toContain('words[0] = word.clone()');
    expect(check.translation).toContain('words[1] = words[0].clone()');
  }
});

it('uses mutable locals for fresh array arguments only', () => {
  const change = 'function change(a) { a[0] = a[1]; return a[0]; }';
  const source = `${change} console.log(change([1, 2])); console.log(change(new Array(2).fill(3)));`;
  const shared = `${source} const values = [4, 5]; console.log(change(values)); console.log(values[0]);`;
  const collision =
    'function change(a, initialA) { a[0] = initialA; return a[0]; } console.log(change([1], 2));';
  for (const to of ['blood', 'elixir', 'kova', 'rattle']) {
    const check = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    expect(check.translation).toContain(' = initial_a');
    expect(check.equivalent).toBe(true);
    for (const input of [shared, collision]) {
      expect(() => translator.translate(input, 'javascript', to)).toThrow(
        /mutated-array-parameter/u
      );
    }
  }
});

it('transfers a fresh input through successive replacements while it has no other readers', () => {
  const source =
    'function update(items, n) { items[0] = items[0] + n; return items; } function compute(data) { let values = data; values = update(values, 2); values = update(values, 3); return values[0]; } console.log(compute([1]));';
  const live = source.replace('return values[0]', 'return data[0]');
  const saved = source
    .replace(
      'let values = data;',
      'let values = data; const previous = values;'
    )
    .replace('return values[0]', 'return previous[0]');
  const shared = source.replace(
    'console.log(compute([1]));',
    'const shared = [1]; console.log(compute(shared)); console.log(shared[0]);'
  );
  for (const to of ['blood', 'elixir', 'kova', 'rattle']) {
    const check = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    expect(check.translation).toContain(' = initial_items');
    expect(check.equivalent).toBe(true);
    for (const input of [live, saved, shared]) {
      expect(() => translator.translate(input, 'javascript', to)).toThrow(
        /mutated-array-parameter/u
      );
    }
  }
});

it('retains the Elixir input when a separate local is updated', () => {
  const source = `defmodule Main do
  def change(initial_a) do
    a = initial_a
    a = List.replace_at(a, 0, 2)
    Enum.fetch!(initial_a, 0) + Enum.fetch!(a, 0)
  end
  def main() do
    IO.puts(change([1]))
  end
end
Main.main()
`;
  const fn = translator.toMeta(source, 'elixir').functions[0];
  expect(fn.parameters[0].name).toBe('initial-a');
  expect(fn.body.statements[0].name).toBe('a');
});

it('uses typed empty arrays and rejects writes through shared array parameters', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/collections/empty-array-growth.rs',
      import.meta.url
    ),
    'utf8'
  );
  const mutation =
    'function change(a) { a[0] = 1; return a[0]; } const values = [0]; console.log(change(values));';
  for (const [id, declaration, append] of [
    ['blood', 'let values: Vec<i64> = []', 'values.push(3)'],
    ['elixir', 'values = []', 'values = List.insert_at(values, -1, 3)'],
    ['kova', 'var values = List<i64>.new()', 'values->push(3)'],
    ['rattle', 'let mut values: Vec<i64> = vec![]', 'values.push(3)'],
  ]) {
    const code = translator.translate(source, 'rust', id);
    expect(code).toContain(declaration);
    expect(code).toContain(append);
    expect(
      checkEquivalence(translator, {
        source,
        from: 'rust',
        to: id,
        translation: code,
      }).equivalent
    ).toBe(true);
    expect(() =>
      translator.translate('const a = [1]; a.push(1.5);', 'javascript', id)
    ).toThrow(/incompatible-array-growth/u);
    expect(() => translator.translate(mutation, 'javascript', id)).toThrow(
      /mutated-array-parameter/u
    );
  }
});

it('carries Elixir list appends across loops and distinguishes insertion', () => {
  const source =
    'const nums = [1]; for(let i = 0; i < 3; i += 1) { nums.push(i); } console.log(nums.length);';
  const meta = translator.toMeta(source, 'javascript');
  const code = translator.fromMeta(meta, 'elixir', { from: 'javascript' });
  expect(code).toContain('reduce: {nums}');
  expect(code).toContain('nums = List.insert_at(nums, -1, i)');
  expect(meaningDifference(meta, translator.toMeta(code, 'elixir'))).toBe(
    undefined
  );
  for (const replacement of ['nums, 0, i', 'nums, -1.0, i', 'nums, i']) {
    const changed = code.replace('nums, -1, i', replacement);
    expect(
      meaningDifference(meta, translator.toMeta(changed, 'elixir'))
    ).not.toBe(undefined);
  }
});

it('round trips C and C++ streams through verified Elixir byte operations', () => {
  for (const [file, from] of [
    ['c-stdio-stream.c', 'c'],
    ['cpp-stream-extraction.cpp', 'cpp'],
  ]) {
    const source = readFileSync(
      new URL(`../../examples/programs/library/${file}`, import.meta.url),
      'utf8'
    );
    const { equivalent, translation } = checkEquivalence(translator, {
      source,
      from,
      to: 'elixir',
    });
    expect(equivalent).toBe(true);
    expect(translation).toContain('IO.binread(:stdio, 1)');
    expect(translation).toContain('IO.binwrite(:stdio, <<value>>)');
    for (const changed of [
      translation.replace(':eof -> -1', ':eof -> 0'),
      translation.replace('IO.binwrite', 'IO.write'),
    ]) {
      expect(() => translator.toMeta(changed, 'elixir')).toThrow();
    }
  }
});

it('uses binary streams and preserves guarded C argument access and exit status', () => {
  for (const [task, blood, kova] of [
    ['c-command-line', 'std.sys.Process.exit(7)', 'return 7'],
    ['c-stdio-stream', 'byte != -1', 'byte != -1'],
  ]) {
    const source = readFileSync(
      new URL(`../../examples/programs/library/${task}.c`, import.meta.url),
      'utf8'
    );
    for (const [to, marker] of [
      ['blood', blood],
      ['kova', kova],
    ]) {
      const code = translator.translate(source, 'c', to);
      const check = (translation) =>
        checkEquivalence(translator, { source, from: 'c', to, translation })
          .equivalent;
      expect(code.includes(marker)).toBe(true);
      expect(check(code)).toBe(true);
      expect(check(code.replace(marker, marker.replace(/7|-1/u, '8')))).toBe(
        false
      );
      if (task === 'c-stdio-stream') {
        expect(
          code.includes(
            to === 'kova'
              ? 'fs::FileReader.stdin(io)'
              : 'std.sys.Stdio.read_in_max(mut buf, 1u64)'
          )
        ).toBe(true);
        expect(
          code.includes(
            to === 'kova'
              ? 'fs::FileWriter.stdout(io)'
              : 'std.sys.Stdio.write_out(data)'
          )
        ).toBe(true);
      }
    }
  }
});

it('keeps true, floor and truncating division distinct in Crystal and Elixir', () => {
  const truncating =
    'const first = -7; console.log(first / 2); console.log(Math.trunc(first / 2)); console.log(first % 2);';
  const flooring = 'first = -7\nprint(first // 2)\nprint(first % 2)\n';
  for (const [from, source, crystal, elixir] of [
    [
      'javascript',
      truncating,
      ['puts first / 2', 'quotient = first // second'],
      ['first / 2', 'div(first, 2)', 'rem(first, 2)'],
    ],
    [
      'python',
      flooring,
      ['puts first // 2', 'puts first % 2'],
      ['div(first, second)'],
    ],
  ]) {
    const meta = translator.toMeta(source, from);
    for (const [id, snippets] of Object.entries({ crystal, elixir })) {
      const code = translator.fromMeta(meta, id, { from });
      for (const snippet of snippets) {
        expect(code.includes(snippet)).toBe(true);
      }
      expect(meaningDifference(meta, translator.toMeta(code, id))).toBe(
        undefined
      );
    }
  }
});

it('keeps Boolean operands distinct from integer bits in Bash and Perl', () => {
  const meta = translator.toMeta(
    'const base = true; console.log(base === false); console.log(base !== false); console.log(base && false); console.log(base || false); console.log(true === base); console.log(1 + 0);',
    'javascript'
  );
  for (const id of ['bash', 'perl']) {
    const code = translator.fromMeta(meta, id, { from: 'javascript' });
    expect(meaningDifference(meta, translator.toMeta(code, id))).toBe(
      undefined
    );
  }
});

it('retains the integer type beneath a Blood real conversion', () => {
  const meta = translator.toMeta(
    'const base = 7; console.log(base + 2.5);',
    'javascript'
  );
  const code = translator.fromMeta(meta, 'blood', { from: 'javascript' });
  const back = translator.toMeta(code, 'blood');
  expect(back.main.statements.at(-1).value.left.type).toBe('integer');
});

it('round trips signed real remainders separately from floor modulo', () => {
  const meta = translator.toMeta(
    'const base = -7.5; console.log(base % 2); console.log(7 % -2.5); console.log(base % -2.25); console.log(7.5 % 2.25);',
    'javascript'
  );
  for (const id of [
    'python',
    'python@2',
    'lua',
    'lua@5.1',
    'ruby',
    'crystal',
    'elixir',
    'perl',
    'r',
  ]) {
    const code = translator.fromMeta(meta, id, { from: 'javascript' });
    expect(meaningDifference(meta, translator.toMeta(code, id))).toBe(
      undefined
    );
  }
  const python = translator.fromMeta(meta, 'python', { from: 'javascript' });
  const changed = python.replace('math.fmod(first, second)', 'first % second');
  expect(
    meaningDifference(meta, translator.toMeta(changed, 'python'))
  ).not.toBe(undefined);
});

it('round trips Crystal and Elixir filesystem and character helpers with exact bodies', () => {
  const source = `import { readCharacter, appendFile, isFile, isDirectory, isSymlink, listDirectory, realPath, fileSize, makeDirectory, removeDirectory, removeFile, renamePath, tryTruncateFile } from './common-library.mjs';
makeDirectory("docs");
appendFile("a", readCharacter());
const names = listDirectory("docs");
if (isDirectory("docs") && isFile("a") && !isSymlink("a")) {
  const target = realPath("a");
  if (tryTruncateFile("a", fileSize("a") - 1)) {
    renamePath("a", "b");
    removeFile("b");
  }
}
removeDirectory("docs");
`;
  const meta = translator.toMeta(source, 'javascript');
  for (const [target, read] of [
    ['crystal', 'STDIN.read_char.to_s'],
    ['elixir', 'IO.read(:stdio, 1)'],
  ]) {
    const code = translator.fromMeta(meta, target, { from: 'javascript' });
    expect(meaningDifference(meta, translator.toMeta(code, target))).toBe(
      undefined
    );
    const changed = code.replace(read, '"constant"');
    expect(changed).not.toBe(code);
    let recovered;
    try {
      recovered = translator.toMeta(changed, target);
    } catch {
      continue;
    }
    expect(meaningDifference(meta, recovered)).not.toBe(undefined);
  }
});

it('uses line comments for Blood and Kova, including multiline comments', () => {
  const source = '/* first\nsecond */\nconsole.log("kept");\n';
  for (const id of ['blood', 'kova']) {
    const code = translator.translate(source, 'javascript', id);
    expect(code.includes('/*')).toBe(false);
    expect(code).toContain('// first');
    expect(code).toContain('// second');
    expect(translator.translate(code, id, 'javascript')).toContain('kept');
  }
});

it('retains text element types in Blood and Kova lists', () => {
  for (const source of [
    'const words = ["a", "b"];\nconsole.log(words[1]);\n',
    'const words = new Array(3).fill("abc");\nconsole.log(words[1]);\n',
  ]) {
    const expected = translator.toMeta(source, 'javascript');
    for (const [id, type] of [
      ['blood', 'Vec<str>'],
      ['kova', 'List<String>'],
    ]) {
      const code = translator.translate(source, 'javascript', id);
      expect(code).toContain(type);
      expect(meaningDifference(expected, translator.toMeta(code, id))).toBe(
        undefined
      );
    }
  }
});

it('appends text values without transferring the original or borrowing a list being grown', () => {
  for (const id of ['blood', 'kova', 'rattle', 'elixir']) {
    for (const initial of ['["oak"]', '[]']) {
      const source = `const items = ${initial}; const word = "elm"; items.push(word); items.push(items[0]); console.log(word); console.log(items[1]);`;
      const code = translator.translate(source, 'javascript', id);
      expect(
        checkEquivalence(translator, {
          source,
          from: 'javascript',
          to: id,
          translation: code,
        }).equivalent
      ).toBe(true);
      if (id === 'blood' || id === 'kova') {
        expect(code).toContain('push(word.clone())');
        expect(code).toContain('push(items[0].clone())');
      }
    }
    for (const mixed of [
      'const a = [1]; a.push("two");',
      'const a = ["one"]; a.push(2);',
    ]) {
      expect(() => translator.translate(mixed, 'javascript', id)).toThrow(
        /incompatible-array-growth/u
      );
    }
  }
});
