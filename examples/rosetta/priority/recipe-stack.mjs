// Shared stack evaluation for AArch64 and System V x86-64 fixtures.
// Keep stack effects and control flow independent of assembler syntax.
import {
  annotation,
  arithmetic,
  floating,
  hostFunctions,
  id,
  ioArguments,
  ioEffect,
  MachineProcedure,
  predicates,
} from './recipe-machine.mjs';
export const inverse = {
  eq: 'ne',
  ne: 'eq',
  lt: 'ge',
  le: 'gt',
  gt: 'le',
  ge: 'lt',
};
export function marker(t) {
  if (t === 'double' || t === 'double[]') {
    return t === 'double' ? 'real' : 'array<real>';
  }
  if (!['int', 'boolean', 'String', 'int[]', 'String[]'].includes(t)) {
    throw new Error(`Unsupported assembly type ${t}`);
  }
  return t === 'int[]' ? 'array' : annotation(t);
}

export class StackProcedure extends MachineProcedure {
  constructor(module, params, name) {
    super(module, params);
    this.name = name;
  }
  emit(...instructions) {
    this.lines.push(...instructions);
  }
  jump(label) {
    if (!this.terminated) {
      this.emit({ target: label });
    }
    this.terminated = true;
  }
  label(label) {
    this.emit({ label });
    this.terminated = false;
  }
  compare(term, yes, no) {
    const [key, a] = term;
    if (Object.hasOwn(predicates, key)) {
      this.value(a.left);
      this.value(a.right);
      if (this.realPair(a)) {
        return this.emit({ real: predicates[key].replace(/^s/u, ''), yes, no });
      }
      if (this.type(a.left) === 'String') {
        this.invoke('ut_host_text_scalar_compare', 2);
        this.integer(0);
      }
    } else {
      this.value(term);
      this.integer(0);
    }
    const condition = (predicates[key] ?? 'ne').replace(/^s/u, '');
    this.comparison(condition, yes, no);
  }
  labelDefinition(name) {
    return `${this.target(name)}:`;
  }
  // A basic block falls through to the next block. Suppress its redundant
  // jump and emit a label only when some other edge names that block.
  layout(frame) {
    const targets = new Set();
    const resolved = this.lines.map((op, i) => {
      const next = this.lines[i + 1]?.label;
      if (op.target) {
        if (op.target === next) {
          return [];
        }
        targets.add(op.target);
        return [this.jumpTo(op.target)];
      }
      if (op.condition || op.real) {
        if (next !== op.yes && next !== op.no) {
          throw new Error('Missing branch successor');
        }
        const target = next === op.yes ? op.no : op.yes;
        if (op.real) {
          targets.add(target);
          return this.realBranch(target, op.real, target === op.yes);
        }
        const code = next === op.yes ? inverse[op.condition] : op.condition;
        targets.add(target);
        return [this.jumpTo(target, code)];
      }
      if (op.done) {
        return this.epilogue(frame);
      }
      return [op];
    });
    return resolved
      .flat()
      .flatMap((op) =>
        op.label
          ? targets.has(op.label)
            ? [this.labelDefinition(op.label)]
            : []
          : [op]
      );
  }
  integer(value) {
    if (!/^-?\d+$/u.test(String(value))) {
      throw new Error('Expected integer literal');
    }
    this.literal(value);
  }
  text(text) {
    const { texts } = this.module;
    if (!texts.has(text)) {
      texts.set(text, `text_${texts.size}`);
    }
    const symbol = texts.get(text);
    this.stringValue(symbol, Buffer.byteLength(text));
  }
  asText(term) {
    this.value(term);
    if (this.type(term) !== 'String') {
      this.invoke('ut_host_show_integer', 1);
    }
  }
  call(a) {
    const args = a.arguments?.[1] ?? [];
    args.forEach((t) => this.value(t));
    const op = Object.hasOwn(hostFunctions, a.callee[1])
      ? hostFunctions[a.callee[1]]
      : null;
    this.invoke(op ? `ut_host_${op}` : id(a.callee), args.length);
  }
  value(term) {
    const [key, a] = term;
    if (
      Object.hasOwn(floating, key) &&
      this.type(term) === 'double' &&
      this.realPair(a)
    ) {
      this.value(a.left);
      this.value(a.right);
      return this.realArithmetic(floating[key]);
    }
    if (Object.hasOwn(arithmetic, key) && this.type(term) === 'int') {
      this.value(a.left);
      this.value(a.right);
      return this.arithmetic(key, arithmetic[key]);
    }
    return this.scalar(term);
  }
  scalar(term) {
    const [key, a] = term;
    switch (key) {
      case 'name':
        return this.load(id(term));
      case 'bool':
        return this.integer(Number(a));
      case 'number':
        return this.type(term) === 'double'
          ? this.realLiteral(Number(a))
          : this.integer(a);
      case 'text':
        return this.text(a);
      case 'format-text':
        return this.asText(a.value);
      case 'call':
      case 'call-without-arguments':
        return this.call(a);
      case 'negate':
        this.value(a.operand);
        return this.type(term) === 'double' ? this.realNegate() : this.negate();
      case 'add':
      case 'join':
        if (this.type(term) !== 'String') {
          throw new Error('Expected text join');
        }
        this.asText(a.left);
        this.asText(a.right);
        return this.invoke('ut_host_join_text', 2);
      default:
        return this.collection(term);
    }
  }
  allocate() {
    return this.invoke('new_array', 2);
  }
  initialElement(term) {
    if (this.type(term) === 'double[]') {
      return this.realLiteral(0);
    }
    this.integer(0);
  }
  collection(term) {
    const [key, a] = term;
    if (Object.hasOwn(predicates, key) || ['not', 'and', 'or'].includes(key)) {
      return this.flag(term);
    }
    switch (key) {
      case 'array':
        this.integer(a.elements[1].length);
        this.initialElement(term);
        this.allocate(term);
        return a.elements[1].forEach((element, i) => {
          this.duplicate();
          this.integer(i);
          this.storeItem(element);
        });
      case 'new-array':
        this.value(a.length);
        this.value(a.fill);
        return this.allocate(term);
      case 'length':
        this.value(a.array);
        return this.length();
      case 'element':
        this.value(a.array);
        this.value(a.index);
        return this.element(term);
      case 'process-arguments':
        this.module.argv = true;
        this.integer(0);
        return this.invoke('ut_host_process_arguments', 1);
      default: {
        const args = ioArguments(key, a);
        args.forEach((arg) => this.value(arg));
        return this.invoke(`ut_host_${key.replaceAll('-', '_')}`, args.length);
      }
    }
  }
  flag(term) {
    // Materialize the result as an integer local before passing it to a
    // function. Stack joins can reconstruct a boolean at the call site.
    const flag = this.fresh();
    this.slots.set(flag, 'int');
    const yes = this.fresh();
    const no = this.fresh();
    const done = this.fresh();
    this.branch(term, yes, no);
    this.label(yes);
    this.integer(1);
    this.store(flag);
    this.jump(done);
    this.label(no);
    this.integer(0);
    this.store(flag);
    this.label(done);
    this.load(flag);
  }
  storeItem(term) {
    this.value(term);
    this.storeElement();
  }
  returnValue(term) {
    this.value(term);
    this.finish();
  }
  printWord(term, text) {
    this.value(term);
    this.invoke(text ? 'ut_host_print_text_value' : 'print_integer', 1, false);
  }
  statement(row) {
    switch (row.kind) {
      case 'assign':
      case 'declare':
        this.slots.set(id(row.name), this.type(row.value));
        this.value(row.value);
        return this.store(id(row.name));
      case 'set-element':
        this.value(row.name);
        this.value(row.index);
        return this.storeItem(row.value);
      case 'print':
      case 'print-line':
        this.printValue(row.value);
        if (row.kind === 'print-line') {
          this.invoke('print_newline', 0, false);
        }
        return;
      case 'evaluate':
        if (!ioEffect(row.expression[0])) {
          throw new Error('Unsupported assembly effect');
        }
        this.value(row.expression);
        return this.discard();
      default:
        throw new Error(`Unsupported assembly statement ${row.kind}`);
    }
  }
}
