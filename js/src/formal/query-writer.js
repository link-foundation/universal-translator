// A declarative selection has a source, scoped row, predicate and projection.
import { name, rewrite, walk } from '../meta/tree.js';
import { mapProjection } from '../meta/map-selections.js';
import { pureQueryExpression as pure, rewriteFree } from '../meta/queries.js';

// An eager source must finish before its consumer starts. Only deferred
// sources can become preceding clauses of the same LINQ query.
function linqStages(query) {
  const stages = [query];
  let { source } = query;
  while (source.kind === 'Query' && source.eager === false) {
    stages.push(source);
    source = source.source;
  }
  return stages.reverse();
}

function csharpQueryNames(program) {
  const used = new Set();
  const occupied = new Set();
  let hasQuery = false;
  walk(program, (current) => {
    if (current.name) {
      occupied.add(current.name);
    }
    if (current.kind === 'Call') {
      occupied.add(current.callee.split('.')[0]);
    }
    if (['Declaration', 'Parameter', 'Catch'].includes(current.kind)) {
      used.add(current.name);
    }
    if (['ForEach', 'CountingLoop'].includes(current.kind)) {
      used.add(current.variable);
    }
    if (current.kind === 'Query') {
      hasQuery = true;
      occupied.add(current.variable);
    }
    if (current.kind === 'Function') {
      current.parameters.forEach((p) => used.add(p.name));
    }
  });
  if (!hasQuery) {
    return program;
  }
  return rewrite(program, (current) => {
    if (current.kind !== 'Query') {
      return current;
    }
    const variable = current.variable;
    // "into" ends the previous range scope. The earlier stages have
    // already been checked for conflicts with surrounding declarations.
    if (
      linqStages(current).some(
        (stage) => stage !== current && stage.variable === variable
      )
    ) {
      return current;
    }
    walk(current.source, (item) => {
      if (item.kind === 'Name' && item.name === variable) {
        used.add(variable);
      }
    });
    let fresh = variable;
    for (let suffix = 2; used.has(fresh); suffix++) {
      fresh = `${variable}Query${suffix}`;
      while (occupied.has(fresh)) {
        fresh = `${fresh}_`;
      }
    }
    used.add(fresh);
    occupied.add(fresh);
    const rename = (expression) =>
      rewriteFree(expression, variable, (item) => {
        if (item.kind === 'Name' && item.name === variable) {
          return name(fresh);
        }
        if (
          item.kind === 'Call' &&
          (item.callee === variable || item.callee.startsWith(`${variable}.`))
        ) {
          return {
            ...item,
            callee: fresh + item.callee.slice(variable.length),
          };
        }
        return item;
      });
    return fresh === variable
      ? current
      : {
          ...current,
          variable: fresh,
          condition: rename(current.condition),
          projection: rename(current.projection),
        };
  });
}

function linqQuery(emitter, expression) {
  emitter.uses.add('System.Linq');
  let body = '';
  for (const stage of linqStages(expression)) {
    const { source, variable, condition, projection } = stage;
    const row = emitter.variable(variable);
    if (body) {
      body += ` into ${row}`;
    } else {
      const from =
        source.kind !== 'ArrayLiteral'
          ? emitter.expression(source)
          : source.elements.length
            ? `new[] ${emitter.expression(source)}`
            : 'new int[0]';
      body = `from ${row} in ${from}`;
    }
    if (!(condition.kind === 'Boolean' && condition.value)) {
      body += ` where ${emitter.expression(condition)}`;
    }
    const type = projection.kind === 'ArrayLiteral' ? 'new object[] ' : '';
    body += ` select ${type}${emitter.expression(projection)}`;
  }
  return `(${body}).${expression.eager === false ? 'AsEnumerable' : 'ToArray'}()`;
}

// String keys do not take Lua's one-based numeric offset. A packed table
// keeps its arity even when the last field or an entire result is nil.
function keyedProjection(emitter, projection, row) {
  if (projection.kind === 'ArrayLiteral') {
    const parts = projection.elements.map((item) =>
      keyedProjection(emitter, item, row)
    );
    const values = parts.join(', ');
    if (emitter.id === 'scala') {
      return `List(${values})`;
    }

    return emitter.id === 'lua'
      ? `{ n = ${parts.length}, ${values} }`
      : `[${values}]`;
  }
  if (projection.kind === 'Name') {
    return row;
  }
  const key = emitter.expression(projection.index);
  if (emitter.syntax.id === 'gml') {
    return `struct_get(${row}, ${key})`;
  }
  if (emitter.id === 'r') {
    return `${row}[[${key}]]`;
  }
  if (emitter.id === 'scala') {
    return `${row}(${key})`;
  }
  if (emitter.id === 'perl') {
    return `${row}->{${key}}`;
  }
  return `${row}[${key}]`;
}

