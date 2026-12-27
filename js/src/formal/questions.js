import { name, node, walk } from '../meta/tree.js';
import { librarySpellings } from '../meta/ontology.js';
import { inheritOrigin } from '../translation/source-origins.js';

export const [documentationProperty] = librarySpellings(
  'library-question-documentation',
  'property'
);
const [pythonType] = librarySpellings(
  'library-question-type',
  'call',
  'python'
);
const [pythonSource] = librarySpellings(
  'library-question-source',
  'call',
  'python'
);
const [javascriptType] = librarySpellings(
  'library-question-type',
  'call',
  'javascript'
);
const [javascriptSource] = librarySpellings(
  'library-question-source',
  'call',
  'javascript'
);

function bindings(tree, initial = []) {
  const names = new Set(initial);
  walk(tree, (current) => {
    if (['Declaration', 'Assignment', 'Catch'].includes(current.kind)) {
      names.add(current.name);
    } else if (['ForEach', 'CountingLoop'].includes(current.kind)) {
      names.add(current.variable);
    }
  });
  return names;
}

// Imported aliases identify the actual reflection procedure.
function importedBindings(imports) {
  const bindings = new Map();
  for (const line of imports) {
    const imported = /^import (.+)$/u.exec(line);
    const members = /^from ([\p{L}\p{N}_.]+) import (.+)$/u.exec(line);
    for (const entry of (members?.[2] ?? imported?.[1] ?? '').split(',')) {
      const match = /^\s*([\p{L}\p{N}_.]+)(?: as ([\p{L}\p{N}_]+))?\s*$/u.exec(
        entry
      );
      if (match) {
        bindings.set(
          match[2] ?? match[1].split('.')[0],
          members ? `${members[1]}.${match[1]}` : match[1]
        );
      }
    }
  }
  return bindings;
}

function sourceReaders(imports, shadowed) {
  const readers = new Set();
  const [module, member] = pythonSource.split('.');
  for (const [local, qualified] of importedBindings(imports)) {
    if (!shadowed.has(local)) {
      if (qualified === module) {
        readers.add(`${local}.${member}`);
      } else if (qualified === pythonSource) {
        readers.add(local);
      }
    }
  }
  return readers;
}

const question = (aspect, subject, original, sourceMember) =>
  inheritOrigin(
    node('Question', {
      aspect,
      subject,
      ...(sourceMember && { sourceMember }),
    }),
    original
  );

function documentationQuestion(current) {
  const suffix = `.${documentationProperty}`;
  if (current.kind === 'Name' && current.name.endsWith(suffix)) {
    return question(
      'documentation',
      name(current.name.slice(0, -suffix.length)),
      current,
      current.name
    );
  }
  if (current.kind === 'Method' && current.name === documentationProperty) {
    return question(
      'documentation',
      current.receiver,
      current,
      `${current.receiver.name ?? ''}${suffix}`
    );
  }
  return undefined;
}

function pythonQuestion(current, shadowed, readers) {
  if (current.kind !== 'Call') {
    return current;
  }
  const args = current.arguments;
  if (args.length === 1) {
    if (current.callee === pythonType && !shadowed.has(current.callee)) {
      return question('type', args[0], current, current.callee);
    }
    if (readers.has(current.callee)) {
      return question('source', args[0], current, current.callee);
    }
  }
  return detailedQuestion(current, shadowed);
}

function detailedQuestion(current, shadowed) {
  const args = current.arguments;
  if (
    !shadowed.has('get_ipython') &&
    current.callee === '.run_line_magic' &&
    args.length === 3 &&
    args[0].kind === 'Call' &&
    args[0].callee === 'get_ipython' &&
    !args[0].arguments.length &&
    args[1].kind === 'Text' &&
    args[1].value === 'pinfo2' &&
    args[2].kind === 'Text' &&
    /^[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)*$/u.test(args[2].value)
  ) {
    return question('details', name(args[2].value), current);
  }
  return current;
}

