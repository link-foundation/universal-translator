// An instance is a map handle. Dispatch reads its class tag, so passing the
// handle into another procedure preserves identity and dynamic dispatch.
import {
  block,
  name,
  node,
  number,
  rewrite,
  sameMeaning,
  text,
  walk,
} from '../meta/tree.js';
import { renameDeclared } from './names.js';
import { portableMember } from './objects.js';

const discard = {
  r: 'invisible',
  nim: 'utObjectDiscard',
  fortran: 'ut_object_discard',
  ada: 'Ut_Object_Discard',
};
const self = 'ut_obj_self';
const prefix = 'ut_obj_';
const id = (value) =>
  Array.from(value, (c) => c.charCodeAt(0).toString(16)).join('');
function decode(value) {
  const result = value
    .match(/../gu)
    ?.map((pair) => String.fromCharCode(parseInt(pair, 16)))
    .join('');
  if (!result || !portableMember(result) || id(result) !== value) {
    invalid();
  }
  return result;
}
function invalid() {
  throw new Error('Invalid machine object representation');
}
const call = (callee, args) =>
  node('Call', { callee, arguments: args, type: 'integer' });
const ret = (value) => node('Return', { value });
const helper = (fn, params, statements) =>
  node('Function', {
    name: fn,
    parameters: params.map((p) => ({ name: p, type: 'integer' })),
    body: block(statements),
    returnType: 'integer',
    comments: [],
  });
function access(object, key, value) {
  const args = [
    { ...object, type: 'map' },
    { ...text(key), type: 'text' },
  ];
  if (!value) {
    return node('CollectionCall', {
      sourceMember: 'object_map_get',
      operation: 'map-get',
      arguments: args,
      type: 'integer',
    });
  }
  return node('Evaluate', {
    expression: node('CollectionCall', {
      sourceMember: 'object_map_set',
      operation: 'map-set',
      arguments: [...args, { ...value, type: 'integer' }],
      type: 'nothing',
    }),
  });
}
function constructorFor(def, index) {
  const setter = (key, value) => access(name(self), key, value);
  return helper(`${prefix}new${id(def.name)}`, def.parameters, [
    node('Declaration', {
      name: self,
      type: 'map',
      value: node('CollectionCall', {
        sourceMember: 'object_map_create',
        operation: 'map-create',
        arguments: [],
        type: 'map',
      }),
      mutable: false,
    }),
    setter('tag', number(index)),
    ...def.fields.map((f) => setter(`.${f.name}`, name(f.parameter))),
    ret(name(self)),
  ]);
}
const dispatchName = (property) => `${prefix}call${id(property)}`;
function dispatch(property, branches) {
  const params = branches[0].parameters.map((_, i) =>
    i === 0 ? self : `ut_obj_arg${i}`
  );
  return helper(dispatchName(property), params, [
    ...branches.map(({ index, fn, parameters }) => {
      if (parameters.length !== params.length) {
        invalid();
      }
      return node('If', {
        condition: node('Binary', {
          operator: 'equal',
          left: access(name(self), 'tag'),
          right: number(index),
          type: 'boolean',
        }),
        then: block([ret(call(fn, params.map(name)))]),
      });
    }),
    ret(access(name(self), 'missing method')),
  ]);
}
function lower(item, handle, target) {
  switch (item.kind) {
    case 'ObjectConstruction':
      return {
        ...call(`${prefix}new${id(item.className)}`, item.arguments),
        type: handle,
      };
    case 'MethodCall':
      return call(dispatchName(item.property), [
        item.object,
        ...item.arguments,
      ]);
    case 'ObjectSelf':
      return name(self);
    case 'ObjectFieldRead':
      return access(item.object, `.${item.property}`);
    case 'ObjectFieldWrite':
      return access(item.object, `.${item.property}`, item.value);
    case 'Evaluate':
      // R prints bare calls and Nim requires unused results to be discarded.
      if (
        discard[target] &&
        item.expression.callee?.startsWith('ut_obj_call')
      ) {
        item.expression = call(discard[target], [item.expression]);
      }
      return item;
    case 'Function':
      item.parameters = item.parameters.map((p) =>
        p.name === self || p.type === 'class-instance'
          ? { ...p, type: handle }
          : p
      );
      if (
        item.returnType === 'class-instance' ||
        item.name.startsWith('ut_obj_new')
      ) {
        item.returnType = handle;
      }
      return item;
    default:
      if (item.type === 'class-instance') {
        item.type = handle;
      }
      return item;
  }
}
export function lowerMachineObjects(program, handle = 'integer', target) {
  const defs = program.definitions?.filter((d) => d.kind === 'ClassDefinition');
  if (!defs?.length) {
    return program;
  }
  const methods = new Map();
  const helpers = [];
  defs.forEach((def, index) => {
    helpers.push(constructorFor(def, index));
    for (const method of def.methods) {
      let returns = false;
      walk(method.body, (item) => {
        if (item.kind === 'Return' && item.value) {
          returns = true;
        }
      });
      const fn = `${prefix}body${index}${returns ? 'r' : 'v'}${id(method.name)}`;
      const parameters = [self, ...method.parameters.map((p) => p.name)];
      helpers.push(
        helper(fn, parameters, [
          ...method.body.statements,
          ...(returns ? [] : [ret(number(0))]),
        ])
      );
      if (!methods.has(method.name)) {
        methods.set(method.name, []);
      }
      methods.get(method.name).push({ index, fn, parameters });
    }
  });
  for (const [property, branches] of methods) {
    helpers.push(dispatch(property, branches));
  }
  const lowered = rewrite(
    {
      ...program,
      definitions: program.definitions.filter(
        (d) => d.kind !== 'ClassDefinition'
      ),
      functions: [...helpers, ...program.functions],
    },
    (item) => lower(item, handle, target)
  );
  return target === 'fortran'
    ? renameDeclared(lowered, (identifier) =>
        identifier.startsWith(prefix)
          ? identifier.replaceAll('_', '-')
          : identifier
      )
    : lowered;
}
const reserved = (value) =>
  value?.startsWith('ut-obj-') ? value.replaceAll('-', '_') : value;
