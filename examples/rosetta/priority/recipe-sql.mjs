import {
  operators,
  joinsText,
  decreasingLoop,
  numericElements,
  codePoints,
  hasFragment,
  batchFunction,
  forwardedCall,
} from './recipe-sql-terms.mjs';
import {
  directScript,
  filledArray,
  numeric,
  quote,
  render,
  scalarTerm,
  unsupported,
} from './recipe-sql-render.mjs';
import { textRecursion } from './recipe-sql-recursion.mjs';
import {
  assigns,
  compactRead,
  verbatimInput,
  onlyWordReads,
  planQuery,
  sharedTable,
  wordInput,
  wordLists,
  packedWords,
} from './recipe-sql-compact.mjs';
import { sequenceCalls } from './recipe-sql-sequences.mjs';
import { prefixCalls } from './recipe-sql-prefixes.mjs';
import { streamTextArray } from './recipe-sql-stream.mjs';
import {
  mutableCharacters,
  characterTables,
  appendCharacterLookup,
  appendedState,
} from './recipe-sql-characters.mjs';
import {
  branchTest,
  nestedTest,
  modifiesTable,
  emptyTest,
  predicateCalls,
  splitLoop,
} from './recipe-sql-guards.mjs';
import {
  appendSlice,
  appendView,
  sliceView,
  indexedText,
  lookupAlphabet,
  scalarOutput,
  scalarSuffix,
} from './recipe-sql-scalars.mjs';
import { expandRadixParser } from './recipe-proof-radix.mjs';
import { formatRadix } from './recipe-sql-radix.mjs';
import { loopResult } from './recipe-sql-returns.mjs';
import {
  textComparison,
  textElements,
  scalarTables,
  testedStrings,
  trackBinding,
  literalScalarPair,
  trackAssignment,
  stringPresence,
} from './recipe-sql-operations.mjs';
// SQLite scripts from the controlled recipe tree. Each recursive row performs
// one test, write or output. Calls are specialized at their binding sites.
import {
  largeArray,
  packedNumbers,
  packedVectors,
  resetArray,
  vectorSlices,
} from './recipe-sql-arrays.mjs';
import { reserveSqlAppends } from './recipe-sql-appends.mjs';
import { vectorProjection, vectorWidths } from './recipe-sql-projection.mjs';
import { lowerCallbacks } from './recipe-callbacks.mjs';
import { literalScript, literalTail } from './recipe-sql-lines.mjs';
import { recipeTree } from './recipe-range.mjs';

