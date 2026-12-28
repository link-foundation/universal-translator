import { streamTextArray } from './recipe-sql-stream.mjs';
import {
  mutableCharacters,
  appendCharacterLookup,
} from './recipe-sql-characters.mjs';
import { branchTest, predicateCalls, splitLoop } from './recipe-sql-guards.mjs';
import {
  appendSlice,
  indexedText,
  lookupAlphabet,
  scalarOutput,
} from './recipe-sql-scalars.mjs';
import { loopResult } from './recipe-sql-returns.mjs';
import {
  textComparison,
  scalarTables,
  testedStrings,
  trackBinding,
  trackAssignment,
  stringPresence,
} from './recipe-sql-operations.mjs';
// SQLite scripts from the controlled recipe tree. Each recursive row performs
// one test, write or output. Calls are specialized at their binding sites.
import { largeArray, packedNumbers } from './recipe-sql-arrays.mjs';
import { symbols } from './recipe-operations.mjs';
import { vectorProjection, vectorWidths } from './recipe-sql-projection.mjs';
import { recipeTree } from './recipe-range.mjs';

const operators = {
  ...symbols,
  equal: '=',
  'not-equal': '<>',
  and: 'AND',
  or: 'OR',
  'integer-divide': '/',
};
function unsupported(kind) {
  throw new Error(`Unsupported SQL recipe: ${kind}`);
}
function scalarTerm(value) {
  if (typeof value !== 'string') {
    unsupported('non-scalar operand');
  }
  return value;
}
function quote(value) {
  if (value.includes('\0')) {
    unsupported('NUL');
  }
  return `'${value.replaceAll("'", "''")}'`;
}
function numeric(value) {
  if (!/^-?\d+(?:\.\d+)?$/u.test(value)) {
    unsupported('number');
  }
  return value;
}

function joinsText(kind, a) {
  return kind === 'add' && (a.right[0] === 'text' || a.left[0] === 'text');
}

function assigns(items = [], key) {
  return items.some(
    (row) =>
      (row.kind === 'assign' && row.name[1] === key) || assigns(row.body, key)
  );
}

function modifiesTable(items = [], key) {
  return items.some(
    (row) => row.name?.[1] === key || modifiesTable(row.body, key)
  );
}

function decreasingLoop(fn) {
  if (
    fn.body.map((item) => item.kind).join(' ') !== 'if declare for return-value'
  ) {
    return false;
  }
  const [base, , loop] = fn.body;
  const name = fn.parameters[1][0][1];
  const [test, compare] = base.condition;
  if (
    test !== 'equal' ||
    compare.left[1] !== name ||
    compare.right[1] !== '0' ||
    base.body[0]?.kind !== 'return-value'
  ) {
    return false;
  }
  const call = loop.body[0]?.value;
  if (
    loop.body.length !== 1 ||
    call?.[0] !== 'call' ||
    call[1].callee[1] !== fn.name[1]
  ) {
    return false;
  }
  const [step, delta] = call[1].arguments[1][0];
  return (
    step === 'subtract' && delta.left[1] === name && delta.right[1] === '1'
  );
}

function numericElements([kind, a]) {
  if (kind === 'new-array' && a.length[0] === 'number' && a.length[1] === '0') {
    return [];
  }
  if (kind === 'array' && a.elements[1].every(([type]) => type === 'number')) {
    return a.elements[1].map(([, n]) => numeric(n));
  }
}

function filledArray(length, fill) {
  // printf always emits a final element, even when zeroblob is empty.
  if (length === '0' || length === 0) {
    return 'json_array()';
  }
  return `printf('[%s%d]', replace(hex(zeroblob(${length} - 1)), '00', printf('%d,', ${fill})), ${fill})`;
}

const codePoints = (text) => Array.from(text, (c) => c.codePointAt(0));

class Flow {
  constructor(functions, tested) {
    this.tested = tested;
    this.functions = functions;
  }
  steps = [];
  textTables = [];
  textBinding(value) {
    const name = `v_word${this.textTables.length}`;
    this.textTables.push({ name, value });
    return `(SELECT value FROM ${name})`;
  }
  columns = [];
  active = new Set();
  strings = new Set();
  words = new Map();
  packedWords = new Map();
  domains = new Map();
  flags = new Map();
  integers = new Set();
  emit(fields) {
    if (this.steps.length >= 128) {
      unsupported('transition count');
    }
    const row = { next: this.steps.length + 1, ...fields };
    this.steps.push(row);
    return row;
  }
  bind(value) {
    if (this.columns.length >= 32) {
      unsupported('column count');
    }
    const key = `v_cell${this.columns.length}`;
    this.columns.push(key);
    this.emit({ key, value });
    return key;
  }
  expression([kind, a], scope) {
    const sub = (term) => this.expression(term, scope);
    // Effectful boolean operands must short-circuit before evaluating a call.
    if ((kind === 'and' || kind === 'or') && a.left[0] === 'call') {
      const key = this.bind(sub(a.left));
      const branch = this.emit({
        test: `(${key} = ${kind === 'and' ? 1 : 0})`,
      });
      this.emit({ key, value: sub(a.right) });
      branch.next = this.steps.length;
      return key;
    }
    if (['call', 'call-without-arguments', 'invoke'].includes(kind)) {
      return this.scalarOperation(a, sub) ?? this.invoke(a, sub);
    }
    if (kind === 'join') {
      return this.join(a, sub);
    }
    if (['array', 'element', 'length', 'new-array'].includes(kind)) {
      return this.vector(kind, a, sub);
    }
    return this.operation(kind, a, scope, sub);
  }
  operation(kind, a, scope, sub) {
    if (
      kind === 'add' &&
      a.left[0] === 'add' &&
      this.textChain([kind, a], scope)
    ) {
      return this.join(a, sub, true);
    }
    if (joinsText(kind, a)) {
      return this.join(a, sub);
    }
    const comparison = textComparison(
      this,
      scope,
      kind,
      a,
      operators[kind],
      sub
    );
    if (comparison) {
      return comparison;
    }
    if (Object.hasOwn(operators, kind) && kind !== 'divide') {
      return `(${scalarTerm(sub(a.left))} ${operators[kind]} ${scalarTerm(sub(a.right))})`;
    }
    return this.atom(kind, a, sub, scope);
  }