function keyedMap(emitter, expression, from, row) {
  const { source, projection, variable, condition, eager } = expression;
  if (
    source.kind !== 'Name' ||
    condition.kind !== 'Boolean' ||
    !condition.value ||
    !mapProjection(projection, variable, emitter.syntax.id)
  ) {
    throw new Error('Expected a direct collection projection');
  }
  const selected = keyedProjection(emitter, projection, row);
  return renderKeyedMap(emitter.syntax.id, from, row, selected, eager);
}

function typedMap(id, from, row, selected, eager) {
  if (id === 'rust') {
    return `${from}.iter().map(|${row}| ${selected}.clone())${eager === false ? '' : '.collect::<Vec<_>>()'}`;
  }
  return eager === false
    ? `(func() func() (interface{}, bool) { _rows := ${from}; _i := 0; return func() (interface{}, bool) { if _i >= len(_rows) { return nil, false }; ${row} := _rows[_i]; _i++; return ${selected}, true } })()`
    : `(func() []interface{} { _rows := ${from}; _values := make([]interface{}, len(_rows)); for _i, ${row} := range _rows { _values[_i] = ${selected} }; return _values })()`;
}

function renderKeyedMap(id, from, row, selected, eager) {
  if (['go', 'rust'].includes(id)) {
    return typedMap(id, from, row, selected, eager);
  }
  switch (id) {
    case 'gml':
      return gmlMap(from, row, selected, eager);
    case 'julia':
      return `Base.${eager === false ? 'Generator' : 'map'}(${row} -> ${selected}, ${from})`;
    case 'r':
      return eager === false
        ? `local({ Rows <- ${from}; Cursor <- 0; function() { if (Cursor >= length(Rows)) return(list(done = TRUE)); Cursor <<- Cursor + 1; ${row} <- Rows[[Cursor]]; list(done = FALSE, value = ${selected}) } })`
        : `lapply(${from}, function(${row}) ${selected})`;
    case 'scala':
      return `${from}.iterator.map { ${row} => ${selected} }${eager === false ? '' : '.toList'}`;
    case 'dart':
      return `${from}.map((${row}) => ${selected})${eager === false ? '' : '.toList()'}`;
    case 'groovy':
      return `${from}.${eager === false ? 'stream().map' : 'collect'} { ${row} -> ${selected} }`;
    case 'perl':
      return eager === false
        ? `do { my $_values = ${from}; my $_index = 0; sub { return if $_index >= @{$_values}; my ${row} = $_values->[$_index++]; return (${selected}); } }`
        : `[map { my ${row} = $_; ${selected} } @{${from}}]`;
    default:
      return luaMap(from, row, selected, eager);
  }
}

// GML methods bind self to their struct. Each cursor has its own position
// and a presence flag so an undefined cell is still a successful read.
function gmlMap(from, row, selected, eager) {
  if (eager !== false) {
    return `array_map(${from}, function(${row}, _ut_index) { return ${selected}; })`;
  }
  const state = `{ _ut_rows: ${from}, _ut_index: 0 }`;
  const guard =
    'if (self._ut_index >= array_length(self._ut_rows)) { return [false, undefined]; }';
  const bind = `var ${row} = self._ut_rows[self._ut_index]; self._ut_index += 1;`;
  return `method(${state}, function() { ${guard} ${bind} return [true, ${selected}]; })`;
}

function luaMap(from, row, selected, eager) {
  const bind = `local ${row} = _values[_index];`;
  const body =
    eager === false
      ? `local _index = 0; return function() if _index < #_values then _index = _index + 1; ${bind} return _index, ${selected} end end`
      : `local _result = { n = #_values }; for _index = 1, #_values do ${bind} _result[_index] = ${selected} end; return _result`;
  return `(function(_values) ${body} end)(${from})`;
}

function writeCollectionMap(emitter, expression, from, selected, row) {
  const { source, variable, condition, projection, eager } = expression;
  const parameter = {
    ruby: `|${row}|`,
    swift: `${row} in`,
    kotlin: `${row} ->`,
  }[emitter.id];
  if (
    !parameter ||
    source.kind !== 'Name' ||
    condition.kind !== 'Boolean' ||
    !condition.value ||
    !mapProjection(projection, variable, emitter.id)
  ) {
    throw new Error(
      `${emitter.syntax.label} has no query emitter for this selection`
    );
  }
  const receiver = eager === false ? lazyCollection(emitter, from) : from;
  return `${receiver}.map { ${parameter} ${selected} }`;
}

function lazyCollection(emitter, from) {
  if (emitter.id === 'swift' && emitter.syntax.version === '1') {
    return `lazy(${from})`;
  }
  return `${from}${emitter.id === 'kotlin' ? '.asSequence()' : '.lazy'}`;
}

