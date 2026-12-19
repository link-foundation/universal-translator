// Independent unsigned-byte lookup on the stack and register machines.
// Use the shared allocator and replay ABI, with a first-difference table.
import draws from '../../examples/rosetta/2206.json' with { type: 'json' };
import { arrays, library, native, vm } from './list-machines.mjs';

const names = 'items pos delta toggle counter x y gap answer direct'.split(' ');
const output = ['x', 'y', 'answer', 'direct'];
const random = {
  jvm: ['invokestatic MachineHostIO/random_below(J)J'],
  cil: ['call int64 [MachineHostIO]MachineHostIO::random_below(int64)'],
  arm64: [
    'ldr x0, [sp], #16',
    'bl ut_host_random_below',
    'str x0, [sp, #-16]!',
  ],
  gas: ['popq %rdi', 'call ut_bridge_random_below', 'pushq %rax'],
  nasm: ['pop rdi', 'call ut_bridge_random_below', 'push rax'],
};

function backend(id) {
  const hardware = arrays[id].extension;
  const d = hardware ? native(id, [' '], names) : vm(id, [' '], names);
  if (id === 'cil') {
    d.header = d.header
      .replace('.maxstack 4', '.maxstack 5')
      .replace(
        '.assembly Program',
        '.assembly extern MachineHostIO {}\n.assembly Program'
      );
  }
  if (id === 'nasm') {
    d.header = d.header.replace(
      'extern printf',
      'extern printf\nextern ut_host_random_below'
    );
  }
  if (id === 'nasm' || id === 'gas') {
    const bridge = 'ut_bridge_random_below:';
    d.footer =
      d.footer.slice(0, d.footer.lastIndexOf('\n\n') + 1) +
      bridge +
      draws.sources[id].split(bridge)[1];
  }
  d.integer = hardware
    ? d.print.slice(0, -1)
    : d.print.map((s) =>
        s.replace('println(', 'print(').replace('WriteLine(', 'Write(')
      );
  d.space = hardware
    ? d.write(0).slice(0, -1)
    : d
        .write(0)
        .map((s) =>
          s.replace('println(', 'print(').replace('WriteLine(', 'Write(')
        );
  return d;
}

function stack(id) {
  const d = backend(id);
  const { input, save, binary, operands = [], prefix = '', compare } = d;
  const { allocate, cast = [], store, read } = arrays[id];
  const lines = [];
  const emit = (...rows) =>
    lines.push(
      ...rows.map((row) => (id === 'cil' ? '        ' : '    ') + row)
    );
  const label = (name) => lines.push(`${prefix}${name}:`);
  const jump = (name) => emit(`${d.jump} ${prefix}${name}`);
  const skip = (a, b, op, target) =>
    emit(
      ...input(a),
      ...input(b),
      ...operands,
      ...(compare ? [compare] : []),
      `${d.branch(op)} ${prefix}${target}`
    );
  const operation = (op) => [...operands, ...binary(op)];
  const set = (name, a, op, b) =>
    emit(
      ...input(a),
      ...(op ? [...input(b), ...operation(op)] : []),
      ...save(name)
    );
  const lookup = (a, b) => [
    ...input('items'),
    ...input(a),
    ...(b ? [...input(b), ...operation('add')] : []),
    ...read,
  ];
  emit(...d.init, ...input(511), ...input(0), ...allocate, ...save('items'));
  set('pos', 1);
  set('delta', 0);
  set('toggle', 1);
  label('table');
  skip('pos', 511, 'ge', 'ready');
  set('toggle', 1, 'sub', 'toggle');
  set('delta', 'delta', 'add', 'toggle');
  emit(
    ...input('items'),
    ...input('pos'),
    ...cast,
    ...input('items'),
    ...input('pos'),
    ...input(1),
    ...operation('sub'),
    ...read,
    ...input('delta'),
    ...operation('add'),
    ...store
  );
  set('pos', 'pos', 'add', 1);
  jump('table');
  label('ready');
  set('counter', 10);
  label('test');
  skip('counter', 0, 'le', 'done');
  for (const n of ['x', 'y']) {
    emit(...input(256), ...random[id], ...save(n));
  }
  set('gap', 'y', 'sub', 'x');
  skip('gap', 0, 'ge', 'positive');
  set('gap', 'x', 'sub', 'y');
  label('positive');
  emit(
    ...lookup('x', 'y'),
    ...lookup('gap'),
    ...operation('sub'),
    ...save('answer')
  );
  set('direct', 'x', 'mul', 'y');
  for (const name of output) {
    emit(
      ...input(name),
      ...(name === 'direct' ? d.print : [...d.integer, ...d.space])
    );
  }
  set('counter', 'counter', 'sub', 1);
  jump('test');
  label('done');
  return `${d.header}${lines.join('\n')}\n${d.footer}`;
}

