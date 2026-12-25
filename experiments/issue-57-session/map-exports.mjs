// A JSON module is an input to module instantiation. The loader enumerates
// its own entries once in Object.entries order and shares the mutable rows.
// Projected text maps are eager snapshots, including last-write-wins keys.
import { readModules, formatModules } from './module-links.mjs';
import { posix } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Link } from 'links-notation';
import { references } from '../../js/src/meta/links.js';
import { neutralName, spellName } from '../../js/src/formal/names.js';
import { portableRecordName } from '../../js/src/formal/record-model.js';
import { reaches } from '../../js/src/meta/ontology.js';
import { linkModules } from './module-bindings.mjs';
import { runtime } from './mutable-tables.mjs';

const profile = 'ordered-map-module';
const camel = (id) => spellName(id, 'camel');
const snake = (id) => spellName(id, 'snake');
const link = (id, ...args) =>
  new Link(
    id,
    args.map((s) => new Link(s))
  );
function requireShape(ok) {
  if (!ok) {
    throw new SyntaxError('Unsupported ordered map module');
  }
}
function binding(name) {
  const id = neutralName(name);
  requireShape(
    /^[a-z]+(?:-[a-z]+)*$/u.test(id) &&
      portableRecordName(camel(id)) &&
      portableRecordName(snake(id)) &&
      !['then', 'load', 'properties', 'std', 'row', 'entry'].includes(id)
  );
  return id;
}
function field(name) {
  requireShape(
    /^[a-z][a-zA-Z]*$/u.test(name) &&
      portableRecordName(name) &&
      !Object.hasOwn(Object.prototype, name)
  );
  return name;
}

