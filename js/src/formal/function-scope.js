// An implicit assignment first seen in a branch can define a variable
// read after that branch. Keep each initializer in place and use the JS
// function scope only for bindings which cross a block boundary.
import { mapOrigins } from '../translation/source-origins.js';
import { rewrite, walk } from '../meta/tree.js';
import { machineTargets } from './machine-targets.js';

const flatScopes = new Set([
  'python',
  'ruby',
  'php',
  'julia',
  'r',
  'pascal',
  'fortran',
  'bash',
  'matlab',
  ...Object.keys(machineTargets),
]);

function mark(body) {
  const closed = new Set();
  const shared = new Set();
  // walk visits a block after its statements. A fresh declaration in a
  // sibling block takes precedence over that block's previous temporary.
  walk(body, (item) => {
    if (item.kind === 'Block') {
      for (const statement of item.statements) {
        if (statement.kind === 'Declaration') {
          closed.add(statement.name);
        }
      }
    } else if (item.kind === 'Declaration') {
      closed.delete(item.name);
    } else if (
      ['Name', 'Assignment'].includes(item.kind) &&
      closed.has(item.name)
    ) {
      shared.add(item.name);
    }
  });
  return shared.size
    ? rewrite(body, (item) =>
        item.kind === 'Declaration' && shared.has(item.name)
          ? { ...item, functionScoped: true }
          : item
      )
    : body;
}

export function functionScope(program, from, to) {
  if (!['javascript', 'typescript'].includes(to) || !flatScopes.has(from)) {
    return program;
  }
  return {
    ...program,
    functions: mapOrigins(program.functions, (item) => ({
      ...item,
      body: mark(item.body),
    })),
    main: mark(program.main),
  };
}
