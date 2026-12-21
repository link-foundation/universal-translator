// The mutable subset uses dense lists, string fields and ordered own
// properties with non-index keys. No getters, prototypes or side effects.
// A Rust thread is one module instance. Each exported cell has stable
// identity. Projections replay pure literal initializers, never the public
// cells, so first access after mutation still observes the original index.
import { Link } from 'links-notation';
import { references } from '../../js/src/meta/links.js';
import { neutralName, spellName } from '../../js/src/formal/names.js';
import { portableRecordName } from '../../js/src/formal/record-model.js';

export const runtime = `mod properties {
    pub struct Entries<T>(Vec<(String, T)>);
    impl<T> Entries<T> {
        pub fn new() -> Self {
            Self(Vec::new())
        }
        pub fn get(&self, key: &str) -> Option<&T> {
            self.0.iter().find(|(k, _)| k == key).map(|(_, v)| v)
        }
        pub fn set(&mut self, key: String, value: T) {
            if let Some((_, current)) = self.0.iter_mut().find(|(k, _)| k == &key) {
                *current = value;
            } else {
                self.0.push((key, value));
            }
        }
        pub fn remove(&mut self, key: &str) -> Option<T> {
            let at = self.0.iter().position(|(k, _)| k == key)?;
            Some(self.0.remove(at).1)
        }
        pub fn entries(&self) -> &[(String, T)] {
            &self.0
        }
    }
}`;

const link = (id, ...values) =>
  new Link(
    id,
    values.map((v) => (typeof v === 'string' ? new Link(v) : v))
  );
const unique = (items) => new Set(items).size === items.length;
const camel = (id) => spellName(id, 'camel');
const snake = (id) => spellName(id, 'snake');
const upper = (id) => snake(id).toUpperCase();
const quoted = (text) => `'${text}'`;
const atom = (value) => /^[a-z][a-zA-Z0-9-]*$/u.test(value);
const local = (value) =>
  /^[a-z]+$/u.test(value) &&
  portableRecordName(value) &&
  !['result', 'std', 'properties'].includes(value);
function requireShape(ok) {
  if (!ok) {
    throw new SyntaxError('Unsupported mutable table');
  }
}
function binding(name) {
  const id = neutralName(name);
  requireShape(
    /^[a-z]+(?:-[a-z]+)*$/u.test(id) &&
      !['then', 'properties', 'std'].includes(id) &&
      portableRecordName(camel(id)) &&
      portableRecordName(snake(id))
  );
  return id;
}