function wat() {
  const show = output.map((name) =>
    [
      `        local.get $${name}`,
      '        call $number',
      ...(name === 'direct'
        ? ['        call $line']
        : [
            '        i32.const 0',
            '        i32.const 1',
            '        call $space',
          ]),
    ].join('\n')
  );
  const load = `        i64.const 3
        i64.shl
        i64.add
        i32.wrap_i64
        i64.load`;
  return `(module
  (import "env" "print_integer" (func $number (param i64)))
  (import "env" "print_text" (func $space (param i32 i32)))
  (import "env" "print_newline" (func $line))
  (import "env" "random_below" (func $ut.random_below (param i64) (result i64)))
  (memory (export "memory") 1)
  (data (i32.const 0) " ")
  (global $heap (mut i32) (i32.const 8))
  (func (export "main")
${names.map((n) => `    (local $${n} i64)`).join('\n')}
    (local $.value i64)
    i64.const 511
    i64.const 0
    call $new_array
    local.set $items
    i64.const 1
    local.set $pos
    i64.const 0
    local.set $delta
    i64.const 1
    local.set $toggle
    block $ready
      loop $table
        local.get $pos
        i64.const 511
        i64.ge_s
        br_if $ready
        i64.const 1
        local.get $toggle
        i64.sub
        local.set $toggle
        local.get $delta
        local.get $toggle
        i64.add
        local.set $delta
        local.get $items
        local.get $pos
        i64.const 3
        i64.shl
        local.get $items
        local.get $pos
        i64.const 1
        i64.sub
${load}
        local.get $delta
        i64.add
        local.set $.value
        i64.add
        i32.wrap_i64
        local.get $.value
        i64.store
        local.get $pos
        i64.const 1
        i64.add
        local.set $pos
        br $table
      end
    end
    i64.const 10
    local.set $counter
    block $done
      loop $test
        local.get $counter
        i64.const 0
        i64.le_s
        br_if $done
        i64.const 256
        call $ut.random_below
        local.set $x
        i64.const 256
        call $ut.random_below
        local.set $y
        local.get $y
        local.get $x
        i64.sub
        local.set $gap
        local.get $gap
        i64.const 0
        i64.lt_s
        if
          local.get $x
          local.get $y
          i64.sub
          local.set $gap
        end
        local.get $items
        local.get $x
        local.get $y
        i64.add
${load}
        local.get $items
        local.get $gap
${load}
        i64.sub
        local.set $answer
        local.get $x
        local.get $y
        i64.mul
        local.set $direct
${show.join('\n')}
        local.get $counter
        i64.const 1
        i64.sub
        local.set $counter
        br $test
      end
    end
  )
${library('wat', '  (func $new_array')}`;
}

export function quarterMachines() {
  return {
    ...Object.fromEntries(Object.keys(arrays).map((id) => [id, stack(id)])),
    wat: wat(),
    rocq,
    llvm: llvm(),
  };
}

