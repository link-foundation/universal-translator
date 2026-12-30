// Standalone effect examples use the same public libraries as other inputs.
// The programs are authored here independently of either translator.
import { assemble } from './classic-text.mjs';
import agda from '../../../data/runtime/agda-equations.json' with { type: 'json' };

function action(body, extra = []) {
  return `${[...agda.library, ...extra].join('\n')}\n\nmain : IO ⊤\nmain = (execute ${body})\n`;
}

function copy() {
  const sources = {
    blood: `namespace copy

pub fn main() fails { std.sys.IoError } {
    provide { std.sys.Host } {
        let buffer = ut_read_file_bytes("input.txt")?
        ut_write_file_bytes("output.txt", buffer)?
    }
}
`,
    kova: `import std
import std::fs

fn main(io: std::Io) !std::IoError {
    let buffer = try ut_read_file_bytes("input.txt", io)
    try ut_write_file_bytes("output.txt", buffer, io)
}
`,
    crystal:
      'buffer = ut_read_file_bytes("input.txt")\nut_write_file_bytes("output.txt", buffer)\n',
    elixir:
      'buffer = ut_read_file_bytes("input.txt")\nut_write_file_bytes("output.txt", buffer)\n',
    rattle: `fn main() {
    let buffer = ut_read_file_bytes("input.txt");
    ut_write_file_bytes("output.txt", &buffer);
}
`,
  };
  const result = {
    agda: action(
      '(local Ints (readBytes (string "input.txt")) (λ v-buffer → (next (effect (writeBytes (string "output.txt") (fetch v-buffer))) done)))'
    ),
  };
  for (const [id, source] of Object.entries(sources)) {
    result[id] = assemble(id, source, [], ['ReadFileBytes', 'WriteFileBytes']);
  }
  return result;
}

export function effectInputs(pageid) {
  if ([2206, 22873].includes(pageid)) {
    const { agda: term, ...sources } =
      pageid === 2206 ? drawLoop() : quarters();
    const result = { agda: action(term, agda.random) };
    for (const [id, source] of Object.entries(sources)) {
      result[id] = assemble(id, source, [], ['RandomBelow']);
    }
    return result;
  }
  if (pageid === 16) {
    return copy();
  }
  if (pageid === 1623) {
    return {
      agda: action(
        '(next (errorWrite (asText (string "Goodbye, World!\\n"))) done)'
      ),
      blood: `namespace goodbye

pub fn main() fails { std.sys.IoError } {
    provide { std.sys.Host } {
        std.sys.Stdio.write_err_bytes("Goodbye, World!\\n")?
    }
}
`,
      crystal: 'STDERR.print("Goodbye, World!\\n")\n',
      elixir: 'IO.write(:stderr, "Goodbye, World!\\n")\n',
      kova: `import std
import std::stderr

fn main(io: std::Io) !std::IoError {
    stderr::print("Goodbye, World!\\n", io)
}
`,
      rattle: 'fn main() {\n    eprint!("Goodbye, World!\\n");\n}\n',
    };
  }
  return {};
}

function drawLoop() {
  return {
    agda: '(next (while (boolean true) (local Int (randomBelow (integer (pos 20))) (λ v-a → (next (line (asInt (fetch v-a))) (next (whenTrue (equalI (fetch v-a) (integer (pos 10))) (next (stopLoop unit) done)) (local Int (randomBelow (integer (pos 20))) (λ v-b → (next (line (asInt (fetch v-b))) done)))))))) done)',
    blood: `namespace draw

pub fn main() fails { std.sys.IoError } {
    provide { std.sys.Host } {
        while true {
            let a = ut_random_below(20)?
            std.sys.Stdio.write_out("\${a}\\n")?
            if a == 10 {
                break
            }
            let b = ut_random_below(20)?
            std.sys.Stdio.write_out("\${b}\\n")?
        }
    }
}
`,
    kova: `import std
import std::random
import std::stdout

fn main(io: std::Io) !std::IoError {
    for {
        let a = try ut_random_below(20, io)
        try stdout::print("\${a}\\n", io)
        if a == 10 {
            break
        }
        let b = try ut_random_below(20, io)
        try stdout::print("\${b}\\n", io)
    }
}
`,
    crystal: `while true
  a = ut_random_below(20)
  puts a
  if a == 10
    break
  end
  b = ut_random_below(20)
  puts b
end
`,
    elixir: `{} = Enum.reduce_while Stream.cycle([nil]), {}, fn _, {} ->
  try do
    if true do
      a = ut_random_below(20)
      IO.puts(a)
      if a == 10 do
        throw({:ut_loop, {:halt, {}}})
      end
      b = ut_random_below(20)
      IO.puts(b)
      {:cont, {}}
    else
      {:halt, {}}
    end
  catch
    {:ut_loop, result} -> result
  end
end
`,
    rattle: `fn main() {
    loop {
        let a: i64 = ut_random_below(20);
        println!("{}", a);
        if a == 10 {
            break;
        }
        let b: i64 = ut_random_below(20);
        println!("{}", b);
    }
}
`,
  };
}

