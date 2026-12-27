// A declarative selection has a source, scoped row, predicate and projection.
import { name, rewrite, walk } from '../meta/tree.js';
import { mapProjection } from '../meta/map-selections.js';
import { rewriteFree } from '../meta/queries.js';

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

function querySource(emitter, source) {
  if (emitter.id === 'csharp' && source.kind === 'ArrayLiteral') {
    return source.elements.length
      ? `new[] ${emitter.expression(source)}`
      : 'new int[0]';
  }
  return emitter.expression(source);
}

function queryProjection(emitter, projection) {
  const written = emitter.expression(projection);
  return emitter.id === 'csharp' && projection.kind === 'ArrayLiteral'
    ? `new object[] ${written}`
    : written;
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
  const lazy = emitter.id === 'kotlin' ? '.asSequence()' : '.lazy';
  return `${from}${eager === false ? lazy : ''}.map { ${parameter} ${selected} }`;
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
    return eager === false
      ? `(function ($_values) { foreach ($_values as ${row}) { yield ${selected}; } })(${from})`
      : `array_values(array_map(function (${row}) { return ${selected}; }, ${from}))`;
  }
  if (eager !== false) {
    return `(${from}).map(function (${row}) { return ${selected}; })`;
  }
  const annotation = emitter.id === 'typescript' ? `: typeof ${from}` : '';
  return `(function* (_values${annotation}) { for (const ${row} of _values) { yield ${selected}; } })(${from})`;
}

export function writeQuery(emitter, expression) {
  const { source, variable, condition, projection } = expression;
  const eager = expression.eager !== false;
  const row = emitter.variable(variable);
  const from = querySource(emitter, source);
  const selected = queryProjection(emitter, projection);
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
    case 'typescript': {
      if (!eager || emitter.syntax.declarationKeyword === 'var') {
        return callbackMap(emitter, expression, from, selected, row);
      }
      const base = `(${from})${filtered ? `.filter(${row} => ${predicate})` : ''}`;
      return `${base}.map(${row} => ${selected})`;
    }
    case 'csharp': {
      emitter.uses.add('System.Linq');
      const body = `from ${row} in ${from}${filtered ? ` where ${predicate}` : ''} select ${selected}`;
      return `(${body}).${eager ? 'ToArray' : 'AsEnumerable'}()`;
    }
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
