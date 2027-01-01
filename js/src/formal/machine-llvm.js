// LLVM IR (opaque pointers, LLVM 15 or later) written from the stack machine
// code of lowering.js. Every stack slot is an alloca, so the code stays in
// SSA form without phi nodes; the writer keeps the machine's stack as a list
// of operands, and a stack that is not empty at a jump or a label is saved
// in "%stack.N" allocas around it.

import { hostTypes } from './machine-io.js';
import { machineHostSymbol, nativeHostCalls } from './machine-native-io.js';
import {
  machineTypeComment,
  floatingOperator,
  nativeRealRuntime,
  realBits,
} from './machine-reals.js';
import {
  allFunctions,
  mapInstructions,
  renderMachine,
  comments,
  createsArrays,
  hex,
  printable,
  utf8,
} from './machine-shared.js';

const llvmRelations = {
  equal: 'eq',
  notEqual: 'ne',
  less: 'slt',
  lessOrEqual: 'sle',
  greater: 'sgt',
  greaterOrEqual: 'sge',
};
const llvmArithmetic = {
  add: 'add',
  subtract: 'sub',
  multiply: 'mul',
  divide: 'sdiv',
  remainder: 'srem',
};

// A constant string and its size: printable ASCII stays readable, other
// bytes are hexadecimal escapes. Every string ends with a zero byte.
function realPredicate(relation, when) {
  return {
    equal: ['oeq', 'une'],
    notEqual: ['une', 'oeq'],
    less: ['olt', 'uge'],
    lessOrEqual: ['ole', 'ugt'],
    greater: ['ogt', 'ule'],
    greaterOrEqual: ['oge', 'ult'],
  }[relation][when ? 0 : 1];
}

export function llvmText(text) {
  const bytes = utf8(text);
  const body = bytes
    .map((byte) =>
      printable(byte) ? String.fromCharCode(byte) : `\\${hex(byte)}`
    )
    .join('');
  return `[${bytes.length + 1} x i8] c"${body}\\00"`;
}

const printf = 'call i32 (ptr, ...) @printf';

function hostSignature(name) {
  if (name === 'thread_start') {
    return ['i64', ['i64', 'ptr']];
  }
  if (name === 'start') {
    return ['void', ['i32', 'ptr']];
  }
  if (name === 'text_value') {
    return ['i64', ['ptr', 'i64']];
  }
  if (name === 'print_error_text') {
    return ['void', ['ptr', 'i64']];
  }
  if (name === 'print_text_value') {
    return ['void', ['i64']];
  }
  if (name === 'write_file_bytes') {
    return ['i64', ['i64', 'ptr']];
  }
  return hostTypes(name, 'i64', 'double', 'ptr');
}

function llvmType(type) {
  return type === 'real' ? 'double' : type?.startsWith('array') ? 'ptr' : 'i64';
}

class LlvmFunction {
  constructor(item, calls, texts, initializeArguments) {
    this.item = item;
    this.calls = calls;
    this.texts = texts;
    this.lines = [];
    this.stack = [];
    this.temporaries = 0;
    this.blocks = 0;
    this.terminated = false;
    this.labelTypes = new Map();
    this.spilled = new Set();
    this.initializeArguments = initializeArguments;
  }

  temporary() {
    this.temporaries += 1;
    return `%t.${this.temporaries}`;
  }

  open(name) {
    this.lines.push(`${name}:`);
    this.terminated = false;
  }

  // An instruction after a branch or a return starts a block that nothing
  // jumps to.
  emit(line, terminates = false) {
    if (this.terminated) {
      this.blocks += 1;
      this.open(`dead.${this.blocks}`);
    }
    this.lines.push(`  ${line}`);
    this.terminated = terminates;
  }

  slotType(slot) {
    return llvmType(this.item.slotTypes[slot]);
  }

  slotAddress(slot) {
    return `%${this.item.slotNames[slot]}.addr`;
  }

  spillAddress(type, index) {
    return type === 'i64' ? `%stack.${index}` : `%stack.${type}.${index}`;
  }

  push(value, type = 'i64') {
    this.stack.push({ value, type, reload: -1 });
  }

  define(instruction, type = 'i64') {
    const result = this.temporary();
    this.emit(`${result} = ${instruction}`);
    this.push(result, type);
    return result;
  }

