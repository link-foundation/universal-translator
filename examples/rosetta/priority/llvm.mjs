// Lower the Python recipe tree to LLVM basic blocks. A typed local has one
// address per activation. Expression results live in single-use SSA registers.
import printing from '../../../data/runtime/native-real-printing.json' with { type: 'json' };
import { readFileSync } from 'node:fs';
import {
  annotation,
  arithmetic,
  hostFunctions,
  id,
  ioArguments,
  ioEffect,
  MachineProcedure,
  machineProgram,
  realBits,
  predicates,
} from './recipe-machine.mjs';
const vector = readFileSync(new URL('./vector.ll', import.meta.url), 'utf8');
function representation(type) {
  switch (type) {
    case 'String[]':
    case 'int[]':
      return 'ptr';
    case 'boolean':
    case 'int':
    case 'String':
      return 'i64';
    case 'void':
      return 'void';
    default:
      throw new Error(`Unsupported LLVM type ${type}`);
  }
}
function constant(name, text) {
  const bytes = Buffer.from(text);
  const body = [...bytes]
    .map((n) => `\\${n.toString(16).padStart(2, '0')}`)
    .join('');
  return `@${name} = private constant [${bytes.length + 1} x i8] c"${
    body
  }\\00"`;
}
class Procedure extends MachineProcedure {
  emit(instruction) {
    this.lines.push(`  ${instruction}`);
  }
  temp(instruction) {
    const name = `%${this.fresh()}`;
    this.emit(`${name} = ${instruction}`);
    return name;
  }
  jump(label) {
    if (!this.terminated) {
      this.emit(`br label %${label}`);
    }
    this.terminated = true;
  }
  label(label) {
    this.lines.push(`${label}:`);
    this.terminated = false;
  }
  host(name, values, types = values.map(() => 'i64'), result = 'i64') {
    const symbol = `@ut_host_${name}`;
    this.module.imports.add(`declare ${result} ${symbol}(${types.join(', ')})`);
    const call = `call ${result} ${symbol}(${values
      .map((v, i) => `${types[i]} ${v}`)
      .join(', ')})`;
    if (result === 'void') {
      return this.emit(call);
    }
    return this.temp(call);
  }
  literal(text) {
    const { texts } = this.module;
    if (!texts.has(text)) {
      texts.set(text, `text.${texts.size}`);
    }
    return this.host(
      'text_value',
      [`@${texts.get(text)}`, Buffer.byteLength(text)],
      ['ptr', 'i64']
    );
  }
  call(a, term) {
    const args = a.arguments?.[1] ?? [];
    const values = args.map((arg) => this.value(arg));
    const types = args.map((arg) => representation(this.type(arg)));
    const result = representation(this.type(term));
    if (Object.hasOwn(hostFunctions, a.callee[1])) {
      const value = this.host(
        hostFunctions[a.callee[1]],
        values,
        types,
        result
      );
      if (a.callee[1] !== 'random-below') {
        return value;
      }
      // Consume each draw at its original sequence point, even if evaluating
      // another operand emits instructions before the result is used.
      const slot = this.fresh();
      this.slots.set(slot, 'int');
      this.emit(`store i64 ${value}, ptr %${slot}.addr`);
      return this.temp(`load i64, ptr %${slot}.addr`);
    }
    return this.temp(
      `call ${result} @${id(a.callee)}(${values
        .map((v, i) => `${types[i]} ${v}`)
        .join(', ')})`
    );
  }
  asText(term) {
    const v = this.value(term);
    return this.type(term) === 'String' ? v : this.host('show_integer', [v]);
  }
  value(term) {
    const [key, a] = term;
    if (Object.hasOwn(arithmetic, key) && this.type(term) === 'int') {
      return this.temp(
        `${arithmetic[key]} i64 ${this.value(a.left)}, ${this.value(a.right)}`
      );
    }
    switch (key) {
      case 'text':
        return this.literal(a);
      case 'bool':
        return String(Number(a));
      case 'number':
        if (!/^-?\d+$/u.test(a)) {
          throw new Error('Expected integer literal');
        }
        return a;
      case 'name':
        return this.temp(
          `load ${representation(this.type(term))}, ptr %${id(term)}.addr`
        );
      case 'call':
      case 'call-without-arguments':
        return this.call(a, term);
      case 'format-text':
        return this.asText(a.value);
      case 'negate':
        return this.temp(`sub nsw i64 0, ${this.value(a.operand)}`);
      case 'add':
      case 'join':
        if (this.type(term) !== 'String') {
          throw new Error('Expected text join');
        }
        return this.host('join_text', [
          this.asText(a.left),
          this.asText(a.right),
        ]);
      default:
        return this.collection(term);
    }
  }
  address(items, index) {
    return this.temp(`getelementptr i64, ptr ${items}, i64 ${index}`);
  }
  collection(term) {
    const [key, a] = term;
    if (Object.hasOwn(predicates, key) || ['not', 'and', 'or'].includes(key)) {
      return this.flag(term);
    }
    switch (key) {
      case 'new-array':
      case 'array': {
        this.module.arrays = true;
        const size = a.elements ? a.elements[1].length : this.value(a.length);
        const fill = a.fill ? this.value(a.fill) : 0;
        const items = this.temp(
          `call ptr @new_array(i64 ${size}, i64 ${fill})`
        );
        a.elements?.[1].forEach((item, i) =>
          this.emit(
            `store i64 ${this.value(item)}, ptr ${this.address(items, i)}`
          )
        );
        return items;
      }
      case 'length': {
        const address = this.temp(
          `getelementptr i8, ptr ${this.value(a.array)}, i64 -8`
        );
        return this.temp(`load i64, ptr ${address}`);
      }
      case 'element':
        return this.temp(
          `load i64, ptr ${this.address(
            this.value(a.array),
            this.value(a.index)
          )}`
        );
      case 'process-arguments':
        this.module.argv = true;
        return this.host('process_arguments', [0], ['i64'], 'ptr');
      default: {
        const args = ioArguments(key, a);
        return this.host(
          key.replaceAll('-', '_'),
          args.map((arg) => this.value(arg)),
          args.map((arg) => representation(this.type(arg))),
          this.type(term) === 'void' ? 'i64' : representation(this.type(term))
        );
      }
    }
  }
  flag(term) {
    const address = this.fresh();
    this.slots.set(address, 'int');
    const yes = this.fresh();
    const no = this.fresh();
    const done = this.fresh();
    this.branch(term, yes, no);
    this.label(yes);
    this.emit(`store i64 1, ptr %${address}.addr`);
    this.jump(done);
    this.label(no);
    this.emit(`store i64 0, ptr %${address}.addr`);
    this.jump(done);
    this.label(done);
    return this.temp(`load i64, ptr %${address}.addr`);
  }
  compare(term, yes, no) {
    const [key, a] = term;
    let test;
    if (Object.hasOwn(predicates, key)) {
      let left = this.value(a.left);
      let right = this.value(a.right);
      if (this.type(a.left) === 'String') {
        left = this.host('text_scalar_compare', [left, right]);
        right = 0;
      }
      test = this.temp(`icmp ${predicates[key]} i64 ${left}, ${right}`);
    } else {
      test = this.temp(`icmp ne i64 ${this.value(term)}, 0`);
    }
    this.emit(`br i1 ${test}, label %${yes}, label %${no}`);
  }
  returnValue(term) {
    this.emit(`ret ${representation(this.type(term))} ${this.value(term)}`);
  }
  printReal(value) {
    this.emit(`call void @ut_print_real(double ${realBits(value)})`);
  }
  printWord(term, text) {
    const value = this.value(term);
    if (text) {
      this.host('print_text_value', [value], ['i64'], 'void');
    } else {
      this.emit(`call i32 (ptr, ...) @printf(ptr @integer, i64 ${value})`);
    }
  }
  statement(row) {
    switch (row.kind) {
      case 'assign':
      case 'declare': {
        const variable = id(row.name);
        const type = this.type(row.value);
        this.slots.set(variable, type);
        this.emit(
          `store ${representation(type)} ${this.value(row.value)}, ptr %${
            variable
          }.addr`
        );
        break;
      }
      case 'set-element': {
        const at = this.address(this.value(row.name), this.value(row.index));
        this.emit(`store i64 ${this.value(row.value)}, ptr ${at}`);
        break;
      }
      case 'print':
      case 'print-line': {
        this.printValue(row.value);
        if (row.kind === 'print-line') {
          this.emit('call i32 (ptr, ...) @printf(ptr @newline)');
        }
        break;
      }
      case 'evaluate':
        if (!ioEffect(row.expression[0])) {
          throw new Error(`Unsupported LLVM effect ${row.expression[0]}`);
        }
        this.collection(row.expression);
        break;
      default:
        throw new Error(`Unsupported LLVM statement ${row.kind}`);
    }
  }
  source(fn, params) {
    const result = fn ? this.type(fn.name) : 'int';
    const args = params.map((p) => `${representation(this.type(p))} %${id(p)}`);
    const types = [result, ...this.slots.values()].map(annotation);
    const argv = !fn && this.module.argv;
    if (fn && !this.terminated) {
      throw new Error('Expected LLVM return');
    }
    return [
      `define ${fn ? `${representation(result)} @${id(fn.name)}` : 'i32 @main'}(${argv ? 'i32 %argc, ptr %argv' : args.join(', ')}) {`,
      'entry:',
      ...(types.some((t) => t !== '_')
        ? [`  ; @types ${types.join(' ')}`]
        : []),
      ...Array.from(
        this.slots,
        ([name, type]) => `  %${name}.addr = alloca ${representation(type)}`
      ),
      ...params.map((p, i) => `  store ${args[i]}, ptr %${id(p)}.addr`),
      ...(argv ? ['  call void @ut_host_start(i32 %argc, ptr %argv)'] : []),
      ...this.lines,
      ...(!fn ? ['  ret i32 0'] : []),
      '}',
    ].join('\n');
  }
}
export function llvmSource(rows) {
  const { module, functions } = machineProgram(rows, Procedure);
  return [
    'declare i32 @printf(ptr, ...)',
    ...(module.argv ? ['declare void @ut_host_start(i32, ptr)'] : []),
    ...module.imports,
    constant('integer', '%lld'),
    constant('newline', '\n'),
    ...Array.from(module.texts, ([text, name]) => constant(name, text)),
    ...functions,
    ...(module.arrays ? [vector] : []),
    ...(module.realOutput ? [printing.llvm] : []),
    '',
  ].join('\n');
}