function normalize(item) {
  if (item.name) {
    item.name = reserved(item.name);
  }
  if (item.callee) {
    item.callee = reserved(item.callee);
  }
  if (
    item.kind === 'Evaluate' &&
    ['ut-object-discard', ...Object.values(discard)].includes(
      item.expression.callee
    ) &&
    item.expression.arguments.length === 1 &&
    item.expression.arguments[0].callee?.startsWith('ut_obj_call')
  ) {
    [item.expression] = item.expression.arguments;
  }
  if (item.kind === 'Function') {
    item.parameters = item.parameters.map((p) => normalize({ ...p }));
  }
  return item;
}
function restore(item) {
  if (item.kind === 'Name' && item.name === self) {
    return node('ObjectSelf');
  }
  if (item.kind === 'Call') {
    if (item.callee.startsWith('ut_obj_new')) {
      return node('ObjectConstruction', {
        className: decode(item.callee.slice(10)),
        arguments: item.arguments,
      });
    }
    if (item.callee.startsWith('ut_obj_call')) {
      return node('MethodCall', {
        property: decode(item.callee.slice(11)),
        object: item.arguments[0],
        arguments: item.arguments.slice(1),
      });
    }
  }
  if (item.kind === 'Evaluate' && item.expression.kind === 'ObjectFieldWrite') {
    return item.expression;
  }
  if (item.kind === 'CollectionCall') {
    const [object, key, value] = item.arguments;
    if (
      key?.kind === 'Text' &&
      key.value.startsWith('.') &&
      portableMember(key.value.slice(1))
    ) {
      const property = key.value.slice(1);
      if (item.operation === 'map-get') {
        return node('ObjectFieldRead', { object, property });
      }
      if (item.operation === 'map-set') {
        return node('ObjectFieldWrite', { object, property, value });
      }
    }
  }
  return item;
}
export function readMachineObjects(program) {
  if (!reserved(program.functions?.[0]?.name)?.startsWith('ut_obj_new')) {
    return program;
  }
  const normalized = rewrite(program, normalize);
  const definitions = [];
  let count = 0;
  for (const fn of normalized.functions) {
    if (!fn.name.startsWith(prefix)) {
      break;
    }
    count++;
    const statements = fn.body.statements;
    if (fn.name.startsWith('ut_obj_new')) {
      const fields = statements.slice(2, -1).map((statement) => {
        const args = statement.expression?.arguments;
        if (!args?.[1]?.value?.startsWith?.('.') || !args[2]?.name) {
          invalid();
        }
        return node('RecordField', {
          name: args[1].value.slice(1),
          parameter: args[2].name,
        });
      });
      definitions.push(
        node('ClassDefinition', {
          name: decode(fn.name.slice(10)),
          fields,
          parameters: fn.parameters.map((p) => p.name),
          methods: [],
          comments: [],
          hasConstructor: true,
          constructorComments: [],
        })
      );
    } else if (fn.name.startsWith('ut_obj_body')) {
      const match = /^ut_obj_body(\d+)([vr])([a-f0-9]+)$/u.exec(fn.name);
      if (!match || !definitions[match[1]]) {
        invalid();
      }
      definitions[match[1]].methods.push(
        node('InstanceMethod', {
          name: decode(match[3]),
          parameters: fn.parameters.slice(1).map((p) => ({ name: p.name })),
          body: block(match[2] === 'v' ? statements.slice(0, -1) : statements),
          comments: [],
        })
      );
    }
  }
  const recovered = rewrite(
    {
      ...normalized,
      definitions,
      functions: normalized.functions.slice(count),
    },
    restore
  );
  if (
    !sameMeaning(lowerMachineObjects(recovered).functions, normalized.functions)
  ) {
    invalid();
  }
  return recovered;
}