  pop() {
    return this.stack.pop().value;
  }

  // Save the stack in allocas so that a label can bring it back.
  save(label) {
    const types = this.stack.map(({ type }) => type);
    if (!this.labelTypes.has(label)) {
      this.labelTypes.set(label, types);
    }
    this.stack.forEach(({ value, type, reload }, index) => {
      if (reload !== index) {
        this.spilled.add(this.spillAddress(type, index));
        this.emit(
          `store ${type} ${value}, ptr ${this.spillAddress(type, index)}`
        );
      }
    });
  }

  restore(types) {
    this.stack = [];
    types.forEach((type, index) => {
      const result = this.temporary();
      this.emit(
        `${result} = load ${type}, ptr ${this.spillAddress(type, index)}`
      );
      this.stack.push({ value: result, type, reload: index });
    });
  }

  label(name) {
    let types = this.labelTypes.get(name) ?? [];
    if (!this.terminated) {
      this.save(name);
      types = this.labelTypes.get(name);
      this.emit(`br label %${name}`, true);
    }
    this.open(name);
    this.restore(types);
  }

  compareJump(relation, label, when) {
    const right = this.pop();
    const left = this.pop();
    const condition = this.temporary();
    this.emit(
      when === undefined
        ? `${condition} = icmp ${llvmRelations[relation]} i64 ${left}, ${right}`
        : `${condition} = fcmp ${realPredicate(relation, when)} double ${left}, ${right}`
    );
    this.save(label);
    const types = this.stack.map(({ type }) => type);
    this.blocks += 1;
    const next = `next.${this.blocks}`;
    this.emit(`br i1 ${condition}, label %${label}, label %${next}`, true);
    this.open(next);
    this.restore(types);
  }

  call(name, count) {
    const values = this.stack.splice(this.stack.length - count);
    const arguments_ = values
      .map(({ value, type }) => `${type} ${value}`)
      .join(', ');
    const callee = this.calls.get(name);
    if (callee.returns) {
      const type = llvmType(callee.returnType);
      this.define(`call ${type} @${name}(${arguments_})`, type);
    } else {
      this.emit(`call void @${name}(${arguments_})`);
    }
  }

  hostCall(name, provided) {
    const [result, types] = hostSignature(name);
    if (name === 'thread_start') {
      provided = [this.pop(), '@ut_worker_dispatch'];
    }
    const values =
      provided ??
      this.stack
        .splice(this.stack.length - types.length)
        .map(({ value }) => value);
    const args = types
      .map((type, index) => `${type} ${values[index]}`)
      .join(', ');
    const call = `call ${result} @${machineHostSymbol(name)}(${args})`;
    if (result === 'void') {
      this.emit(call);
    } else {
      this.define(call, result);
    }
  }

  element(array, index, type) {
    const address = this.temporary();
    this.emit(`${address} = getelementptr ${type}, ptr ${array}, i64 ${index}`);
    return address;
  }

