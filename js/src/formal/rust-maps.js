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