function llvm() {
  const write = output.map(
    (n) => `  %show.${n} = load i64, ptr %${n}.addr
  call i32 (ptr, ...) @printf(ptr @decimal, i64 %show.${n})
  call i32 (ptr, ...) @printf(ptr @${n === 'direct' ? 'newline' : 'space'})`
  );
  return `@decimal = private constant [5 x i8] c"%lld\\00"
@space = private constant [2 x i8] c" \\00"
@newline = private constant [2 x i8] c"\\0A\\00"
declare i32 @printf(ptr, ...)
declare ptr @malloc(i64)
declare i64 @ut_host_random_below(i64)

define i32 @main() {
entry:
  %items.addr = alloca ptr
${names
  .slice(1)
  .map((n) => `  %${n}.addr = alloca i64`)
  .join('\n')}
  %start = call ptr @new_array(i64 511, i64 0)
  store ptr %start, ptr %items.addr
  store i64 1, ptr %pos.addr
  store i64 0, ptr %delta.addr
  store i64 1, ptr %toggle.addr
  br label %table
table:
  %index = load i64, ptr %pos.addr
  %end = icmp sge i64 %index, 511
  br i1 %end, label %ready, label %fill
fill:
  %bit = load i64, ptr %toggle.addr
  %flipped = sub i64 1, %bit
  store i64 %flipped, ptr %toggle.addr
  %step = load i64, ptr %delta.addr
  %increment = load i64, ptr %toggle.addr
  %newStep = add i64 %step, %increment
  store i64 %newStep, ptr %delta.addr
  %base = load ptr, ptr %items.addr
  %p = load i64, ptr %pos.addr
  %here = getelementptr i64, ptr %base, i64 %p
  %array = load ptr, ptr %items.addr
  %i = load i64, ptr %pos.addr
  %j = sub i64 %i, 1
  %before = getelementptr i64, ptr %array, i64 %j
  %previous = load i64, ptr %before
  %rise = load i64, ptr %delta.addr
  %next = add i64 %previous, %rise
  store i64 %next, ptr %here
  %cursor = load i64, ptr %pos.addr
  %advanced = add i64 %cursor, 1
  store i64 %advanced, ptr %pos.addr
  br label %table
ready:
  store i64 10, ptr %counter.addr
  br label %test
test:
  %count = load i64, ptr %counter.addr
  %finished = icmp sle i64 %count, 0
  br i1 %finished, label %done, label %draw
draw:
  %lhs = call i64 @ut_host_random_below(i64 256)
  store i64 %lhs, ptr %x.addr
  %rhs = call i64 @ut_host_random_below(i64 256)
  store i64 %rhs, ptr %y.addr
  %first = load i64, ptr %y.addr
  %second = load i64, ptr %x.addr
  %distance = sub i64 %first, %second
  store i64 %distance, ptr %gap.addr
  %diff = load i64, ptr %gap.addr
  %positive = icmp sge i64 %diff, 0
  br i1 %positive, label %calculate, label %reverse
reverse:
  %a = load i64, ptr %x.addr
  %b = load i64, ptr %y.addr
  %reversed = sub i64 %a, %b
  store i64 %reversed, ptr %gap.addr
  br label %calculate
calculate:
  %squares = load ptr, ptr %items.addr
  %left = load i64, ptr %x.addr
  %right = load i64, ptr %y.addr
  %sum = add i64 %left, %right
  %slot = getelementptr i64, ptr %squares, i64 %sum
  %outer = load i64, ptr %slot
  %data = load ptr, ptr %items.addr
  %offset = load i64, ptr %gap.addr
  %location = getelementptr i64, ptr %data, i64 %offset
  %inner = load i64, ptr %location
  %result = sub i64 %outer, %inner
  store i64 %result, ptr %answer.addr
  %m = load i64, ptr %x.addr
  %n = load i64, ptr %y.addr
  %comparison = mul i64 %m, %n
  store i64 %comparison, ptr %direct.addr
${write.join('\n')}
  %current = load i64, ptr %counter.addr
  %less = sub i64 %current, 1
  store i64 %less, ptr %counter.addr
  br label %test
done:
  ret i32 0
}

${library('ll', 'define private ptr @new_array')}`;
}

const rocq = `Load rocq_runtime.
Load common_library_io.

Definition main (_ : unit) : Action unit unit := (
  let squares : list Z := filled 511 0 in
  let toggle : Z := 1 in
  let delta : Z := 0 in
  '(squares, toggle, delta) <- for_range 1 511 (fun pos '(squares, toggle, delta) =>
    let toggle := 1 - toggle in
    let delta := delta + toggle in
    let squares := with_item squares pos (item squares (pos - 1) + delta) in
    pure (squares, toggle, delta)) (squares, toggle, delta) ;;
  for_range 0 10 (fun pair _ =>
    x <- HostIO.random_below 256 ;;
    y <- HostIO.random_below 256 ;;
    let gap : Z := y - x in
    gap <- (if gap <? 0 then
      let gap := x - y in
      pure gap
    else
      pure gap) ;;
    let answer : Z := item squares (y + x) - item squares gap in
    let direct : Z := x * y in
    print_line (show x ++ " " ++ show y ++ " " ++ show answer ++ " " ++ show direct) ;;
    pure tt) tt ;;
  pure tt).

Extraction "extracted.ml" main.
`;