  instruction(operation, operands) {
    const write = {
      comment: ([text]) => this.lines.push(...comments(';', [text], '  ')),
      push: ([value]) => this.push(String(value)),
      'push-real': ([value]) => this.push(realBits(value), 'double'),
      'to-real': () =>
        this.define(`sitofp i64 ${this.pop()} to double`, 'double'),
      'real-arithmetic': ([name]) => {
        const right = this.pop();
        this.define(
          `f${floatingOperator[name]} double ${this.pop()}, ${right}`,
          'double'
        );
      },
      'real-negate': () => this.define(`fneg double ${this.pop()}`, 'double'),
      load: ([slot]) =>
        this.define(
          `load ${this.slotType(slot)}, ptr ${this.slotAddress(slot)}`,
          this.slotType(slot)
        ),
      store: ([slot]) =>
        this.emit(
          `store ${this.slotType(slot)} ${this.pop()}, ptr ${this.slotAddress(slot)}`
        ),
      pop: () => {
        // An unused scalar definition already encodes a drop. Constants
        // have no definition, a reload aliases an earlier stack value and
        // a literal array has other uses for its stores. Give these a last
        // use with an unused SSA result, without adding a memory access.
        const { value, type, reload } = this.stack.pop();
        if (reload >= 0 || type === 'ptr' || !value.startsWith('%')) {
          this.emit(`${this.temporary()} = freeze ${type} ${value}`);
        }
      },
      arithmetic: ([name]) => {
        const right = this.pop();
        const left = this.pop();
        this.define(`${llvmArithmetic[name]} i64 ${left}, ${right}`);
      },
      negate: () => this.define(`sub nsw i64 0, ${this.pop()}`),
      label: ([name]) => this.label(name),
      jump: ([name]) => {
        this.save(name);
        this.emit(`br label %${name}`, true);
      },
      'compare-jump': ([relation, name]) => this.compareJump(relation, name),
      'compare-real-jump': ([relation, name, when]) =>
        this.compareJump(relation, name, when),
      call: ([name, count]) => this.call(name, count),
      return: () => {
        const value = this.pop();
        if (this.item.name === 'main') {
          // The internal integer stack is i64, but the host calls i32 main.
          const status = this.temporary();
          this.emit(`${status} = trunc i64 ${value} to i32`);
          this.emit(`ret i32 ${status}`, true);
        } else {
          this.emit(`ret ${llvmType(this.item.returnType)} ${value}`, true);
        }
      },
      'return-nothing': () =>
        this.emit(this.item.name === 'main' ? 'ret i32 0' : 'ret void', true),
      trap: () => {
        this.emit('call void @llvm.trap()');
        this.emit('unreachable', true);
      },
      'print-real': () =>
        this.emit(`call void @ut_print_real(double ${this.pop()})`),
      'print-integer': () =>
        this.emit(`${printf}(ptr @integer_format, i64 ${this.pop()})`),
      'print-text': ([text]) =>
        this.emit(`${printf}(ptr @text_format, ptr @${this.texts(text)})`),
      'print-error-text': ([text]) =>
        this.hostCall('print_error_text', [
          `@${this.texts(text)}`,
          utf8(text).length,
        ]),
      'text-value': ([text]) =>
        this.hostCall('text_value', [
          `@${this.texts(text)}`,
          utf8(text).length,
        ]),
      'print-text-value': () => this.hostCall('print_text_value'),
      'host-io': ([name]) => this.hostCall(name),
      'print-newline': () => this.emit(`${printf}(ptr @newline_format)`),
      'new-array': ([real]) => {
        const fill = this.pop();
        const type = real ? 'double' : 'i64';
        const helper = real ? 'new_real_array' : 'new_array';
        const length = this.pop();
        this.define(
          `call ptr @${helper}(i64 ${length}, ${type} ${fill})`,
          'ptr'
        );
      },
      dup: () => this.stack.push({ ...this.stack.at(-1), reload: -1 }),
      'element-index': () => {},
      'load-element': ([real]) => {
        const type = real ? 'double' : 'i64';
        const index = this.pop();
        const address = this.element(this.pop(), index, type);
        this.define(`load ${type}, ptr ${address}`, type);
      },
      'store-element': ([real]) => {
        const type = real ? 'double' : 'i64';
        const value = this.pop();
        const index = this.pop();
        const address = this.element(this.pop(), index, type);
        this.emit(`store ${type} ${value}, ptr ${address}`);
      },
      'array-length': () => {
        const address = this.temporary();
        this.emit(`${address} = getelementptr i8, ptr ${this.pop()}, i64 -8`);
        this.define(`load i64, ptr ${address}`);
      },
    };
    write[operation](operands);
  }