function callbackMap(emitter, expression, from, selected, row) {
  const { source, condition, projection, variable, eager } = expression;
  if (
    source.kind !== 'Name' ||
    condition.kind !== 'Boolean' ||
    !condition.value ||
    !mapProjection(projection, variable, emitter.id)
  ) {
    throw new Error('Expected a direct collection projection');
  }
  if (emitter.id === 'php') {
    if (eager === false && emitter.syntax.version === '5') {
      // A presence flag keeps a selected null distinct from exhaustion.
      const pull = `function () use ($_values, &$_index) { if ($_index >= count($_values)) { return array(false); } ${row} = $_values[$_index++]; return array(true, ${selected}); }`;
      return `call_user_func(function ($_values) { $_index = 0; return ${pull}; }, array_values(${from}))`;
    }
    return eager === false
      ? `(function ($_values) { foreach ($_values as ${row}) { yield ${selected}; } })(${from})`
      : `array_values(array_map(function (${row}) { return ${selected}; }, ${from}))`;
  }
  if (eager !== false) {
    return `(${from}).map(function (${row}) { return ${selected}; })`;
  }
  if (emitter.syntax.version === 'es5') {
    // Capture the input once, but perform each field access only on next().
    const next = `function () { if (_index >= _values.length) { _values = []; return { done: true }; } var ${row} = _values[_index++]; return { done: false, value: ${selected} }; }`;
    return `(function (_values) { var _index = 0; return { next: ${next} }; })(${from})`;
  }
  const annotation = emitter.id === 'typescript' ? `: typeof ${from}` : '';
  return `(function* (_values${annotation}) { for (const ${row} of _values) { yield ${selected}; } })(${from})`;
}

function scriptMap(emitter, expression, from, selected, row, predicate) {
  if (
    expression.eager === false ||
    emitter.syntax.declarationKeyword === 'var'
  ) {
    return callbackMap(emitter, expression, from, selected, row);
  }
  if (
    predicate &&
    (!pure(expression.condition) || !pure(expression.projection))
  ) {
    const callback = `${row} => (${predicate}) ? [${selected}] : []`;
    // Both JavaScript profiles using arrows must also run on ES2015.
    return `(${from}).map(${callback}).filter(chunk => chunk.length).map(chunk => chunk[0])`;
  }
  const base = `(${from})${predicate ? `.filter(${row} => ${predicate})` : ''}`;
  return `${base}.map(${row} => ${selected})`;
}

export function writeQuery(emitter, expression) {
  if (emitter.id === 'csharp') {
    return linqQuery(emitter, expression);
  }
  const { source, variable, condition, projection } = expression;
  const eager = expression.eager !== false;
  const row = emitter.variable(variable);
  const from = emitter.expression(source);
  if (
    [
      'gml',
      'go',
      'rust',
      'r',
      'julia',
      'lua',
      'scala',
      'perl',
      'dart',
      'groovy',
    ].includes(emitter.syntax.id)
  ) {
    return keyedMap(emitter, expression, from, row);
  }
  const selected = emitter.expression(projection);
  const filtered = !(condition.kind === 'Boolean' && condition.value);
  const predicate = filtered ? emitter.expression(condition) : '';
  switch (emitter.id) {
    case 'python': {
      const body = `${selected} for ${row} in ${from}${filtered ? ` if ${predicate}` : ''}`;
      return eager ? `[${body}]` : `(${body})`;
    }
    case 'php':
      return callbackMap(emitter, expression, from, selected, row);
    case 'javascript':
    case 'typescript':
      return scriptMap(emitter, expression, from, selected, row, predicate);
    default:
      return writeCollectionMap(emitter, expression, from, selected, row);
  }
}

export const withQueryWriter = (Base) =>
  class QueryEmitter extends Base {
    program(program) {
      return super.program(
        this.id === 'csharp' ? csharpQueryNames(program) : program
      );
    }

    type(meta) {
      const collection = /^(array|sequence)<(.+)>$/u.exec(meta);
      if (collection && ['csharp', 'typescript'].includes(this.id)) {
        const element = this.type(collection[2]);
        return collection[1] === 'array'
          ? `${element}[]`
          : this.id === 'csharp'
            ? `System.Collections.Generic.IEnumerable<${element}>`
            : `Iterable<${element}>`;
      }
      if (meta === 'object' && ['csharp', 'typescript'].includes(this.id)) {
        return this.id === 'csharp' ? 'object' : 'unknown';
      }
      return super.type(meta);
    }

    declaration(statement) {
      if (this.id === 'csharp' && statement.value?.kind === 'Query') {
        return `var ${this.variable(statement.name)} = ${this.expression(statement.value)};`;
      }
      return super.declaration(statement);
    }

    expression(expression, parent = 0) {
      if (expression.kind === 'Query') {
        return writeQuery(this, expression);
      }
      if (expression.kind === 'Lambda' && !expression.type) {
        const parameters = expression.parameters
          .map((parameter) => this.variable(parameter))
          .join(', ');
        if (['javascript', 'typescript'].includes(this.id)) {
          return `(${parameters}) => ${this.expression(expression.body)}`;
        }
        if (!parameters && this.id === 'csharp') {
          return `() => ${this.expression(expression.body)}`;
        }
        if (!parameters && this.id === 'python') {
          return `lambda: ${this.expression(expression.body)}`;
        }
        throw new Error(
          `${this.syntax.label} has no lambda emitter for these parameters`
        );
      }
      return super.expression(expression, parent);
    }
  };