function readRows(name, body, js) {
  const pattern = js
    ? /\{\s*(\w+): '([\w-]+)',\s*(\w+): \[([^\]]*)\],\s*(\w+): '([\w-]+)'/gu
    : /Row \{ (\w+): "([\w-]+)"\.into\(\), (\w+): Rc::new\(RefCell::new\(vec!\[([^\]]*)\]\)\), (\w+): "([\w-]+)"\.into\(\)/gu;
  const matches = [...body.matchAll(pattern)];
  requireShape(matches.length);
  const [, text, , list, , tag] = matches[0];
  const fields = [text, list, tag];
  requireShape(fields.every(local) && unique(fields));
  const rows = matches.map(([, , key, , values, , value]) => {
    const keys = Array.from(values.matchAll(/['"]([\w-]+)['"]/gu), (m) => m[1]);
    requireShape(atom(key) && atom(value) && keys.every(atom));
    return link('row', key, link('keys', ...keys), value);
  });
  return link('mutable-rows', name, link('fields', ...fields), ...rows);
}

function readProperties(name, body, js) {
  const pattern = js
    ? /\/\/ ([^\n]+)|(\w+): '([\w-]+)'/gu
    : /\/\/ ([^\n]+)|result\.set\("(\w+)"\.into\(\), "([\w-]+)"\.into\(\)\);/gu;
  const keys = [];
  const entries = Array.from(body.matchAll(pattern), ([, note, key, value]) => {
    if (note) {
      return link('documentation', note);
    }
    requireShape(atom(key) && atom(value));
    keys.push(key);
    return link('pair', key, value);
  });
  requireShape(keys.length && unique(keys));
  return link('mutable-properties', name, ...entries);
}

function projection(name, body, js) {
  const flip = js
    ? /\.\.\.Object\.entries\((\w+)\), \.\.\.Object\.entries\((\w+)\)\]\.map\(\n +\(\[(\w+), (\w+)\]/u
    : /for \((\w+), (\w+)\) in initial_(\w+)\(\)\.entries\(\)\.iter\(\)\.chain\(initial_(\w+)\(\)\.entries\(\)\)/u;
  const found = flip.exec(body);
  if (found) {
    const [first, second, key, value] = js
      ? found.slice(1)
      : [found[3], found[4], found[1], found[2]];
    requireShape(key !== value && local(key) && local(value));
    return link(
      'inverse-snapshot',
      name,
      binding(first),
      binding(second),
      key,
      value
    );
  }
  const project = js
    ? /(\w+)\.(?:flatMap|map)\(\((\w+), (\w+)\) =>\s*(?:\[)?\w+\.(\w+)/u
    : /for \((\w+), (\w+)\) in (\w+)::initial\(\)\.iter\(\)\.enumerate\(\) \{\n +(?:result\.set\(|for \w+ in )\w+\.borrow\(\)\.(\w+)/u;
  const match = project.exec(body);
  requireShape(match);
  const [from, item, index, field] = js
    ? match.slice(1)
    : [match[3], match[2], match[1], match[4]];
  const child = (
    js ? /\.map\(\((\w+)\) =>/u : /for (\w+) in \w+\.borrow/u
  ).exec(body)?.[1];
  const locals = child ? [item, index, child] : [item, index];
  requireShape(unique(locals) && locals.every(local));
  const args = [name, binding(from), field, item, index];
  return child
    ? link('flattened-index-snapshot', ...args, child)
    : link('index-snapshot', ...args);
}

export function mutableDeclaration(body, js) {
  if (js) {
    const head = /^export const (\w+) = (\S+)/u.exec(body);
    requireShape(head);
    const [, name, init] = head;
    const id = binding(name);
    if (init === '[') {
      return readRows(id, body, true);
    }
    if (init === '{') {
      return readProperties(id, body, true);
    }
    return projection(id, body, true);
  }
  const head = /pub static ([A-Z_]+):/u.exec(body);
  requireShape(head);
  const id = binding(head[1].toLowerCase());
  if (body.startsWith('mod ')) {
    return readRows(id, body, false);
  }
  if (body.startsWith('fn initial_')) {
    return readProperties(id, body, false);
  }
  return projection(id, body, false);
}

function jsRow([text, list, tag], key, keys, value) {
  const fields = [
    `${text}: ${quoted(key)}`,
    `${list}: [${keys.map(quoted).join(', ')}]`,
    `${tag}: ${quoted(value)}`,
  ];
  const line = `  { ${fields.join(', ')} },`;
  if (line.length <= 80) {
    return line;
  }
  if (fields[1].length + 5 > 80) {
    fields[1] = `${list}: [\n${keys
      .map((v) => `      ${quoted(v)},\n`)
      .join('')}    ]`;
  }
  return `  {\n${fields.map((s) => `    ${s},\n`).join('')}  },`;
}

function emitRows([name, fields, ...rows], js) {
  const id = name.id;
  const [text, list, tag] = references(fields.values);
  const lines = rows.map(({ values: [key, keys, value] }) => {
    const strings = references(keys.values);
    if (js) {
      return jsRow([text, list, tag], key.id, strings, value.id);
    }
    const items = strings.map((v) => `"${v}".into()`).join(', ');
    return `            Rc::new(RefCell::new(Row { ${text}: "${key.id}".into(), ${list}: Rc::new(RefCell::new(vec![${items}])), ${tag}: "${value.id}".into() })),`;
  });
  if (js) {
    return `export const ${camel(id)} = [\n${lines.join('\n')}\n];`;
  }
  const ns = snake(id);
  return `mod ${ns} {
    use std::{cell::RefCell, rc::Rc};
    pub struct Row {
        pub ${text}: String,
        pub ${list}: Rc<RefCell<Vec<String>>>,
        pub ${tag}: String,
    }
    impl From<(String, Rc<RefCell<Vec<String>>>, String)> for Row {
        fn from(fields: (String, Rc<RefCell<Vec<String>>>, String)) -> Self {
            Self { ${text}: fields.0, ${list}: fields.1, ${tag}: fields.2 }
        }
    }
    pub type Rows = Vec<Rc<RefCell<Row>>>;
    pub fn initial() -> Rows {
        vec![
${lines.join('\n')}
        ]
    }
}
thread_local! {
    pub static ${upper(id)}: std::cell::RefCell<${ns}::Rows> = std::cell::RefCell::new(${ns}::initial());
}`;
}

function emitProperties([name, ...entries], js) {
  const id = name.id;
  const lines = entries.map(({ id: kind, values }) => {
    const [key, value] = references(values);
    if (kind === 'documentation') {
      return `// ${key}`;
    }
    return js
      ? `${key}: '${value}'`
      : `result.set("${key}".into(), "${value}".into());`;
  });
  if (js) {
    const single = `export const ${camel(id)} = { ${lines.join(', ')} };`;
    if (single.length <= 80 && !lines.some((s) => s.startsWith('//'))) {
      return single;
    }
    return `export const ${camel(id)} = {\n${lines.map((s) => `  ${s}${s.startsWith('//') ? '' : ','}`).join('\n')}\n};`;
  }
  return `fn initial_${snake(id)}() -> properties::Entries<String> {
    let mut result = properties::Entries::new();
${lines.map((s) => `    ${s}`).join('\n')}
    result
}
thread_local! {
    pub static ${upper(id)}: std::cell::RefCell<properties::Entries<String>> = std::cell::RefCell::new(initial_${snake(id)}());
}`;
}

function project(id, type, code) {
  return `thread_local! {
    pub static ${upper(id)}: std::cell::RefCell<properties::Entries<${type}>> = {
        let mut result = properties::Entries::new();
${code}
        std::cell::RefCell::new(result)
    };
}`;
}

function inverse([id, first, second, key, value], js, resolve) {
  resolve(first, 'mutable-properties');
  resolve(second, 'mutable-properties');
  if (js) {
    return `export const ${camel(id)} = Object.fromEntries(
  [...Object.entries(${camel(first)}), ...Object.entries(${camel(second)})].map(
    ([${key}, ${value}]) => [${value}, ${key}]
  )
);`;
  }
  return project(
    id,
    'String',
    `        for (${key}, ${value}) in initial_${snake(first)}().entries().iter().chain(initial_${snake(second)}().entries()) {
            result.set(${value}.clone(), ${key}.clone());
        }`
  );
}

function indexed([id, from, field, item, index, child], js, resolve) {
  const columns = resolve(from, 'mutable-rows')[1].values;
  requireShape(field === columns[child ? 1 : 0].id);
  if (js) {
    const expression = child
      ? `flatMap((${item}, ${index}) =>
    ${item}.${field}.map((${child}) => [${child}, ${index}])
  )`
      : `map((${item}, ${index}) => [${item}.${field}, ${index}])`;
    return `export const ${camel(id)} = Object.fromEntries(\n  ${camel(from)}.${expression}\n);`;
  }
  const put = child
    ? `for ${child} in ${item}.borrow().${field}.borrow().iter() {
                result.set(${child}.clone(), ${index});
            }`
    : `result.set(${item}.borrow().${field}.clone(), ${index});`;
  return project(
    id,
    'usize',
    `        for (${index}, ${item}) in ${snake(from)}::initial().iter().enumerate() {
            ${put}
        }`
  );
}

export function emitMutable({ id, values }, js, resolve) {
  switch (id) {
    case 'mutable-rows':
      return emitRows(values, js);
    case 'mutable-properties':
      return emitProperties(values, js);
    case 'inverse-snapshot':
      return inverse(references(values), js, resolve);
    default:
      return indexed(references(values), js, resolve);
  }
}