  write() {
    const { item } = this;
    const isMain = item.name === 'main';
    for (const instruction of item.code) {
      const [operation, ...operands] = instruction;
      const start = this.lines.length;
      this.instruction(operation, operands);
      mapInstructions(this.lines, instruction, start);
    }
    if (!this.terminated) {
      this.emit('unreachable', true);
    }
    const hostEntry = isMain && this.initializeArguments;
    const parameters = hostEntry
      ? 'i32 %argc, ptr %argv'
      : item.slotNames
          .slice(0, item.parameterCount)
          .map((name, slot) => `${this.slotType(slot)} %${name}`)
          .join(', ');
    const result = isMain
      ? 'i32'
      : item.returns
        ? llvmType(item.returnType)
        : 'void';
    return [
      ...comments(';', item.comments),
      `define ${result} @${item.name}(${parameters}) {`,
      'entry.0:',
      ...machineTypeComment(item, ';').map((line) => `  ${line}`),
      ...item.slotNames.map(
        (name, slot) => `  %${name}.addr = alloca ${this.slotType(slot)}`
      ),
      ...[...this.spilled].map(
        (address) =>
          `  ${address} = alloca ${{ ptr: 'ptr', double: 'double' }[address.split('.')[1]] ?? 'i64'}`
      ),
      ...item.slotNames
        .slice(0, item.parameterCount)
        .map(
          (name, slot) =>
            `  store ${this.slotType(slot)} %${name}, ptr %${name}.addr`
        ),
      ...(hostEntry
        ? [`  call void @${machineHostSymbol('start')}(i32 %argc, ptr %argv)`]
        : []),
      ...this.lines,
      '}',
    ];
  }
}

// new_array(length, fill): malloc room for the length and the elements,
// then fill them. The memory lives until the program ends.
const llvmNewArray = [
  'define private ptr @new_array(i64 %length, i64 %fill) {',
  'entry.0:',
  '  %bytes = shl i64 %length, 3',
  '  %size = add i64 %bytes, 8',
  '  %block = call ptr @malloc(i64 %size)',
  '  store i64 %length, ptr %block',
  '  %elements = getelementptr i64, ptr %block, i64 1',
  '  br label %fill.test',
  'fill.test:',
  '  %index = phi i64 [ 0, %entry.0 ], [ %next, %fill.body ]',
  '  %more = icmp slt i64 %index, %length',
  '  br i1 %more, label %fill.body, label %fill.done',
  'fill.body:',
  '  %address = getelementptr i64, ptr %elements, i64 %index',
  '  store i64 %fill, ptr %address',
  '  %next = add i64 %index, 1',
  '  br label %fill.test',
  'fill.done:',
  '  ret ptr %elements',
  '}',
  '',
];

export function writeLlvm(program) {
  const texts = new Map();
  const textName = (text) => {
    if (!texts.has(text)) {
      texts.set(text, `text.${texts.size}`);
    }
    return texts.get(text);
  };
  const calls = new Map(program.functions.map((item) => [item.name, item]));
  const host = nativeHostCalls(program, 'llvm');
  const functions = allFunctions(program).map((item) =>
    new LlvmFunction(item, calls, textName, host.includes('start')).write()
  );
  const realArrays = allFunctions(program).some((item) =>
    item.code.some(([operation, real]) => operation === 'new-array' && real)
  );
  const integerArrays = allFunctions(program).some((item) =>
    item.code.some(([operation, real]) => operation === 'new-array' && !real)
  );
  const traps = allFunctions(program).some((item) =>
    item.code.some(([operation]) => operation === 'trap')
  );
  const constant = (name, text) =>
    `@${name} = private unnamed_addr constant ${llvmText(text)}`;
  return renderMachine(
    [
      ...comments(';', program.comments),
      ...(program.comments.length ? [''] : []),
      'declare i32 @printf(ptr, ...)',
      ...(traps ? ['declare void @llvm.trap()'] : []),
      ...host.map((name) => {
        const [result, types] = hostSignature(name);
        return `declare ${result} @${machineHostSymbol(name)}(${types.join(', ')})`;
      }),
      ...(createsArrays(program) ? ['declare ptr @malloc(i64)'] : []),
      '',
      constant('integer_format', '%lld'),
      constant('text_format', '%s'),
      constant('newline_format', '\n'),
      ...[...texts].map(([text, name]) => constant(name, text)),
      '',
      ...functions.flatMap((lines) => [...lines, '']),
      ...(integerArrays ? llvmNewArray : []),
      ...(realArrays
        ? llvmNewArray.map((line) =>
            line
              .replace('@new_array', '@new_real_array')
              .replaceAll('i64 %fill', 'double %fill')
              .replace(
                'getelementptr i64, ptr %elements',
                'getelementptr double, ptr %elements'
              )
          )
        : []),
      ...nativeRealRuntime(program, 'llvm'),
    ],
    'llvm'
  ).replace(/\n+$/, '\n');
}