  block(items, scope, exits) {
    const term = (v) => this.expression(v, scope);
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const { kind, value } = item;
      if (['declare', 'assign', 'set-element', 'save-result'].includes(kind)) {
        this.write(item, scope, term);
      } else if (kind === 'return-value') {
        if (i !== items.length - 1) {
          unsupported('early return');
        }
        return this.returnValue(value, term);
      } else if (kind === 'print-line') {
        this.output(value, term);
      } else if (kind === 'evaluate') {
        if (term(item.expression) !== undefined) {
          unsupported('ignored value');
        }
      } else if (kind === 'break-loop' && exits) {
        exits.push(this.emit({}));
      } else if (['if', 'while', 'for', 'for-stepped'].includes(kind)) {
        const result = this.control(items, i, scope, exits, term);
        if (result !== undefined) {
          return result;
        }
        if (items[i + 1]?.kind === 'else') {
          i++;
        }
      } else {
        unsupported(kind);
      }
    }
  }
  returnValue(value, term) {
    if (!['equal', 'not-equal', 'and', 'or'].includes(value[0])) {
      return term(value);
    }
    const flag = this.bind('0');
    const branch = this.emit({
      test: branchTest(this, { condition: value }, term),
    });
    this.emit({ key: flag, value: '1' });
    branch.next = this.steps.length;
    return flag;
  }

  // Batch calls with the same signature. A parameter can be an integer,
  // a mutable numeric vector, or an immutable slice of Unicode scalars.
  batchFunction(body, maxCalls) {
    const first = body[0]?.value;
    if (first?.[0] !== 'call' || body.length > maxCalls) {
      return false;
    }
    const name = first[1].callee[1];
    const fn = this.functions.get(name);
    const params = fn?.parameters?.[1];
    if (
      !params?.length ||
      !body.every(
        ({ kind, value }) =>
          kind === 'print-line' &&
          value[0] === 'call' &&
          value[1].callee[1] === name &&
          value[1].arguments[1].length === params.length
      )
    ) {
      return false;
    }
    return fn;
  }

  packedCalls(body, numericBatch = false) {
    const fn = this.batchFunction(body, numericBatch ? 1024 : 64);
    if (!fn) {
      return false;
    }
    const params = fn.parameters[1];
    const projection = vectorProjection(fn.body);
    const scalars =
      projection || numericBatch ? undefined : scalarTables(this, fn.body);
    const literals = scalars ? scalars.literals : new Set();
    if (
      !literals ||
      (scalars &&
        !body.every(({ value }) =>
          value[1].arguments[1].every(
            ([type], i) =>
              ['number', 'text'].includes(type) &&
              type === body[0].value[1].arguments[1][i][0]
          )
        ))
    ) {
      return false;
    }
    const inputs = new Map(
      params.map(([, name], i) => [
        name,
        this.packedInput(
          body.map(({ value }) => value[1].arguments[1][i]),
          Boolean(scalars)
        ),
      ])
    );
    let items = projection?.items ?? fn.body;
    this.tables = new Map();
    for (const text of literals) {
      this.tables.set(text, this.column(codePoints(text)));
    }
    if (scalars) {
      scalars.prepare();
      items = streamTextArray(items, inputs) ?? items;
      this.characters = mutableCharacters(this, items, params, body, quote);
      this.indexed = indexedText(this, items, filledArray);
    }
    const constants = this.batchTables(items, projection, inputs);
    const statements = items.filter((item) => !constants.has(item.name?.[1]));
    this.inputLoop(body.length, (select, index) => {
      const scope = new Map(constants);
      for (const [param, input] of inputs) {
        const value = input.read(select, index);
        scope.set(param, value);
        if (input.numbers && !modifiesTable(items, param)) {
          this.integers.add(value);
          this.domains.set(value, input.numbers);
        }
      }
      const result = this.block(loopResult(statements), scope);
      if (!projection) {
        return result;
      }
      if (result !== undefined) {
        unsupported('projection return');
      }
      this.projectVector(projection, scope, inputs);
    });
    return true;
  }

  column(values) {
    if (values.length > 64) {
      return largeArray(this, values, filledArray);
    }
    if (!values.length) {
      unsupported('packed input size');
    }
    return this.bind(`json_array(${values.join(', ')})`);
  }

  packedInput(terms, text) {
    if (terms.every(([kind]) => kind === 'number')) {
      const numbers = terms.map(([, n]) => Number(numeric(n)));
      if (!numbers.every(Number.isSafeInteger)) {
        unsupported('integer argument');
      }
      return packedNumbers(this, numbers);
    }
    // SQLite can evaluate both arms of a guard. Reserve space for an
    // look-behind on strings and look-ahead on either input type.
    const values = text ? [0] : [],
      lengths = [],
      offsets = [];
    for (const term of terms) {
      const entries = text ? codePoints(term[1]) : numericElements(term);
      if (!entries) {
        unsupported('projection argument');
      }
      lengths.push(entries.length);
      offsets.push(values.length);
      values.push(...entries);
    }
    if (text && values.length < 1024) {
      values.push(0);
    }
    if (!text) {
      values.push(
        ...Array(
          Math.min(Math.max(1, ...lengths), Math.max(0, 1024 - values.length))
        ).fill(0)
      );
    }
    const alphabet = text
      ? new Set(terms.flatMap(([, value]) => Array.from(value)))
      : undefined;
    if (text && lengths.every((n) => n === lengths[0])) {
      const array = this.column(values);
      return {
        lengths,
        read: (_select, index) => ({
          array,
          alphabet,
          offset: `(1 + (${index} * ${lengths[0]}))`,
          length: String(lengths[0]),
        }),
      };
    }
    const array = this.column(values),
      starts = this.column(offsets),
      sizes = this.column(lengths);
    return {
      lengths,
      read: (select) => ({
        array,
        offset: select(starts),
        length: select(sizes),
        mutable: !text,
        alphabet,
      }),
    };
  }

  projectVector(projection, scope, inputs) {
    const widths = projection.widths(inputs);
    if (
      !widths ||
      !widths.every((n) => Number.isInteger(n) && n >= 0 && n <= 1024)
    ) {
      unsupported('projection width');
    }
    const source = scope.get(projection.array);
    if (!source?.array) {
      unsupported('projection array');
    }
    const size = this.expression(projection.size, scope);
    for (const width of new Set(widths)) {
      const branch = this.emit({ test: `(${size} = ${width})` });
      this.projectRows(source, width, projection);
      branch.next = this.steps.length;
    }
  }

  projectRows(source, width, { delimiter, stride }) {
    if (!width) {
      this.emit({ output: "''" });
      return;
    }
    const columns = stride ?? width;
    if (columns > (delimiter ? 16 : 32)) {
      unsupported('projection arity');
    }
    if (width % columns) {
      unsupported('partial projection row');
    }
    for (let start = 0; start < width; start += columns) {
      const parts = [];
      for (let i = 0; i < columns; i++) {
        if (i && delimiter) {
          parts.push(quote(delimiter));
        }
        parts.push(this.element(source, start + i));
      }
      this.emit({
        output: `printf('${'%s'.repeat(parts.length)}', ${parts.join(', ')})`,
      });
    }
  }

  // The reader only allows top-level array allocation. Hoist immutable
  // tables and reserve space for mutable arrays outside the batch loop.
  batchTables(items, projection, inputs) {
    const constants = new Map();
    for (const item of items) {
      if (item.kind !== 'declare') {
        continue;
      }
      const [kind, value] = item.value;
      if (
        kind === 'array' &&
        value.elements[1].every(([type]) =>
          ['number', 'text'].includes(type)
        ) &&
        !modifiesTable(
          items.filter((row) => row !== item),
          item.name[1]
        )
      ) {
        this.write(item, constants, (v) => this.expression(v, constants));
      }
      if (kind === 'new-array' && value.fill[0] === 'number') {
        const sizes =
          vectorWidths(value.length, items, inputs) ??
          (projection ? undefined : [1024]);
        if (
          !sizes ||
          sizes.some((n) => !Number.isInteger(n) || n < 0 || n > 1024)
        ) {
          unsupported('vector workspace');
        }
        this.tables.set(item, this.bind(filledArray(Math.max(1, ...sizes), 0)));
      }
    }
    return constants;
  }

  // Run a single function over scalar or array inputs. Store each array's start
  // and length alongside the concatenated elements, including empty arrays.
  batchCalls(body) {
    if (body.length < 7 || body.length > 64) {
      return false;
    }
    const calls = body.map(
      ({ kind, value }) =>
        kind === 'print-line' && value[0] === 'call' && value[1]
    );
    if (
      !calls.every(
        (call) =>
          call &&
          call.callee[1] === calls[0].callee[1] &&
          call.arguments[1].length === 1
      )
    ) {
      return false;
    }
    const fn = this.functions.get(calls[0].callee[1]);
    const param = fn?.parameters[1][0][1];
    if (
      !param ||
      fn.parameters[1].length !== 1 ||
      modifiesTable(fn.body, param)
    ) {
      return false;
    }
    const inputs = calls.map((call) => call.arguments[1][0]);
    if (
      fn.body[0]?.condition?.[0] === 'call' &&
      inputs.every(([kind]) => kind === 'number')
    ) {
      const values = inputs.map(([, value]) => numeric(value));
      const array = this.bind(`json_array(${values.join(', ')})`);
      this.eachInput(fn, calls.length, (select) => select(array));
      return true;
    }
    return this.arrayInputs(fn, inputs);
  }

  arrayInputs(fn, inputs) {
    const elements = [],
      offsets = [],
      lengths = [];
    for (const input of inputs) {
      const entries = numericElements(input);
      if (!entries) {
        return false;
      }
      offsets.push(elements.length);
      lengths.push(entries.length);
      elements.push(...entries);
    }
    if (!elements.length) {
      return false;
    }
    const column = (values) => this.column(values);
    const array = column(elements),
      starts = column(offsets),
      sizes = column(lengths);
    this.eachInput(fn, inputs.length, (select) => ({
      array,
      offset: select(starts),
      length: select(sizes),
    }));
    return true;
  }

  eachInput(fn, count, binding) {
    this.inputLoop(count, (select) => {
      const scope = new Map([[fn.parameters[1][0][1], binding(select)]]);
      return this.block(fn.body, scope);
    });
  }
  inputLoop(count, run) {
    const index = this.bind('0');
    const start = this.steps.length;
    const branch = this.emit({ test: `(${index} < ${count})` });
    const select = (key) =>
      this.bind(`json_extract(${key}, printf('$[%d]', ${index}))`);
    const output = run(select, index);
    if (this.predicate) {
      const branch = this.emit({ test: `(${scalarTerm(output)} <> 0)` });
      this.emit({ output: '1' });
      const jump = this.emit({});
      branch.next = this.steps.length;
      this.emit({ output: '0' });
      jump.next = this.steps.length;
    } else if (output !== undefined) {
      this.emit({ output });
    }
    this.emit({ key: index, value: `(${index} + 1)`, next: start });
    branch.next = this.steps.length;
  }

  // Keep adjacent batches in source order even if they use different
  // functions. Each call group owns its parameter and workspace columns.
  numericCalls(body) {
    let start = 0;
    while (start < body.length) {
      const name = body[start].value?.[1]?.callee?.[1];
      if (!name) {
        return false;
      }
      let end = start + 1;
      while (end < body.length && body[end].value?.[1]?.callee?.[1] === name) {
        end++;
      }
      if (!this.packedCalls(body.slice(start, end), true)) {
        return false;
      }
      start = end;
    }
    return true;
  }

  inlineCalls(body) {
    try {
      this.block(body, new Map());
    } catch (error) {
      // Many distinct calls can exhaust the column budget when
      // inlined. Pack the inputs and reuse one workspace across calls.
      if (
        !/Unsupported SQL recipe: (column|transition) count/u.test(
          error.message
        )
      ) {
        throw error;
      }
      const batch = new Flow(this.functions, this.tested);
      if (!batch.numericCalls(body)) {
        throw error;
      }
      return render(batch.steps, batch.columns, batch.textTables);
    }
    return render(this.steps, this.columns, this.textTables);
  }

  predicateQuery(body) {
    const calls = predicateCalls(body);
    if (calls) {
      const batch = new Flow(this.functions, this.tested);
      batch.predicate = true;
      if (batch.packedCalls(calls) || batch.packedCalls(calls, true)) {
        return render(batch.steps, batch.columns, batch.textTables);
      }
    }
  }

  query(body) {
    return this.predicateQuery(body) ?? this.valueQuery(body);
  }

  valueQuery(body) {
    if (this.packedCalls(body) || this.batchCalls(body)) {
      return render(this.steps, this.columns, this.textTables);
    }
    const first = body[0]?.value;
    const input = first?.[1]?.arguments?.[1];
    // Consecutive calls over a numeric interval can share a loop and
    // immutable lookup table, without expanding the function per input.
    if (
      body.length > 32 &&
      first?.[0] === 'call' &&
      input.length === 1 &&
      body.every(
        ({ kind, value }, i) =>
          kind === 'print-line' &&
          value[0] === 'call' &&
          value[1].callee[1] === first[1].callee[1] &&
          value[1].arguments[1].length === 1 &&
          value[1].arguments[1][0][0] === 'number' &&
          Number(value[1].arguments[1][0][1]) === Number(input[0][1]) + i
      )
    ) {
      const fn = this.functions.get(first[1].callee[1]);
      const scope = new Map();
      const [table, ...rest] = fn.body;
      if (
        table.kind !== 'declare' ||
        table.value[0] !== 'array' ||
        modifiesTable(rest, table.name[1])
      ) {
        return this.inlineCalls(body);
      }
      this.block([table], scope);
      const key = this.bind(numeric(input[0][1]));
      scope.set(fn.parameters[1][0][1], key);
      const start = this.steps.length;
      const branch = this.emit({
        test: `(${key} < ${Number(input[0][1]) + body.length})`,
      });
      this.emit({ output: this.block(rest, scope) });
      this.emit({ key, value: `(${key} + 1)`, next: start });
      branch.next = this.steps.length;
    } else {
      return this.inlineCalls(body);
    }
    return render(this.steps, this.columns, this.textTables);
  }

  // Specialize only the constant recursion depth. Each level executes
  // its arithmetic and loop at runtime.
  nestedLoop(fn, a, sub) {
    if (!decreasingLoop(fn)) {
      return;
    }
    const [base] = fn.body;
    const [name, ...params] = fn.parameters[1];
    const [level, ...args] = a.arguments[1];
    if (!['number', 'subtract'].includes(level?.[0])) {
      unsupported('recursion argument');
    }
    const depth =
      level[0] === 'subtract'
        ? Number(sub(level[1].left)) - Number(sub(level[1].right))
        : Number(sub(level));
    if (
      !Number.isInteger(depth) ||
      depth < 0 ||
      depth > 8 ||
      params.length !== args.length
    ) {
      unsupported('recursion depth');
    }
    const local = new Map([[name[1], String(depth)]]);
    for (const [index, param] of params.entries()) {
      const value = sub(args[index]);
      local.set(
        param[1],
        args[index][0] === 'number' || depth === 0 ? value : this.bind(value)
      );
    }
    return this.block(depth === 0 ? base.body : fn.body.slice(1), local);
  }
  wordOperation(a, input, sub) {
    const table = sub(input[1].array);
    const key = table.array ?? table;
    const entries = this.words.get(key) ?? unsupported('scalar table');
    if (!this.packedWords.has(key)) {
      this.packedWords.set(key, this.packedInput(entries, true));
    }
    const index = sub(input[1].index);
    const word = this.packedWords
      .get(key)
      .read((column) => this.bind(this.element(column, index)), index);
    if (a.callee[1] === 'scalar-length') {
      return word.length;
    }
    return this.element(word, sub(a.arguments[1][1]));
  }
  scalarOperation(a, sub) {
    const op = a.callee?.[1];
    const input = a.arguments?.[1]?.[0];
    if (
      ['scalar-length', 'scalar-at'].includes(op) &&
      input?.[0] === 'element'
    ) {
      return this.wordOperation(a, input, sub);
    }
    if (this.tables && op === 'scalar-length') {
      return this.vector('length', { array: a.arguments[1][0] }, sub);
    }
    if (this.tables && op === 'scalar-at') {
      const [array, index] = a.arguments[1];
      if (array[0] === 'text') {
        const key = this.tables.get(array[1]) ?? unsupported('scalar literal');
        return `json_extract(${key}, printf('$[%d]', ${sub(index)}))`;
      }
      const source = sub(array);
      if (!source?.array) {
        unsupported('scalar source');
      }
      return this.element(source, sub(index));
    }
  }
  argument(fn, name, arg) {
    if (arg.startsWith?.("'")) {
      return this.textBinding(arg);
    }
    if (
      typeof arg === 'object' ||
      (arg.startsWith('v_') && !assigns(fn.body, name))
    ) {
      return arg;
    }
    return this.bind(arg);
  }
  invoke(a, sub) {
    const fn = a.target ? sub(a.target) : this.functions.get(a.callee[1]);
    if (!fn || this.active.has(fn)) {
      unsupported('call');
    }
    const loop = this.nestedLoop(fn, a, sub);
    if (loop !== undefined) {
      return loop;
    }
    const args = (a.arguments?.[1] ?? []).map(sub);
    const local = new Map();
    const params = fn.parameters?.[1] ?? [];
    if (args.length !== params.length) {
      unsupported('argument count');
    }
    for (const [i, param] of params.entries()) {
      const arg = args[i];
      local.set(param[1], this.argument(fn, param[1], arg));
    }
    this.active.add(fn);
    const result = this.block(loopResult(fn.body), local);
    this.active.delete(fn);
    return result;
  }

  element(source, index) {
    const offset = source.offset ? `(${source.offset} + ${index})` : index;
    return `json_extract(${source.array ?? source}, printf('$[%d]', ${offset}))`;
  }

  vectorLength(source) {
    if (source.array) {
      return source.length ?? `json_array_length(${source.array})`;
    }
    return `json_array_length(${source})`;
  }
  vector(kind, a, sub) {
    if (kind === 'array') {
      const values = a.elements[1].map(sub).map(scalarTerm);
      if (values.length > 64 && values.every((v) => /^-?\d+$/u.test(v))) {
        return { array: largeArray(this, values, filledArray) };
      }
      if (values.length > 64) {
        unsupported('large array');
      }
      if (values.every((v) => /^-?\d+$/u.test(v))) {
        return `json_array(${values.join(', ')})`;
      }
      if (a.elements[1].every(([type]) => type === 'text')) {
        const key = this.column(values);
        this.words.set(key, a.elements[1]);
        return { array: key };
      }
      if (values.some((v) => v.startsWith("'"))) {
        unsupported('text array');
      }
      const key = this.bind(`json_array(${values.map(() => '0').join(', ')})`);
      for (const [i, v] of values.entries()) {
        this.emit({
          key,
          value: `json_set(${key}, printf('$[%d]', ${i}), ${v})`,
        });
      }
      return { array: key };
    }
    if (kind === 'length') {
      return this.vectorLength(sub(a.array));
    }
    if (kind === 'element') {
      return this.element(sub(a.array), sub(a.index));
    }
    if (kind === 'new-array') {
      const fill = sub(a.fill);
      return filledArray(sub(a.length), fill);
    }
  }

  textChain([kind, a], scope) {
    if (kind === 'add') {
      return this.textChain(a.left, scope) && this.textChain(a.right, scope);
    }
    return (
      kind === 'text' || (kind === 'name' && this.strings.has(scope.get(a)))
    );
  }
  join(a, sub, textChain = false) {
    const parts = [];
    const flatten = (term) => {
      if (term[0] === 'join' || (textChain && term[0] === 'add')) {
        flatten(term[1].left);
        flatten(term[1].right);
      } else {
        parts.push(scalarTerm(scalarOutput(this, sub(term), quote)));
      }
    };
    flatten(['join', a]);
    if (parts.every((v) => v.startsWith("'") || v.startsWith('(SELECT'))) {
      return parts.join(' || ');
    }
    return `printf('${'%s'.repeat(parts.length)}', ${parts.join(', ')})`;
  }

  atom(kind, a, sub, scope) {
    if (kind === 'name' || kind === 'literal-name') {
      return scope.get(a) ?? unsupported('binding');
    }
    if (kind === 'number') {
      return numeric(a);
    }

    if (kind === 'bool') {
      return a ? '1' : '0';
    }
    if (kind === 'not') {
      return `(1 - ${sub(a.operand)})`;
    }
    if (kind === 'text') {
      return quote(a);
    }
    if (kind === 'negate') {
      return `(-${sub(a.operand)})`;
    }
    if (kind === 'function-reference') {
      return this.functions.get(a.name[1]) ?? unsupported('callback');
    }
    return unsupported(kind);
  }

  arrayWrite(target, index, value) {
    if (target.offset && !target.mutable) {
      unsupported('write to input slice');
    }
    const key = target.array ?? target;
    const pos = target.offset ? `(${target.offset} + ${index})` : index;
    this.emit({
      key,
      value: `json_set(${key}, printf('$[%d]', ${pos}), ${value})`,
    });
  }
  resetArray(item, term) {
    const key = this.tables.get(item);
    const length = this.bind(term(item.value[1].length));
    const counter = this.bind('0');
    const start = this.steps.length;
    const branch = this.emit({ test: `(${counter} < ${length})` });
    this.emit({
      key,
      value: `json_set(${key}, printf('$[%d]', ${counter}), ${term(item.value[1].fill)})`,
    });
    this.emit({ key: counter, value: `(${counter} + 1)`, next: start });
    branch.next = this.steps.length;
    return { array: key, length };
  }
  vectorBinding(item, scope, term) {
    const { name } = item;
    if (this.indexed?.has(item)) {
      const source = this.indexed.get(item);
      scope.set(
        name[1],
        source.mutable ? { ...source, length: this.bind('0') } : source
      );
      return true;
    }
    if (this.helperArrays?.has(item)) {
      const { array, values } = this.helperArrays.get(item);
      values.forEach((n, i) => this.arrayWrite(array, String(i), n));
      scope.set(name[1], array);
      return true;
    }
    if (this.tables?.has(item)) {
      scope.set(name[1], this.resetArray(item, term));
      return true;
    }
  }
  writeCharacter(item, scope, term) {
    const chars = this.characters?.bindings.get(item);
    if (!chars) {
      return false;
    }
    const { name, value } = item;
    const code =
      value[0] === 'text' ? String(value[1].codePointAt(0)) : term(value);
    if (item.kind === 'declare') {
      const key = this.bind(code);
      scope.set(name[1], key);
      this.scalars.set(key, chars);
      this.characters.keys.add(key);
    } else {
      const key = term(name);
      if (!this.characters.keys.has(key)) {
        unsupported('character assignment');
      }
      this.emit({ key, value: code });
    }
    return true;
  }
  declare(item, scope, term) {
    const { name, value } = item;
    if (this.vectorBinding(item, scope, term)) {
      return;
    }
    const initial = term(value);
    scope.set(
      name[1],
      initial.startsWith?.('(SELECT')
        ? initial
        : (initial.array ??
            (initial.startsWith("'") && name[0] === 'literal-name'
              ? this.textBinding(initial)
              : this.bind(initial)))
    );
    trackBinding(this, name[1], scope, value);
    if (this.scalars && value[1]?.callee?.[1] === 'scalar-at') {
      this.scalars.set(scope.get(name[1]), this.alphabet(value, term));
    }
  }

  alphabet([kind, arg], term) {
    if (kind === 'name') {
      return this.scalars?.get(term([kind, arg]));
    }
    if (kind === 'call' && arg.callee[1] === 'scalar-at') {
      const source = arg.arguments[1][0];
      return source[0] === 'text'
        ? new Set(source[1])
        : lookupAlphabet(term(source), arg.arguments[1][1], term, this.domains);
    }
  }

  // Packed strings contain code points. Decode an appended scalar with
  // literal branches over the input alphabet, preserving Unicode output.
  append(key, value, term) {
    if (!this.strings.has(key) || value[0] !== 'add') {
      return false;
    }
    const { left, right } = value[1];
    if (left[0] !== 'name' || term(left) !== key) {
      return false;
    }
    if (
      right[0] === 'element' ||
      (right[0] === 'name' && this.strings.has(term(right)))
    ) {
      this.emit({ key, value: this.join(value[1], term) });
      return true;
    }
    if (right[1]?.callee?.[1] === 'scalar-slice') {
      appendSlice(this, key, right, term);
      return true;
    }
    if (right[0] === 'name' && this.characters?.keys.has(term(right))) {
      appendCharacterLookup(this, key, term(right));
      return true;
    }
    const alphabet = this.alphabet(right, term);
    if (!alphabet) {
      return false;
    }
    this.appendCharacter(key, term(right), alphabet);
    return true;
  }

  appendCharacter(key, scalar, alphabet) {
    for (const ch of alphabet) {
      this.emit({
        test: `(${scalar} = ${ch.codePointAt(0)})`,
        next: this.steps.length + 2,
      });
      this.emit({ key, value: `printf('%s%s', ${key}, ${quote(ch)})` });
    }
  }

  appendScalar(key, value, term) {
    const { left, right } = value[1];
    if (value[0] !== 'add' || left[0] !== 'name' || term(left) !== key) {
      unsupported('scalar assignment');
    }
    const alphabet = this.alphabet(right, term) ?? unsupported('scalar append');
    for (const ch of alphabet) {
      key.alphabet.add(ch);
    }
    this.arrayWrite(key, key.length, term(right));
    this.emit({ key: key.length, value: `(${key.length} + 1)` });
  }
  write(item, scope, term) {
    if (this.writeCharacter(item, scope, term)) {
      return;
    }
    const { kind, name, value } = item;
    if (kind === 'declare') {
      this.declare(item, scope, term);
    } else if (kind === 'save-result') {
      this.emit({
        key: term(name),
        value: this.returnTerm(this.returnValue(value, term)),
      });
    } else if (kind === 'assign') {
      const key = term(name);
      if (key.mutable && key.alphabet) {
        this.appendScalar(key, value, term);
        return;
      }
      if (key.startsWith?.('(SELECT')) {
        const next = term(value);
        if (!next.includes(' || ')) {
          unsupported('text assignment');
        }
        scope.set(name[1], next);
        return;
      }
      if (!scalarTerm(key).startsWith('v_')) {
        unsupported('text assignment');
      }
      trackAssignment(this, key, value, scope);
      if (this.flags.has(key)) {
        this.emit({
          key: this.flags.get(key).key,
          value:
            stringPresence(value, scope, this, key) ??
            unsupported('string assignment'),
        });
      }
      if (!this.append(key, value, term)) {
        this.emit({ key, value: term(value) });
      }
    } else if (kind === 'set-element') {
      this.arrayWrite(term(name), term(item.index), term(value));
    }
  }

  steppedRange(item, local, term) {
    const { variable } = item;
    // Capture both bounds before entering the loop. A zero or unproven
    // stride cannot safely determine a direction for this recursive query.
    const step = item.step[0] === 'number' && Number(numeric(item.step[1]));
    if (!Number.isSafeInteger(step) || !step) {
      unsupported('range step');
    }
    if (assigns(item.body, variable[1])) {
      unsupported('range counter assignment');
    }
    const counter = this.bind(term(item.start));
    const end =
      item.end[0] === 'number' ? term(item.end) : this.bind(term(item.end));
    this.integers.add(counter);
    local.set(variable[1], counter);
    const test = `(${counter} ${step > 0 ? '<' : '>'} ${end})`;
    const update = {
      key: counter,
      value: `(${counter} ${step > 0 ? '+' : '-'} ${Math.abs(step)})`,
    };
    return { test, update };
  }

  guard(item, scope, exits, term) {
    const { kind, variable } = item;
    const local = new Map(scope);
    const loop = kind !== 'if';
    const breaks = loop ? [] : exits;
    let counter, test;
    if (kind === 'for-stepped') {
      return { local, loop, breaks, ...this.steppedRange(item, local, term) };
    }
    if (kind === 'for') {
      if (
        item.step ||
        item.last?.[0] !== 'subtract' ||
        term(item.last[1].right) !== '1'
      ) {
        unsupported('range');
      }
      const start = term(item.start);
      const upper = item.last[1].left;
      const end = upper[0] === 'element' ? this.bind(term(upper)) : term(upper);
      counter = this.bind(start);
      this.integers.add(counter);
      local.set(variable[1], counter);
      test = `(${counter} < ${end})`;
    } else {
      const before = this.steps.length;
      test = branchTest(this, item, term);
      if (loop && this.steps.length !== before) {
        unsupported('while call');
      }
    }
    return { local, loop, breaks, counter, test };
  }

  control(items, i, scope, exits, term) {
    const item = splitLoop(items[i]);
    const { kind } = item;
    const { local, loop, breaks, counter, test, update } = this.guard(
      item,
      scope,
      exits,
      term
    );
    const start = this.steps.length;
    const alternative = items[i + 1]?.kind === 'else';
    const returns =
      kind === 'if' && item.body.some((s) => s.kind === 'return-value');
    const result = returns ? this.bind('0') : undefined;
    const initializer = this.steps.at(-1);
    const branch = this.emit({ test });
    const yes = this.block(item.body, local, breaks);
    if (loop) {
      if (yes !== undefined) {
        unsupported('loop return');
      }
      // A separate jump preserves an explicit update in a while loop.
      if (update) {
        this.emit(update);
      }
      this.emit(
        counter
          ? { next: start, key: counter, value: `(${counter} + 1)` }
          : { next: start }
      );
      for (const exit of breaks) {
        exit.next = this.steps.length;
      }
    } else if (alternative || returns) {
      const tail = alternative ? items[i + 1].body : items.slice(i + 1);
      const trailing = alternative && i + 2 !== items.length;
      return this.alternative({
        result,
        initializer,
        yes,
        branch,
        tail,
        scope,
        breaks,
        trailing,
      });
    } else if (yes !== undefined) {
      unsupported('early return');
    }
    branch.next = this.steps.length;
  }
  // When a branch returns early, the remainder of the function forms
  // its false arm. Both arms must initialize the same result column.
  alternative({
    result,
    initializer,
    yes,
    branch,
    tail,
    scope,
    breaks,
    trailing,
  }) {
    if (result) {
      if (
        this.strings.has(yes) ||
        yes?.startsWith?.("'") ||
        yes?.startsWith?.('printf(')
      ) {
        initializer.value = "''";
        this.strings.add(result);
      }
      this.emit({ key: result, value: this.returnTerm(yes) });
    }
    const jump = this.emit({});
    branch.next = this.steps.length;

    const no = this.block(tail, new Map(scope), breaks);
    if (result) {
      if (no === undefined || trailing) {
        unsupported('conditional return');
      }
      this.emit({ key: result, value: this.returnTerm(no) });
      jump.next = this.steps.length;
      return result;
    }
    if (yes !== undefined || no !== undefined) {
      unsupported('early return');
    }
    jump.next = this.steps.length;
    return;
  }
  returnTerm(value) {
    // Preserve text storage on both return paths, including a bare name.
    return this.strings.has(value) ? `printf('%s', ${value})` : value;
  }
  output(value, term) {
    if (value[0] === 'number' && value[1].includes('.')) {
      const scaled = Number(numeric(value[1])) * 16;
      if (!Number.isSafeInteger(scaled)) {
        unsupported('fixed point');
      }
      const key = this.bind(String(scaled));
      this.emit({ output: `printf('%.14g', (${key} / 16.0))` });
    } else {
      this.emit({ output: term(value) });
    }
  }
}
function render(steps, columns, textTables) {
  for (const row of steps) {
    for (const field of ['key', 'test', 'value', 'output']) {
      if (field in row) {
        scalarTerm(row[field]);
      }
    }
  }
  if (!steps.some((row) => row.output)) {
    unsupported('no output');
  }
  if (textTables.length) {
    if (!steps.every((row) => row.output?.includes(' || '))) {
      unsupported('text projection');
    }
    return [
      'SAVEPOINT ut_script;',
      ...textTables.map(
        ({ name, value }) =>
          `CREATE TEMP TABLE ${name} AS SELECT ${value} AS value;`
      ),
      ...steps.map((row) => `SELECT ${row.output};`),
      ...textTables.map(({ name }) => `DROP TABLE ${name};`),
      'RELEASE ut_script;',
    ].join('\n');
  }
  if (!columns.length && steps.some((row) => row.output?.includes(' || '))) {
    unsupported('literal concatenation');
  }
  if (!columns.length && steps.every((row) => row.output)) {
    return steps.map((row) => `SELECT ${row.output};`).join('\n');
  }
  const lines = [
    `WITH RECURSIVE ut_run(${['ut_tick', 'ut_pc', 'ut_row', ...columns].join(', ')}) AS (`,
    `  VALUES (0, 0, NULL${', 0'.repeat(columns.length)})`,
  ];
  for (const [i, row] of steps.entries()) {
    const next = row.test
      ? `CASE WHEN ${row.test} THEN ${i + 1} ELSE ${row.next} END`
      : row.next;
    const state = columns.map((key) => (key === row.key ? row.value : key));
    lines.push(
      '  UNION ALL',
      `  SELECT ut_tick + 1, ${[next, row.output ?? 'NULL', ...state].join(', ')}`,
      `  FROM ut_run WHERE ut_pc = ${i}`
    );
  }
  return [
    ...lines,
    ')',
    'SELECT ut_row FROM ut_run WHERE ut_row IS NOT NULL ORDER BY ut_tick;',
  ].join('\n');
}

