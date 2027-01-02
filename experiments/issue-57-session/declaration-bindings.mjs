// Resolve type-only edges without evaluating the imported modules. A package
// class is an opaque associated type, never a substitute implementation.
import { readModules } from './module-links.mjs';
import { posix } from 'node:path';
import { portableRecordName } from '../../js/src/formal/record-model.js';
import { parseModule } from '../issue-32/source-obligations.mjs';

function check(value) {
  if (!value) {
    throw new SyntaxError('Unresolved declaration binding');
  }
}

function packageClass(pkg, name, load) {
  const version = JSON.parse(load('package.json')).dependencies?.[pkg];
  check(/^\d+\.\d+\.\d+$/u.test(version));
  const root = `node_modules/${pkg}/`;
  const manifest = JSON.parse(load(`${root}package.json`));
  check(manifest.name === pkg && manifest.version === version);
  const types = manifest.exports?.['.']?.import?.types;
  check(/^\.\/[a-z-]+\.d\.ts$/u.test(types));
  const path = root + types.slice(2);
  const file = parseModule(load(path), path);
  const [ambient] = file.program.body;
  check(
    file.program.body.length === 1 &&
      ambient.type === 'TSModuleDeclaration' &&
      ambient.declare &&
      ambient.body?.type === 'TSModuleBlock' &&
      ambient.id.value === pkg
  );
  const matches = ambient.body.body.filter(
    (item) =>
      item.type === 'ExportNamedDeclaration' &&
      item.declaration?.id?.name === name
  );
  check(
    matches.length === 1 &&
      matches[0].declaration.type === 'ClassDeclaration' &&
      !matches[0].declaration.typeParameters
  );
}

function checkLocal(path, spec, name, resolve) {
  const target = posix.join(
    posix.dirname(path),
    spec.replace(/\.js$/u, '.d.ts')
  );
  check(target.startsWith('js/src/'));
  const dependency = resolve(target);
  check(
    dependency &&
      readModules(dependency.meta)[0].values.some(
        (item) =>
          ['Interface', 'MapAlias', 'TagAlias'].includes(item.id) &&
          item.values[0].id === name
      )
  );
}

export function importKind(spec) {
  if (/^[a-z]+(?:-[a-z]+)*$/u.test(spec)) {
    return 'package';
  }
  check(
    /^(?:\.\/|(?:\.\.\/)+)(?:[a-z]+(?:-[a-z]+)*\/)*[a-z]+(?:-[a-z]+)*\.js$/u.test(
      spec
    )
  );
  check(
    spec
      .slice(0, -3)
      .split('/')
      .every(
        (part) =>
          part.startsWith('.') || portableRecordName(part.replaceAll('-', '_'))
      )
  );
  return 'local';
}

function references(item, name) {
  return item.id === 'Reference'
    ? item.values[0].id === name
    : item.values.some((child) => references(child, name));
}

export function checkImports(items, path, load, resolve) {
  let declarations = false;
  let external = false;
  for (const { id, values } of items) {
    if (id !== 'TypeImport') {
      declarations = true;
      continue;
    }
    check(
      !declarations &&
        /^js\/src\/(?:[a-z][a-z-]*\/)+[a-z][a-z-]*\.d\.ts$/u.test(path)
    );
    const [name, spec] = values.map((v) => v.id);
    check(items.some((item) => references(item, name)));
    if (importKind(spec) === 'local') {
      checkLocal(path, spec, name, resolve);
    } else {
      check(!external);
      packageClass(spec, name, load);
      external = true;
    }
  }
  check(declarations);
}

export function rustPath(spec) {
  const parts = spec.slice(0, -3).split('/');
  if (parts[0] === '.') {
    parts.shift();
  }
  return [
    'super',
    ...parts.map((part) =>
      part === '..' ? 'super' : part.replaceAll('-', '_')
    ),
  ].join('::');
}

export function jsPath(path) {
  const parts = path.split('::').slice(1);
  if (parts[0] !== 'super') {
    parts.unshift('.');
  }
  return `${parts
    .map((part) => (part === 'super' ? '..' : part.replaceAll('_', '-')))
    .join('/')}.js`;
}