// Extract the operands from the two concrete spellings. Re-emission below
// also checks every use, scope, operator, import attribute and statement.
function read(source, js) {
  const header = js
    ? /^import (\w+) from '([^']+)' with \{ type: 'json' \};\n\nexport const (\w+) = new Map\(Object.entries\(/u
    : /\n {4}let (\w+) = load\("([^"]+)"\);\n {4}let (\w+) = \w+;/u;
  const [, local, path, table] = header.exec(source);
  requireShape(/^\.\.\/\.\.\/\.\.\/data\/[a-z][a-z0-9-]*\.json$/u.test(path));
  const asset = binding(local);
  const rows = binding(table);
  requireShape(asset !== rows);
  const steps = [
    link('module-asset-import', asset, path),
    link('ordered-map-entries', rows, asset),
  ];
  const defined = new Set([asset, rows]);
  const pattern = js
    ? /export const (\w+) = new Map\(\n {2}\[\.\.\.(\w+)(?:\.values\(\)\]\n[^\n]*\n {4}\.map\(\(\{ (\w+), (\w+) \}|\]\.map\(\(\[(\w+), (\w+)\])/gu
    : /let mut (\w+) = Entries::new\(\);\n {4}for (?:\(_, entry\) in (\w+)\.entries\(\) \{\n {8}let row = entry.borrow\(\);\n {8}if let Some\(value\) = row.text\("(\w+)"\)[^\n]*\n {12}let key = row.text\("(\w+)"\)|\((\w+), (\w+)\) in (\w+)\.entries\(\))/gu;
  for (const [
    ,
    name,
    base,
    left,
    right,
    key,
    value,
    inverse,
  ] of source.matchAll(pattern)) {
    const target = binding(name);
    const input = binding(base ?? inverse);
    requireShape(!defined.has(target) && defined.has(input) && input !== asset);
    if (left) {
      requireShape(input === rows && left !== right);
      requireShape(!['key', 'value'].includes(target));
      steps.push(
        link(
          'filtered-field-snapshot',
          target,
          input,
          field(js ? left : right),
          field(js ? right : left)
        )
      );
    } else {
      requireShape(input !== rows && binding(key) !== binding(value));
      requireShape(
        ![target, input].includes(binding(key)) &&
          ![target, input].includes(binding(value))
      );
      steps.push(
        link('inverse-snapshot', target, input, binding(key), binding(value))
      );
    }
    defined.add(target);
  }
  requireShape(steps.length > 2);
  const tree = [new Link(profile, steps)];
  const meta = formatModules(tree);
  requireShape(
    isDeepStrictEqual(readModules(meta), tree) && emit(meta, js) === source
  );
  return meta;
}

function emit(meta, js) {
  const [asset, table, ...steps] = readModules(meta)[0].values;
  const [local, path] = references(asset.values);
  const [rows] = references(table.values);
  const operations = steps.map(({ id, values }) => ({
    filter: id === 'filtered-field-snapshot',
    args: references(values),
  }));
  if (js) {
    const updates = operations.map(
      ({ filter, args: [name, input, key, value] }) => {
        const expression = filter
          ? `[...${camel(input)}.values()]
    .filter(({ ${value} }) => ${value})
    .map(({ ${key}, ${value} }) => [${key}, ${value}])`
          : `[...${camel(input)}].map(([${camel(key)}, ${camel(value)}]) => [${camel(value)}, ${camel(key)}])`;
        return `export const ${camel(name)} = new Map(\n  ${expression}\n);\n`;
      }
    );
    return `import ${camel(local)} from '${path}' with { type: 'json' };

export const ${camel(rows)} = new Map(Object.entries(${camel(local)}));

${updates.join('')}`;
  }
  const names = operations.map(({ args }) => snake(args[0]));
  const statements = operations.map(
    ({ filter, args: [name, input, key, value] }) => {
      const body = filter
        ? `for (_, entry) in ${snake(input)}.entries() {
        let row = entry.borrow();
        if let Some(value) = row.text("${value}").filter(|value| !value.is_empty()) {
            let key = row.text("${key}").expect("checked text key");
            ${snake(name)}.set(key.to_owned(), value.to_owned());
        }
    }`
        : `for (${snake(key)}, ${snake(value)}) in ${snake(input)}.entries() {
        ${snake(name)}.set(${snake(value)}.clone(), ${snake(key)}.clone());
    }`;
      return `    let mut ${snake(name)} = Entries::new();\n    ${body}`;
    }
  );
  return `${runtime}
pub use self::properties::Entries;
use std::cell::RefCell;
use std::rc::Rc;

pub trait TextFields {
    fn text(&self, key: &str) -> Option<&str>;
}

pub struct Exports<R> {
    pub ${snake(rows)}: Entries<Rc<RefCell<R>>>,
${names.map((name) => `    pub ${name}: Entries<String>,`).join('\n')}
}

pub fn instantiate<R: TextFields>(load: impl FnOnce(&str) -> Entries<Rc<RefCell<R>>>) -> Exports<R> {
    let ${snake(local)} = load("${path}");
    let ${snake(rows)} = ${snake(local)};
${statements.join('\n')}
    Exports { ${[snake(rows), ...names].join(', ')} }
}
`;
}

function verifiedImport(module, path, meta, load) {
  const [asset, ...steps] = readModules(meta)[0].values;
  const [local, specifier] = references(asset.values);
  const target = posix.join(posix.dirname(path), specifier);
  const raw = load(target);
  const graph = linkModules([path], (id) => {
    requireShape(id === path || id === target);
    return id === path ? module : raw;
  });
  const record = graph.get(path);
  const origin = record.imports.get(camel(local));
  requireShape(origin?.name === '*default*' && origin.path === target);
  for (const step of steps) {
    const [name] = references(step.values);
    requireShape(record.exports.get(camel(name))?.path === path);
  }
  const data = JSON.parse(raw);
  const object = (v) =>
    v !== null && typeof v === 'object' && !Array.isArray(v);
  requireShape(
    object(data) && Object.keys(data).every((key) => key.isWellFormed())
  );
  for (const row of Object.values(data)) {
    requireShape(object(row));
    for (const step of steps) {
      if (step.id === 'filtered-field-snapshot') {
        const [, , key, value] = references(step.values);
        const text = row[value];
        requireShape(
          text === undefined ||
            (typeof text === 'string' && text.isWellFormed())
        );
        if (text) {
          requireShape(typeof row[key] === 'string' && row[key].isWellFormed());
        }
      }
    }
  }
}

export function translateMapModule(source, language, path, load) {
  if (
    !/^(?:js|rust)\/src\/[a-z]+\/[a-z][a-z0-9_-]*\.(?:js|rs)$/u.test(path) ||
    !['javascript', 'rust'].includes(language) ||
    !source.includes('../../../data/') ||
    !source.includes(
      language === 'javascript'
        ? 'new Map(Object.entries('
        : 'pub trait TextFields'
    ) ||
    !reaches(profile, 'module-export')
  ) {
    return;
  }
  try {
    const js = language === 'javascript';
    const meta = read(source, js);
    const output = emit(meta, !js);
    requireShape(read(output, !js) === meta);
    verifiedImport(js ? source : output, path, meta, load);
    return { meta, output, profile };
  } catch {
    return undefined;
  }
}
