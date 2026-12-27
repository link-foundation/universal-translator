import { inferTypes } from '../meta/types.js';
import { node, walk } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';

// A function which changes one shared integer and returns its new value
// can take the previous value as an argument. No alias may observe the
// intermediate writes. Reject intervening calls and other control flow.
function updates(fn, name) {
  const body = fn.body?.statements?.filter(
    (s) => !['Blank', 'Comment'].includes(s.kind)
  );
  if (!body?.length || fn.parameters.length || fn.returnType !== 'integer') {
    return false;
  }
  const last = body.at(-1);
  if (
    last.kind !== 'Return' ||
    last.value?.kind !== 'Name' ||
    last.value.name !== name
  ) {
    return false;
  }
  return (
    body.length > 1 &&
    body.slice(0, -1).every((s) => {
      let safe = s.kind === 'Assignment' && s.name === name;
      walk(s.value, (item) => {
        safe &&=
          ['Number', 'Binary', 'Unary'].includes(item.kind) ||
          (item.kind === 'Name' && item.name === name);
      });
      return safe;
    })
  );
}

function local(item, fields = {}) {
  const result = inheritOrigin({ ...item, ...fields }, item);
  delete result.cppFileOrder;
  return result;
}

export function lowerCppGlobals(program, to) {
  if (
    to === 'cpp' ||
    !program.main?.statements?.some((s) => s.cppFileOrder !== undefined)
  ) {
    return program;
  }
  const globals = program.main.statements.filter(
    (s) => s.kind === 'Declaration' && s.cppFileOrder !== undefined
  );
  if (
    globals.length !== 1 ||
    globals[0].type !== 'integer' ||
    !globals[0].value
  ) {
    return program;
  }
  const { name } = globals[0];
  const writers = new Set(
    program.functions.filter((fn) => updates(fn, name)).map((fn) => fn.name)
  );
  if (!writers.size) {
    return program;
  }
  // Count all uses, including recursion, escapes and calls from initializers.
  // Only direct uses in main can safely be split into two statements here.
  let calls = 0;
  let unsafe = program.mainParameters?.some((p) => p.name === name);
  walk(program, (item) => {
    if (writers.has(item.callee)) {
      calls++;
    }
    if (item.kind !== 'Function' && writers.has(item.name)) {
      unsafe = true;
    }
    if (
      item.variable === name ||
      (item.kind === 'Declaration' && item !== globals[0] && item.name === name)
    ) {
      unsafe = true;
    }
  });
  const functions = program.functions.map((fn) => {
    if (writers.has(fn.name)) {
      unsafe ||= !updates(fn, name);
      return local(fn, { parameters: [{ name, type: 'integer' }] });
    }
    walk(fn.body, (item) => {
      unsafe ||= item.name === name;
    });
    return local(fn);
  });
  if (unsafe || !calls) {
    return program;
  }
  const statements = lowerCalls(program.main, globals[0], writers, calls);
  return statements
    ? inferTypes(
        local(program, { functions, main: local(program.main, { statements }) })
      )
    : program;
}

function directCall(s, writers) {
  const call = s.value;
  return s.cppFileOrder === undefined &&
    ['Print', 'Declaration', 'Assignment', 'Return'].includes(s.kind) &&
    call?.kind === 'Call' &&
    writers.has(call.callee) &&
    !call.arguments.length &&
    (s.kind !== 'Assignment' || s.operator === '=')
    ? call
    : undefined;
}

function lowerCalls(main, global, writers, calls) {
  const { name } = global;
  const statements = [];
  for (const s of main.statements) {
    if (s === global) {
      statements.push(local(s, { mutable: true }));
      continue;
    }
    const call = directCall(s, writers);
    if (call) {
      calls--;
      const read = () => inheritOrigin(node('Name', { name }), call);
      const value = local(call, { arguments: [read()] });
      statements.push(
        inheritOrigin(node('Assignment', { name, operator: '=', value }), call)
      );
      if (s.kind !== 'Assignment' || s.name !== name) {
        statements.push(local(s, { value: read() }));
      }
    } else {
      statements.push(local(s));
    }
  }
  return calls ? undefined : statements;
}
