import { node, walk } from '../meta/tree.js';

// Rust's insert is overloaded (including Vec::insert). Infer a map
// receiver from a constructor, or a detached insert with a text key.
const constructor = (call) =>
  call?.kind === 'Call' &&
  [
    'HashMap::new',
    'std::collections::HashMap::new',
    'BTreeMap::new',
    'std::collections::BTreeMap::new',
  ].includes(call.callee) &&
  call.arguments.length === 0;

export function rustMaps(program) {
  const bound = new Set();
  const maps = new Set();
  walk(program, (item) => {
    if (item.kind === 'Declaration' || item.kind === 'Parameter') {
      bound.add(item.name);
      if (constructor(item.value)) {
        maps.add(item.name);
      }
    }
  });
  return (call) => {
    if (call.kind !== 'Call') {
      return undefined;
    }
    if (constructor(call)) {
      return node('CollectionCall', {
        operation: 'map-create',
        arguments: [],
        native: true,
      });
    }
    if (!call.callee.endsWith('.insert') || call.arguments.length !== 2) {
      return undefined;
    }
    const receiver = call.callee.slice(0, -7);
    if (
      !maps.has(receiver) &&
      (bound.has(receiver) || call.arguments[0].kind !== 'Text')
    ) {
      return undefined;
    }
    return node('CollectionCall', {
      operation: 'map-set',
      arguments: [node('Name', { name: receiver }), ...call.arguments],
      native: true,
    });
  };
}

export function moduleImports(imports) {
  return imports.flatMap((item) => {
    const mod = /^mod (\w+)$/u.exec(item);
    if (mod) {
      return [`import * as ${mod[1]} from "./${mod[1]}.js";`];
    }
    const path = /^use crate::((?:\w+::)+)(\w+)$/u.exec(item);
    return path
      ? [
          `import { ${path[2]} } from "./${path[1].slice(0, -2).replaceAll('::', '/')}.js";`,
        ]
      : [];
  });
}

// Recognize the direct updates emitted for Rust maps. A different block
// can bind the same name to something else. A set used as a value returns
// the Map in JavaScript, whereas insert returns the previous value in Rust.
export function javascriptMaps(program) {
  let shadowed = program.imports.some((line) =>
    /\bMap\b/u.test(line.split(' from ')[0])
  );
  let constructed = false;
  walk(program, (item) => {
    if (item.kind === 'Call' && item.callee === 'new Map') {
      constructed = true;
    }
    if (
      ['Declaration', 'Parameter', 'Function', 'Assignment'].includes(
        item.kind
      ) &&
      item.name === 'Map'
    ) {
      shadowed = true;
    }
  });
  return constructed && !shadowed ? readJavascriptMap : undefined;
}

function readJavascriptMap(item) {
  if (
    item.kind === 'Call' &&
    item.callee === 'new Map' &&
    !item.arguments.length
  ) {
    return node('CollectionCall', {
      operation: 'map-create',
      arguments: [],
      native: true,
    });
  }
  if (item.kind !== 'Block') {
    return undefined;
  }
  readMapUpdates(item.statements);
  return item;
}

function readMapUpdates(statements) {
  const maps = new Set();
  for (const statement of statements) {
    if (statement.kind === 'Assignment') {
      maps.delete(statement.name);
    }
    if (
      statement.kind === 'Declaration' &&
      statement.value?.native &&
      statement.value.operation === 'map-create'
    ) {
      maps.add(statement.name);
    }
    const call = statement.expression;
    if (
      statement.kind !== 'Evaluate' ||
      call.kind !== 'Call' ||
      !call.callee.endsWith('.set') ||
      call.arguments.length !== 2
    ) {
      continue;
    }
    const receiver = call.callee.slice(0, -4);
    if (maps.has(receiver)) {
      statement.expression = node('CollectionCall', {
        operation: 'map-set',
        native: true,
        arguments: [node('Name', { name: receiver }), ...call.arguments],
      });
    }
  }
}

// Invert just the local module spellings emitted by moduleImports.
export function rustImports(imports) {
  return imports.flatMap((item) => {
    const mod = /^import \* as ([A-Za-z_]\w*) from "\.\/(\w+)\.js"$/u.exec(
      item
    );
    if (mod && mod[1] === mod[2]) {
      return [`mod ${mod[1]};`];
    }
    const path =
      /^import \{ ([A-Za-z_]\w*) \} from "\.\/([A-Za-z_]\w*(?:\/[A-Za-z_]\w*)*)\.js"$/u.exec(
        item
      );
    return path
      ? [`use crate::${path[2].replaceAll('/', '::')}::${path[1]};`]
      : [];
  });
}
