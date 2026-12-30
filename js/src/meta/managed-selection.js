// The host passes a fixed array of string-keyed maps. Array bounds signal
// exhaustion, leaving null available as an ordinary projected value.
import instructions from '../../../data/runtime/managed-selection.json' with { type: 'json' };

const jvmHeader = '.class public Selection\n.super java/util/AbstractList';
const cilHeader =
  '.assembly extern mscorlib {}\n.assembly Selection {}\n.class public auto ansi Selection extends [mscorlib]System.Object\n{';

function backend(id, { input, row, key }, eager) {
  const jvm = id === 'jvm';
  const op = (name) => instructions[name][jvm ? 0 : 1];
  const type = op(eager ? 'values' : 'rows');
  const name = `table_${input}`;
  const lookup = `lookup_${row}`;
  const field = jvm
    ? `Selection/${name} ${type}`
    : `${type} Selection::${name}`;
  const signature = jvm
    ? `${lookup}(Ljava/util/Map;)Ljava/lang/Object;`
    : `${lookup}(class [mscorlib]System.Collections.IDictionary)`;
  const dynamic = {
    load: jvm ? `getfield ${field}` : `ldfld ${field}`,
    store: jvm ? `putfield ${field}` : `stfld ${field}`,
    project: jvm
      ? `invokestatic Selection/${signature}`
      : `call object Selection::${signature}`,
    key: `${jvm ? 'ldc' : 'ldstr'} "${key}"`,
  };
  const methods = jvm
    ? {
        init: `public <init>(${op('rows')})V`,
        lookup: `private static ${signature}`,
        size: 'public size()I',
        get: 'public get(I)Ljava/lang/Object;',
      }
    : {
        init: `public specialname rtspecialname instance void .ctor(${op('rows')})`,
        lookup: `private static object ${signature}`,
        size: "public instance int32 'size'()",
        get: "public instance object 'get'(int32)",
      };
  const lines = jvm
    ? [jvmHeader, `.field private ${name} ${type}`]
    : [cilHeader, `.field private ${type} ${name}`];
  function method(kind, ops) {
    lines.push('', `.method ${methods[kind]}${jvm ? '' : ' cil managed'}`);
    if (jvm) {
      lines.push(
        '.limit stack 4',
        `.limit locals ${kind === 'init' && eager ? 3 : 2}`
      );
    } else {
      lines.push('{', '.maxstack 4');
      if (kind === 'init' && eager) {
        lines.push('.locals init (int32)');
      }
    }
    for (const opcode of ops) {
      for (const line of (dynamic[opcode] ?? op(opcode)).split('\n')) {
        lines.push(`    ${line}`);
      }
    }
    lines.push(jvm ? '.end method' : '}');
  }
  return { method, finish: () => `${lines.join('\n')}${jvm ? '' : '\n}'}\n` };
}

export function managedProjection(slots, eager, id) {
  if (
    ![slots.input, slots.row].every((x) =>
      /^[A-Za-z][A-Za-z0-9_]*$/u.test(x)
    ) ||
    !/^[A-Za-z_][A-Za-z0-9_ ]*$/u.test(slots.key)
  ) {
    return;
  }
  const { method, finish } = backend(id, slots, eager);
  const init = ['this', 'init', 'this', 'rowsArg'];
  if (eager) {
    init.push(
      'length',
      'allocate',
      'store',
      'zero',
      'saveIndex',
      'loop',
      'index',
      'rowsArg',
      'length',
      'endIfGe',
      'this',
      'load',
      'index',
      'rowsArg',
      'index',
      'read',
      'project',
      'write',
      'increment',
      'repeat',
      'done'
    );
  } else {
    init.push('store');
  }
  method('init', [...init, 'return']);
  method('lookup', ['rowArg', 'key', 'field', 'returnValue']);
  method('size', ['this', 'load', 'length', 'returnSize']);
  method('get', [
    'this',
    'load',
    'indexArg',
    'read',
    ...(eager ? [] : ['project']),
    'returnValue',
  ]);
  return finish();
}

export function readManagedProjection(source, id) {
  if (!source.startsWith(id === 'jvm' ? jvmHeader : cilHeader)) {
    return;
  }
  const input = / table_([A-Za-z][A-Za-z0-9_]*)/u.exec(source)?.[1];
  const row = / lookup_([A-Za-z][A-Za-z0-9_]*)\(/u.exec(source)?.[1];
  const key = /(?:ldc|ldstr) "([A-Za-z_][A-Za-z_0-9 ]*)"/u.exec(source)?.[1];
  if (!input || !row || !key) {
    return;
  }
  const slots = { input, row, key };
  const eager = source.includes('    Loop:');
  if (managedProjection(slots, eager, id) === source) {
    return { ...slots, eager };
  }
}
