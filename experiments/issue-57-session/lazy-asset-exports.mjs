// include_str! embeds a snapshot. Capture its verified primitive value
// during translation, but keep the first-call JSON parse and shared cache.
import { readModules, formatModules } from './module-links.mjs';
import { isDeepStrictEqual } from 'node:util';
import { Link } from 'links-notation';
import { reference, references } from '../../js/src/meta/links.js';
import { reaches } from '../../js/src/meta/ontology.js';
import { portableRecordName } from '../../js/src/formal/record-model.js';
import { parseModule } from '../issue-32/source-obligations.mjs';

const json = JSON.stringify;
const field = (key, ...values) =>
  new Link(
    key,
    values.map((value) => new Link(value))
  );
const profile = 'lazy-text-asset';

function rustBindings(body) {
  const match =
    /^pub\(crate\) const ([A-Z][A-Z_0-9]*): &str = r##"([\s\S]*?)"##;\n\npub\(crate\) fn ([a-z][a-z0-9_]*)\(\) -> &'static str \{\n {4}static ([A-Z][A-Z_0-9]*): /u.exec(
      body
    );
  if (!match) {
    return;
  }
  const dependency =
    /\n {8}serde_json::from_str\(include_str!\(("[^"\n]*")\)\)\n {12}\.expect\(("[^\n]*")\)\n/u.exec(
      body.slice(match[0].length)
    );
  if (!dependency) {
    return;
  }
  const [, constant, text, getter, cache] = match;
  return {
    constant,
    text,
    getter,
    cache,
    path: JSON.parse(dependency[1]),
    message: JSON.parse(dependency[2]),
  };
}

function cacheHandler(accessor) {
  const branch = accessor?.declaration?.body?.body?.[0];
  return branch?.consequent?.body?.[0]?.handler;
}

function jsBindings(body) {
  const { program } = parseModule(body, 'module.js');
  const [value, snapshot, state, accessor] = program.body;
  const binding = value?.declaration?.declarations?.[0];
  const entry = snapshot?.declarations?.[0]?.init?.properties?.[0];
  const handler = cacheHandler(accessor);
  if (!binding || !entry || !handler) {
    return;
  }
  return {
    constant: binding.id.name,
    text: binding.init.value,
    getter: accessor.declaration.id.name,
    cache: state.declarations[0].id.name,
    path: entry.key.value,
    message: handler.body.body[0].argument.arguments[0].value,
  };
}

function valid({ constant, text, getter, cache, message }) {
  return (
    [constant, cache].every(
      (name) => /^[A-Z][A-Z_0-9]*$/u.test(name) && name !== 'JSON'
    ) &&
    constant !== cache &&
    portableRecordName(getter) &&
    /^[a-z][a-z0-9_]*$/u.test(getter) &&
    !['snapshot', 'undefined', 'then'].includes(getter) &&
    typeof text === 'string' &&
    text.isWellFormed() &&
    !text.includes('"##') &&
    !text.includes('\r') &&
    typeof message === 'string' &&
    message.isWellFormed() &&
    !/[\p{Cc}]/u.test(message)
  );
}

function read(source, js, snapshot) {
  const lines = source.split('\n');
  const docs = [];
  const prefix = js ? '// ' : '//! ';
  for (const line of lines) {
    if (!line.startsWith(prefix)) {
      break;
    }
    docs.push(line.slice(prefix.length));
  }
  const body = lines.slice(docs.length + (docs.length ? 1 : 0)).join('\n');
  const bindings = js ? jsBindings(body) : rustBindings(body);
  if (!bindings || !valid(bindings)) {
    return;
  }
  const { constant, text, getter, cache, path, message } = bindings;
  const value = snapshot(path);
  if (value === undefined) {
    return;
  }
  const tree = [
    new Link('module', [
      ...(docs.length ? [field('documentation', ...docs)] : []),
      new Link('static-text-export', [
        field('name', constant),
        field('Text', text),
      ]),
      new Link('module-export', [
        field('name', getter),
        new Link('module-state', [
          field('name', cache),
          field('module-asset-import', path, 'json'),
          field('Text', value),
          field('expect', message),
        ]),
        field('Return', cache),
      ]),
    ]),
  ];
  const meta = formatModules(tree);
  if (
    !isDeepStrictEqual(readModules(meta), tree) ||
    emit(meta, js) !== source
  ) {
    return;
  }
  return meta;
}

function emit(meta, js) {
  const items = readModules(meta)[0].values;
  const [local, accessor] = items.slice(-2);
  const docs = references(items.length === 3 ? items[0].values : [])
    .map((text) => `${js ? '//' : '//!'} ${text}\n`)
    .join('');
  const head = docs ? `${docs}\n` : '';
  const constant = reference(local.values[0].values);
  const text = reference(local.values[1].values);
  const getter = reference(accessor.values[0].values);
  const [name, asset, content, diagnostic] = accessor.values[1].values;
  const cache = reference(name.values);
  const path = json(references(asset.values)[0]);
  const raw = json(`${json(reference(content.values))}\n`);
  const message = json(reference(diagnostic.values));
  const result = reference(accessor.values[2].values);
  if (js) {
    return `${head}export const ${constant} = ${json(text)};

const snapshot = { [${path}]: ${raw} };
let ${cache};

export function ${getter}() {
  if (${cache} === undefined) {
    try {
      ${cache} = JSON.parse(snapshot[${path}]);
    } catch (cause) {
      throw new Error(${message}, { cause });
    }
  }
  return ${result};
}
`;
  }
  return `${head}pub(crate) const ${constant}: &str = r##"${text}"##;

pub(crate) fn ${getter}() -> &'static str {
    static ${cache}: std::sync::LazyLock<String> = std::sync::LazyLock::new(|| {
        serde_json::from_str(include_str!(${path}))
            .expect(${message})
    });
    &${result}
}
`;
}

export function translateLazyAsset(source, language, snapshot) {
  if (
    ![
      'module-export',
      'module-state',
      'module-asset-import',
      'static-text-export',
    ].every((name) => reaches(name, 'source-capability'))
  ) {
    return;
  }
  const js = language === 'javascript';
  const meta = read(source, js, snapshot);
  if (!meta) {
    return;
  }
  const output = emit(meta, !js);
  if (read(output, !js, snapshot) !== meta) {
    return;
  }
  return { meta, output, profile };
}