function agdaQuarters() {
  const num = (n) => `(integer (pos ${n}))`;
  const get = (k) => `(fetch v-${k})`;
  const local = (name, value, rest) =>
    `(local Int ${value} (λ v-${name} → ${rest}))`;
  const sequence = (...actions) =>
    actions.reduceRight((tail, x) => `(next ${x} ${tail})`, 'done');
  const count = (k, start, end, body) =>
    `(counting ${num(start)} ${num(end)} (λ v-${k} → ${body}))`;
  const [i, x, y, d, table] = ['i', 'x', 'y', 'd', 'table'].map(get);
  const lookup = (key) => `(indexOf ${table} ${key})`;
  const entry = `(addI ${lookup(`(subtractI ${i} ${num(2)})`)} (subtractI ${i} ${num(1)}))`;
  const init = count('i', 2, 511, sequence(`(replace v-table ${i} ${entry})`));
  const reverse = sequence(`(assign v-d (subtractI ${y} ${x}))`);
  const difference = `(subtractI ${lookup(`(addI ${x} ${y})`)} ${lookup(d)})`;
  const row = [x, y, difference, `(multiplyI ${x} ${y})`].map(
    (v, j) => `(${j === 3 ? 'line' : 'write'} (asInt ${v}))`
  );
  const space = '(write (asText (string " ")))';
  const print = sequence(
    `(whenTrue (lessI ${d} ${num(0)}) ${reverse})`,
    row[0],
    space,
    row[1],
    space,
    row[2],
    space,
    row[3]
  );
  const draw = `(randomBelow ${num(256)})`;
  const test = count(
    'sample',
    0,
    10,
    local(
      'x',
      draw,
      local('y', draw, local('d', `(subtractI ${x} ${y})`, print))
    )
  );
  return `(local Ints (fill ${num(511)} ${num(0)}) (λ v-table → ${sequence(init, test)}))`;
}

function quarters() {
  return {
    agda: agdaQuarters(),
    blood: `namespace quarter

pub fn main() fails { std.sys.IoError } {
    provide { std.sys.Host } {
        let table: Vec<i64> = Vec.filled(511, 0)
        for i in 2i64..511 {
            table[(i).to_u64()] = table[(i - 2).to_u64()] + (i - 1)
        }
        for sample in 0..10 {
            let x = ut_random_below(256)?
            let y = ut_random_below(256)?
            let d = x - y
            if d < 0 {
                d = y - x
            }
            let result = table[(x + y).to_u64()] - table[(d).to_u64()]
            let expected = x * y
            std.sys.Stdio.write_out("\${x} \${y} \${result} \${expected}\\n")?
        }
    }
}
`,
    kova: `import std
import std::random
import std::stdout

fn main(io: std::Io) !std::IoError {
    var table = List<i64>.filled(usize(511), 0)
    for i in i64(2)..<511 {
        table[usize(i)] = table[usize(i - 2)] + (i - 1)
    }
    for sample in 0..<10 {
        let x = try ut_random_below(256, io)
        let y = try ut_random_below(256, io)
        var d = x - y
        if d < 0 {
            d = y - x
        }
        let result = table[usize(x + y)] - table[usize(d)]
        let expected = x * y
        try stdout::print("\${x} \${y} \${result} \${expected}\\n", io)
    }
}
`,
    crystal: `table = Array.new(511, 0)
(2...511).each do |i|
  table[i] = table[i - 2] + (i - 1)
end
(0...10).each do |sample|
  x = ut_random_below(256)
  y = ut_random_below(256)
  d = x - y
  if d < 0
    d = y - x
  end
  result = table[x + y] - table[d]
  expected = x * y
  puts "#{x} #{y} #{result} #{expected}"
end
`,
    elixir: `table = List.duplicate(0, 511)
{table} = for i <- 2..(511 - 1)//1, reduce: {table} do
  {table} ->
    table = List.replace_at(table, i, Enum.fetch!(table, i - 2) + (i - 1))
    {table}
end
for sample <- 0..(10 - 1)//1 do
  x = ut_random_below(256)
  y = ut_random_below(256)
  d = x - y
  {d} = if d < 0 do
    d = y - x
    {d}
  else
    {d}
  end
  result = Enum.fetch!(table, x + y) - Enum.fetch!(table, d)
  expected = x * y
  IO.puts("#{x} #{y} #{result} #{expected}")
end
`,
    rattle: `fn main() {
    let mut table: Vec<i64> = vec![0; 511 as usize];
    for i in 2..511 {
        table[i as usize] = table[(i - 2) as usize] + (i - 1);
    }
    for sample in 0..10 {
        let x: i64 = ut_random_below(256);
        let y: i64 = ut_random_below(256);
        let mut d: i64 = x - y;
        if d < 0 {
            d = y - x;
        }
        let result: i64 = table[(x + y) as usize] - table[d as usize];
        let expected: i64 = x * y;
        println!("{} {} {} {}", x, y, result, expected);
    }
}
`,
  };
}