class Flow {
  constructor(functions, tested, columnLimit = 32) {
    this.columnLimit = columnLimit;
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
  immutableWords = new Map();
  packedWords = new Map();
  domains = new Map();
  flags = new Map();
  lengths = new Map();
  integers = new Set();
  emit(fields) {
    if (process.env.UT_SQL_TRACE === 'steps' && this.compact) {
      console.error(this.steps.length, JSON.stringify(fields).slice(0, 146));
    }
    if (this.steps.length >= 128) {
      unsupported('transition count');
    }
    const row = { next: this.steps.length + 1, ...fields };
    this.steps.push(row);
    return row;
  }
  bind(value) {
    if (this.columns.length >= this.columnLimit) {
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
    if (
      [
        'call',
        'call-without-arguments',
        'invoke',
        'invoke-without-arguments',
      ].includes(kind)
    ) {
      return this.scalarOperation(a, sub) ?? this.invoke(a, sub);
    }
    if (kind === 'format-text') {
      const value = scalarTerm(scalarOutput(this, sub(a.value), quote));
      return `printf('%s', ${value})`;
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
    if (kind === 'add' && literalScalarPair(a)) {
      // scalar-at normally yields a packed integer. In a text sum read
      // Unicode characters directly, without adding their code points.
      return this.join(a, ([, call]) => {
        const [[, text], index] = call.arguments[1];
        const values = Array.from(text, (ch) => ['text', ch]);
        const table = sub(['array', { elements: ['items', values] }]);
        return this.element(table, sub(index));
      });
    }
    if (
      kind === 'add' &&
      (a.left[0] === 'add' || a.left[0] === 'element') &&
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
      const left = scalarTerm(sub(a.left));
      const right = scalarTerm(sub(a.right));
      // Inlining a helper can reveal a text result column. Reuse the
      // evaluated operands so an effectful call is emitted only once.
      if (kind === 'add' && this.strings.has(left) && this.strings.has(right)) {
        return `printf('%s%s', ${left}, ${right})`;
      }
      return `(${left} ${operators[kind]} ${right})`;
    }
    return this.atom(kind, a, sub, scope);
  }

  writeOutput(kind, value, term) {
    if (kind === 'print' && this.line) {
      this.emit({
        key: this.line,
        value: `printf('%s%s', ${this.line}, ${term(value)})`,
      });
    } else if (kind === 'print-line' && !this.line) {
      this.output(value, term);
    } else {
      unsupported(kind);
    }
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
        return this.returnValue(value, term, scope);
      } else if (kind === 'print' || kind === 'print-line') {
        this.writeOutput(kind, value, term);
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
  returnValue(value, term, scope) {
    if (value[0] === 'element' && textElements(this, scope, value[1].array)) {
      return `printf('%s', ${term(value)})`;
    }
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

  batchFunction(body, maxCalls) {
    return batchFunction(this.functions, body, maxCalls);
  }

  packedCalls(body, numericBatch = false) {
    const fn = this.batchFunction(body, numericBatch ? 1024 : 64);
    if (!fn) {
      return false;
    }
    return (
      textRecursion(this, fn, body) || this.packInputs(fn, body, numericBatch)
    );
  }

  packInputs(fn, body, numericBatch) {
    const params = fn.parameters[1];
    const projection = vectorProjection(fn.body);
    const scalars =
      projection || numericBatch ? undefined : scalarTables(this, fn.body);
    const literals = scalars ? scalars.literals : new Set();
    const argumentsByParam = params.map((_, i) =>
      body.map(({ value }) => value[1].arguments[1][i])
    );
    const shared = params.map(
      ([, name], i) =>
        (scalars && sharedTable(fn.body, name, argumentsByParam[i], 'text')) ||
        (this.compact &&
          sharedTable(fn.body, name, argumentsByParam[i], 'number'))
    );
    const lists = params.map(([, name], i) =>
      scalars && !shared[i]
        ? wordLists(fn.body, name, argumentsByParam[i])
        : undefined
    );
    if (
      !literals ||
      (scalars &&
        !body.every(({ value }) =>
          value[1].arguments[1].every(
            (term, i) =>
              shared[i] ||
              lists[i] ||
              ((['number', 'text'].includes(term[0]) ||
                numericElements(term)) &&
                term[0] === argumentsByParam[i][0][0])
          )
        ))
    ) {
      return false;
    }
    const inputs = new Map(
      params.map(([, name], i) => {
        const terms = argumentsByParam[i];
        if (shared[i]) {
          const values = numericElements(terms[0]);
          const table = values
            ? this.column(values)
            : this.expression(terms[0], new Map());
          return [
            name,
            {
              read: () => table,
              lengths: terms.map(([, v]) => v.elements[1].length),
            },
          ];
        }
        return [
          name,
          verbatimInput(this, fn.body, name, terms) ??
            (!scalars
              ? wordInput(this, fn.body, name, terms)
              : packedWords(this, lists[i], true)) ??
            this.packedInput(
              terms,
              Boolean(scalars) && terms[0][0] === 'text',
              name,
              fn.body
            ),
        ];
      })
    );
    let items = projection?.items ?? fn.body;
    this.tables = new Map();
    for (const text of literals) {
      this.tables.set(text, this.column(codePoints(text)));
    }
    if (scalars) {
      scalars.prepare();
      items = streamTextArray(items, inputs) ?? items;
      this.characters = mutableCharacters(this, items, params, body, lists);
      this.indexed = indexedText(this, items, filledArray, inputs);
    }
    const constants = this.batchTables(items, projection, inputs);
    const statements = items.filter((item) => !constants.has(item.name?.[1]));
    this.inputLoop(body.length, (select, index) => {
      const scope = new Map(constants);
      for (const [param, input] of inputs) {
        const writable = modifiesTable(items, param);
        const value =
          this.compact && !writable
            ? compactRead(this, input, index)
            : input.read(select, index);
        scope.set(param, value);
        if (input.numbers && !writable) {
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
    if (values.length > (this.share ? 100 : 64)) {
      return largeArray(this, values, filledArray, this.compact);
    }
    if (!values.length) {
      unsupported('packed input size');
    }
    return this.bind(`json_array(${values.join(', ')})`);
  }

  packedInput(terms, text, name, items) {
    if (terms.every(([kind]) => kind === 'number')) {
      const numbers = terms.map(([, n]) => Number(numeric(n)));
      if (!numbers.every(Number.isSafeInteger)) {
        unsupported('integer argument');
      }
      return packedNumbers(this, numbers);
    }
    const share =
      this.share &&
      !text &&
      !modifiesTable(items, name) &&
      onlyWordReads(items, name);
    return packedVectors(this, terms, text, share);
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

  constantTable(item, rest, constants) {
    const name = item.name[1];
    if (
      !item.value[1].elements[1].every(([type]) =>
        ['number', 'text'].includes(type)
      ) ||
      modifiesTable(rest, name)
    ) {
      return;
    }
    this.write(item, constants, (v) => this.expression(v, constants));
    const key = constants.get(name);
    if (this.words.has(key) && onlyWordReads(rest, name)) {
      this.immutableWords.set(key, this.words.get(key));
      // A large literal needs several writes to construct. Hoist those
      // writes out of the loop that compares each word with a saved slice.
      if (this.scalars && this.tested.dictionaries.has(name)) {
        this.compactDictionary = this.compact;
        this.packedWords.set(key, this.packedInput(this.words.get(key), true));
      }
    }
  }

  // Hoist constant tables. A compact plan can allocate a fresh vector
  // at each call when its length is provably positive. SQLite printf
  // always writes a final element, so a possible empty vector still
  // needs a separately tracked length and a reserved workspace.
  batchTables(items, projection, inputs) {
    const constants = new Map();
    for (const item of items) {
      if (item.kind !== 'declare') {
        continue;
      }
      const [kind, value] = item.value;
      if (kind === 'array') {
        this.constantTable(
          item,
          items.filter((row) => row !== item),
          constants
        );
      }
      if (kind === 'new-array' && value.fill[0] === 'number') {
        const widths = vectorWidths(value.length, items, inputs);
        const sizes = widths ?? (projection ? undefined : [1024]);
        if (
          !sizes ||
          sizes.some((n) => !Number.isInteger(n) || n < 0 || n > 1024)
        ) {
          const detail =
            process.env.ROSETTA_VERBOSE === '1'
              ? ` (${item.name[1]}: ${sizes ? Math.max(...sizes) : 'unknown'}, ${JSON.stringify(value.length)})`
              : '';
          unsupported(`vector workspace${detail}`);
        }
        const local = this.compact && widths?.every((n) => this.share || n > 0);
        this.tables.set(
          item,
          local ? null : this.bind(filledArray(Math.max(1, ...sizes), 0))
        );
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
    const slices = vectorSlices(this, elements, offsets, lengths);
    this.eachInput(fn, inputs.length, (select) => ({
      ...slices.read(select),
      mutable: false,
    }));
    return true;
  }

  eachInput(fn, count, binding) {
    this.inputLoop(count, (select) => {
      const scope = new Map([[fn.parameters[1][0][1], binding(select)]]);
      return this.block(fn.body, scope);
    });
  }
  printPredicate(test) {
    const branch = this.emit({ test });
    this.emit({ output: '1' });
    const jump = this.emit({});
    branch.next = this.steps.length;
    this.emit({ output: '0' });
    jump.next = this.steps.length;
  }

  inputLoop(count, run) {
    const index = this.bind('0');
    const start = this.steps.length;
    const branch = this.emit({ test: `(${index} < ${count})` });
    const select = (key) =>
      this.bind(`json_extract(${key}, printf('$[%d]', ${index}))`);
    const output = run(select, index);
    if (this.predicate) {
      this.printPredicate(`(${scalarTerm(output)} <> 0)`);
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
      const batch = new Flow(this.functions, this.tested, this.columnLimit);
      batch.compact = this.compact;
      batch.dense = this.dense;
      batch.share = this.share;
      if (
        !batch.numericCalls(
          body.map((item) => forwardedCall(this.functions, item))
        )
      ) {
        throw error;
      }
      return render(batch.steps, batch.columns, batch.textTables);
    }
    return render(this.steps, this.columns, this.textTables);
  }

  predicateQuery(body) {
    const calls = predicateCalls(body);
    if (calls) {
      const batch = new Flow(this.functions, this.tested, this.columnLimit);
      batch.dense = this.dense;
      batch.share = this.share;
      batch.compact = this.dense && this.compact;
      const tests = calls.map((call) => emptyTest(this.functions, call));
      if (tests.every(Boolean)) {
        const words = new Map();
        for (const { text, operator } of tests) {
          if (!words.has(text)) {
            words.set(
              text,
              text ? batch.column(codePoints(text)) : batch.bind('json_array()')
            );
          }
          batch.printPredicate(
            `(json_array_length(${words.get(text)}) ${operator} 0)`
          );
        }
        return render(batch.steps, batch.columns, batch.textTables);
      }
      batch.predicate = true;
      if (batch.packedCalls(calls) || batch.packedCalls(calls, true)) {
        return render(batch.steps, batch.columns, batch.textTables);
      }
    }
  }

  query(body) {
    const end = body.at(-1);
    if (
      !this.functions.size &&
      end?.kind === 'print-line' &&
      end.value[0] === 'text' &&
      end.value[1] === '' &&
      hasFragment(body)
    ) {
      this.line = this.bind("''");
      this.block(body.slice(0, -1), new Map());
      this.emit({ output: this.line });
      return render(this.steps, this.columns, this.textTables);
    }
    if (sequenceCalls(this, body) || prefixCalls(this, body)) {
      return render(this.steps, this.columns, this.textTables);
    }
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
  wordView(input, sub, { snapshot, immutable, immediate } = {}) {
    const table = sub(input[1].array);
    const key = table.array ?? table;
    // A slice can outlive the current subscript. Its packed character
    // storage must not diverge from a later write to the word table.
    if (immutable && !table.words && !this.immutableWords.has(key)) {
      unsupported('mutable word slice');
    }
    const entries = this.words.get(key) ?? unsupported('scalar table');
    if (!this.packedWords.has(key)) {
      this.packedWords.set(key, this.packedInput(entries, true));
    }
    // Comparison changes only its own cursor. Read the dictionary bounds
    // in place, keeping snapshots for views that can outlive the test.
    const inline =
      immediate &&
      this.compact &&
      this.tested.dictionaries.has(input[1].array[1]);
    const position =
      snapshot && !inline
        ? this.bind(sub(input[1].index))
        : sub(input[1].index);
    const index = table.offset ? `(${table.offset} + ${position})` : position;
    return this.packedWords.get(key).read((column) => {
      const ref = this.element(column, index);
      return inline ? ref : this.bind(ref);
    }, index);
  }
  scalarOperation(a, sub) {
    const op = a.callee?.[1];
    if (op === 'format-integer-radix') {
      return formatRadix(this, ...a.arguments[1].map(sub));
    }
    const input = a.arguments?.[1]?.[0];
    if (
      ['scalar-length', 'scalar-at'].includes(op) &&
      input?.[0] === 'element'
    ) {
      const word = this.wordView(input, sub);
      return op === 'scalar-length'
        ? word.length
        : this.element(word, sub(a.arguments[1][1]));
    }
    return this.tableOperation(a, op, sub);
  }
  tableOperation(a, op, sub) {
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
    if (source.packed) {
      return source.packed.read(source.array, offset, 0);
    }
    return `json_extract(${source.array ?? source}, printf('$[%d]', ${offset}))`;
  }

  vectorLength(source) {
    if (this.strings.has(source)) {
      return this.lengths.get(source) ?? unsupported('unmeasured string');
    }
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
      const words = a.elements[1].every(([type]) => type === 'text');
      if (values.length > 64 && (!words || values.length > 100)) {
        unsupported('large array');
      }
      if (values.every((v) => /^-?\d+$/u.test(v))) {
        return `json_array(${values.join(', ')})`;
      }
      if (words) {
        const key = this.bind(`json_array(${values.join(', ')})`);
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
      kind === 'text' ||
      (kind === 'element' && Boolean(textElements(this, scope, a.array))) ||
      (kind === 'name' && this.strings.has(scope.get(a)))
    );
  }
  join(a, sub, textChain = false) {
    const parts = [];
    const flatten = (term) => {
      if (term[0] === 'join' || (textChain && term[0] === 'add')) {
        flatten(term[1].left);
        flatten(term[1].right);
      } else {
        const part = term[0] === 'format-text' ? term[1].value : term;
        parts.push(scalarTerm(scalarOutput(this, sub(part), quote)));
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
      scope.set(name[1], resetArray(this, item, term));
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
      value[0] === 'text' ? String(value[1].codePointAt(0) ?? -1) : term(value);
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
    if (
      this.scalars &&
      value[0] === 'element' &&
      this.tested.measured.has(name[1]) &&
      textElements(this, scope, value[1].array)
    ) {
      // The loop cursor can advance while this local still denotes the same word.
      scope.set(name[1], this.wordView(value, term, { snapshot: true }));
      return;
    }
    if (this.scalars && value[1]?.callee?.[1] === 'scalar-slice') {
      scope.set(name[1], sliceView(this, value, term));
      return;
    }
    this.bindLocal(name, value, scope, term);
  }

  bindLocal(name, value, scope, term) {
    const initial = this.localValue(value, scope, term);
    // A local alias of a packed input still addresses just this call's slice.
    if (initial.mutable && initial.offset && !initial.alphabet) {
      scope.set(name[1], initial);
      return;
    }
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
    if (right[0] === 'name' && this.appendName(key, term(right))) {
      return true;
    }
    const alphabet = this.alphabet(right, term);
    if (!alphabet) {
      return false;
    }
    this.appendCharacter(key, term(right), alphabet);
    return true;
  }

  appendName(key, value) {
    if (value?.alphabet && !value.mutable) {
      appendView(this, key, value);
    } else if (this.characters?.keys.has(value)) {
      appendCharacterLookup(this, key, value);
    } else {
      return false;
    }
    return true;
  }

  appendCharacter(key, scalar, alphabet) {
    if (this.compact && alphabet.size >= 4) {
      const ranges = characterTables(this, alphabet, quote);
      appendCharacterLookup(this, key, scalar, ranges);
      return;
    }
    for (const ch of alphabet) {
      const match = this.emit({ test: `(${scalar} = ${ch.codePointAt(0)})` });
      this.emit({ key, value: `printf('%s%s', ${key}, ${quote(ch)})` });
      // An empty slice executes no character writes and preserves the flag.
      appendedState(this, key, scalar);
      match.next = this.steps.length;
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
  assignView(key, value, term) {
    if (key.alphabet) {
      this.appendScalar(key, value, term);
      return true;
    }
    if (!key.offset) {
      return false;
    }
    // Indexed writes already updated the caller's slice. A different
    // array would require a new state layout.
    if (value[0] !== 'call' || term(value) !== key) {
      unsupported('input slice reassignment');
    }
    return true;
  }
  assign(name, value, scope, term) {
    const key = term(name);
    if (key.mutable && this.assignView(key, value, term)) {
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
    const measured = this.lengths.has(key);
    if (measured || this.flags.has(key)) {
      if (scalarSuffix(this, value, term) && this.append(key, value, term)) {
        return;
      }
      if (measured) {
        unsupported('measured string assignment');
      }
      this.emit({
        key: this.flags.get(key).key,
        value:
          stringPresence(value, scope, this, key) ??
          unsupported('string assignment'),
      });
    }
    if (!this.append(key, value, term)) {
      this.emit({ key, value: this.localValue(value, scope, term) });
    }
  }

  write(item, scope, term) {
    if (this.writeCharacter(item, scope, term)) {
      return;
    }
    const { kind, name, value } = item;
    if (kind === 'declare') {
      this.declare(item, scope, term);
    } else if (kind === 'save-result') {
      const key = term(name);
      if (
        this.strings.has(key) &&
        (value[1]?.callee?.[1] === 'scalar-slice' ||
          (value[0] === 'name' && term(value)?.alphabet))
      ) {
        // A saved return exits immediately. Only one arm writes the buffer.
        appendSlice(this, key, value, term);
        return;
      }
      this.emit({
        key,
        value: this.storageTerm(this.returnValue(value, term, scope)),
      });
    } else if (kind === 'assign') {
      this.assign(name, value, scope, term);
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
      test = branchTest(this, item, term, local);
      if (loop && this.steps.length !== before) {
        unsupported('while call');
      }
    }
    return { local, loop, breaks, counter, test };
  }

  control(items, i, scope, exits, term) {
    const item = nestedTest(
      splitLoop(items[i], this.compact, scope),
      this.dense,
      items[i + 1]
    );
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
      this.emit({ key: result, value: this.storageTerm(yes) });
    }
    const jump = this.emit({});
    branch.next = this.steps.length;

    const no = this.block(tail, new Map(scope), breaks);
    if (result) {
      if (no === undefined || trailing) {
        unsupported('conditional return');
      }
      this.emit({ key: result, value: this.storageTerm(no) });
      jump.next = this.steps.length;
      return result;
    }
    if (yes !== undefined || no !== undefined) {
      unsupported('early return');
    }
    jump.next = this.steps.length;
    return;
  }
  // Bind a word as a text interpolation. Bare array reads in integer
  // cells cannot preserve a string through the flow reader.
  localValue(value, scope, term) {
    const result = term(value);
    if (value[0] === 'element' && textElements(this, scope, value[1].array)) {
      return `printf('%s', ${result})`;
    }
    return this.storageTerm(result);
  }

  storageTerm(value) {
    // A bare column copy needs an explicit text type for both readers.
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
export function sqlSource(rows) {
  rows = expandRadixParser(rows);
  // Resolve factories before Flow specializes each call. Nested captures
  // then refer to distinct ordinary functions and require no SQL closures.
  if (
    rows.some(
      ([, kind, item]) => kind === 'return-value' && item.value[0] === 'lambda'
    )
  ) {
    rows = lowerCallbacks(rows, { lifted: true });
  }
  const functions = new Map();
  const main = [];
  const tail = literalTail(rows);
  if (tail) {
    return tail;
  }
  for (const item of recipeTree(reserveSqlAppends(rows))) {
    if (['function', 'function-without-parameters'].includes(item.kind)) {
      functions.set(item.name[1], item);
    } else {
      main.push(item);
    }
  }

  try {
    return (
      directScript(main, functions) ??
      `${planQuery(Flow, functions, testedStrings(rows), main)}\n`
    );
  } catch (error) {
    if (error.message.startsWith('Unsupported SQL recipe:')) {
      const script = literalScript(main, functions);
      if (script) {
        return script;
      }
    }
    throw error;
  }
}
