import { linkFields, reference } from '../../js/src/meta/links.js';
import { readSource } from './module-bindings.mjs';

export const annotationOperations = new Set([
  'tree-rewrite-import',
  'integer-precision',
  'annotate-numbers',
]);

// Bind a tree traversal to the paired repository implementations. The
// import is relative to the meta directory and has no user-supplied path.
export function annotationPeer(path, language) {
  const js = language === 'javascript';
  const pattern = js
    ? /^js\/src\/meta\/([a-z][a-z0-9-]*)\.js$/u
    : /^rust\/src\/meta\/([a-z][a-z0-9_]*)\.rs$/u;
  const name = pattern.exec(path)?.[1];
  if (!name || name === 'tree') {
    return undefined;
  }
  return js
    ? `rust/src/meta/${name.replaceAll('-', '_')}.rs`
    : `js/src/meta/${name.replaceAll('_', '-')}.js`;
}

function verifiedTrees(path, language, load) {
  const modules = ['js/src/meta/tree.js', 'rust/src/meta/tree.rs'];
  return (
    annotationPeer(path, language) &&
    modules.every((file) => load(file) === readSource(file))
  );
}

// Every visitor must use a classifier from this module. Link names use
// neutral spelling, but labels are literal data. A field used both as a
// string key and a binding must be a single word in both languages.
export function bindAnnotations(collect, path, language, load) {
  try {
    const items = collect();
    const [header, ...functions] = items;
    if (
      header.id !== 'tree-rewrite-import' ||
      !verifiedTrees(path, language, load)
    ) {
      return undefined;
    }
    const names = new Set(['rewrite']);
    const classifiers = new Set();
    const visitors = [];
    for (const { id, values } of functions) {
      const fields = linkFields(values);
      const get = (key) => reference(fields.get(key));
      const name = get('name');
      if (names.has(name)) {
        return undefined;
      }
      names.add(name);
      if (id === 'integer-precision') {
        classifiers.add(name);
      } else if (id === 'annotate-numbers') {
        visitors.push(get);
      } else {
        return undefined;
      }
    }
    const used = new Set();
    for (const get of visitors) {
      const classify = get('classify');
      const tag = get('tag');
      const scope = new Set([...names, get('tree'), get('current'), tag]);
      if (
        !classifiers.has(classify) ||
        scope.size !== names.size + 3 ||
        !/^[a-z]+$/u.test(tag) ||
        ['kind', 'type', 'value'].includes(tag)
      ) {
        return undefined;
      }
      used.add(classify);
    }
    return used.size && used.size === classifiers.size ? items : undefined;
  } catch {
    return undefined;
  }
}