function javascriptQuestion(current, shadowed) {
  if (
    current.kind === 'Call' &&
    current.callee === javascriptSource &&
    current.arguments.length === 1 &&
    !shadowed.has('Function')
  ) {
    return question('source', current.arguments[0], current, current.callee);
  }
  if (
    current.kind === 'Method' &&
    current.name === 'constructor' &&
    current.receiver.kind === 'Call' &&
    current.receiver.callee === javascriptType &&
    current.receiver.arguments.length === 1 &&
    !shadowed.has('Object')
  ) {
    return question(
      'type',
      current.receiver.arguments[0],
      current,
      current.receiver.callee
    );
  }
  return current;
}

// A range variable is visible inside the predicate and projection but
// never in its own source. Nested lambdas introduce their own bindings.
function scopedQuestions(tree, visit, locals = []) {
  if (Array.isArray(tree)) {
    return tree.map((item) => scopedQuestions(item, visit, locals));
  }
  if (!tree?.kind) {
    return tree;
  }
  const copy = {};
  for (const [key, value] of Object.entries(tree)) {
    let scope = locals;
    if (tree.kind === 'Query' && ['projection', 'condition'].includes(key)) {
      scope = [...locals, tree.variable];
    } else if (tree.kind === 'Lambda' && key === 'body') {
      scope = [...locals, ...tree.parameters];
    }
    copy[key] = scopedQuestions(value, visit, scope);
  }
  return inheritOrigin(visit(inheritOrigin(copy, tree), locals), tree);
}

export function recognizeQuestions(program, { from } = {}) {
  const python = from?.split('@')[0] === 'python';
  if (!python && !['javascript', 'typescript'].includes(from?.split('@')[0])) {
    return program;
  }
  const global = bindings(
    program.main,
    program.functions.map((item) => item.name)
  );
  const apply = (tree, shadowed) => {
    const readers = sourceReaders(program.imports, shadowed);
    const builtinShadowed = new Set([
      ...shadowed,
      ...importedBindings(program.imports).keys(),
    ]);
    return scopedQuestions(tree, (current, locals) => {
      const documentation = documentationQuestion(current);
      if (documentation) {
        return documentation;
      }
      const call = current.kind === 'Method' ? current.receiver : current;
      if (call?.kind === 'Call') {
        const root =
          call.callee === '.run_line_magic'
            ? 'get_ipython'
            : call.callee.split('.')[0];
        if (locals.includes(root)) {
          return current;
        }
      }
      return python
        ? pythonQuestion(current, builtinShadowed, readers)
        : javascriptQuestion(current, shadowed);
    });
  };
  const result = program;
  return inheritOrigin(
    {
      ...result,
      functions: result.functions.map((item) =>
        inheritOrigin(
          {
            ...item,
            body: apply(
              item.body,
              bindings(item.body, [
                ...global,
                ...item.parameters.map((parameter) => parameter.name),
              ])
            ),
          },
          item
        )
      ),
      main: apply(result.main, global),
    },
    program
  );
}

export function writeQuestion(emitter, expression) {
  const { aspect, subject } = expression;
  const value = emitter.expression(subject);
  if (emitter.id === 'python') {
    if (aspect === 'type') {
      return `type(${value})`;
    }
    if (aspect === 'documentation') {
      return `(${value}).__doc__`;
    }
    if (aspect === 'source') {
      emitter.uses.add('inspect');
      return `inspect.getsource(${value})`;
    }
    if (aspect === 'details' && subject.kind === 'Name') {
      return `get_ipython().run_line_magic("pinfo2", ${emitter.quote(value)})`;
    }
  }
  if (['javascript', 'typescript'].includes(emitter.id)) {
    if (aspect === 'type') {
      return `Object.getPrototypeOf(${value}).constructor`;
    }
    if (aspect === 'documentation') {
      return `(${value}).__doc__`;
    }
    if (aspect === 'source') {
      return `Function.prototype.toString.call(${value})`;
    }
  }
  throw new Error(`Cannot emit a ${aspect} question in ${emitter.syntax.id}`);
}

export function writePropertyAccess(emitter, expression) {
  if (!['python', 'javascript', 'typescript'].includes(emitter.id)) {
    throw new Error(`Cannot emit property access in ${emitter.syntax.id}`);
  }
  return `(${emitter.expression(expression.receiver)}).${expression.name}`;
}