export function sqlSource(rows) {
  const functions = new Map();
  const main = [];
  for (const item of recipeTree(rows)) {
    if (['function', 'function-without-parameters'].includes(item.kind)) {
      functions.set(item.name[1], item);
    } else {
      main.push(item);
    }
  }

  return (
    literalWrites(main) ??
    fileCopy(main) ??
    argumentsQuery(main) ??
    `${new Flow(functions, testedStrings(rows)).query(main)}\n`
  );
}

// SQLite's shell normally terminates every result row with a newline.
// Restore its row separator immediately after each unterminated write.
function literalWrites(main) {
  if (!main.some(({ kind }) => kind === 'print')) {
    return;
  }
  const lines = [];
  for (const { kind, value } of main) {
    if (!['print', 'print-line'].includes(kind) || value?.[0] !== 'text') {
      return;
    }
    const literal = quote(value[1]);
    if (kind === 'print') {
      lines.push(
        '.separator "|" ""',
        `SELECT ${literal};`,
        '.separator "|" "\\n"'
      );
    } else {
      lines.push(`SELECT ${literal};`);
    }
  }
  return `${lines.join('\n')}\n`;
}

function fileCopy(main) {
  const [read, write] = main;
  if (
    main.length === 2 &&
    read.kind === 'declare' &&
    write.kind === 'evaluate' &&
    write.expression[1].contents?.[1] === read.name[1] &&
    read.value[1].path?.[0] === 'text' &&
    write.expression[1].path?.[0] === 'text'
  ) {
    const src = quote(read.value[1].path[1]);
    const dest = quote(write.expression[1].path[1]);
    if (
      read.value[0] === 'read-file-bytes' &&
      write.expression[0] === 'write-file-bytes'
    ) {
      return `CREATE TEMP TABLE ut_io(status INTEGER NOT NULL);
CREATE TEMP TABLE v_data(value BLOB NOT NULL);
INSERT INTO v_data VALUES(readfile(${src}));
INSERT INTO ut_io VALUES(writefile(${dest}, (SELECT value FROM v_data)));
`;
    }
    if (read.value[0] === 'read-file' && write.expression[0] === 'write-file') {
      return `SAVEPOINT ut_script;
CREATE TEMP TABLE file_data(value TEXT NOT NULL, status INTEGER NOT NULL DEFAULT 0); INSERT INTO file_data (value) VALUES (CAST(readfile(${src}) AS TEXT)); UPDATE file_data SET status = writefile(${dest}, value);
DROP TABLE file_data;
RELEASE ut_script;
`;
    }
  }
}
function argumentsQuery(main) {
  const [read, write] = main;
  if (
    main.length === 2 &&
    read.value?.[0] === 'process-arguments' &&
    read.value[1].includeProgram[1] === false &&
    write.kind === 'for' &&
    write.start[1] === '0' &&
    write.last[0] === 'subtract' &&
    write.last[1].right[1] === '1' &&
    write.last[1].left[0] === 'length' &&
    write.last[1].left[1].array[1] === read.name[1]
  ) {
    return printArguments(read, write);
  }
}
function printArguments(read, write) {
  const [item, output] = write.body;
  if (
    write.body.length === 2 &&
    item.kind === 'declare' &&
    item.value[0] === 'element' &&
    item.value[1].array[1] === read.name[1] &&
    item.value[1].index[1] === write.variable[1] &&
    output.kind === 'print-line' &&
    output.value[1] === item.name[1]
  ) {
    return "SELECT value FROM json_each(coalesce(:ut_arguments, '[]')) ORDER BY key;\n";
  }
}
