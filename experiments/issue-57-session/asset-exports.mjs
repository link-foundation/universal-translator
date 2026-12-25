// Only a primitive JSON string can be folded here. A record or array
// would require an identity shared with every importer of the asset.
import { readModules, formatModules } from './module-links.mjs';
import { isDeepStrictEqual } from 'node:util';
import { Link } from 'links-notation';
import { reference, references } from '../../js/src/meta/links.js';
import { reaches } from '../../js/src/meta/ontology.js';
import { portableRecordName } from '../../js/src/formal/record-model.js';
import { parseModule } from '../issue-32/source-obligations.mjs';
import { translateLazyAsset } from './lazy-asset-exports.mjs';
import { linkModules, readSource } from './module-bindings.mjs';

const profile = 'text-asset-module';
const field = (key, ...values) =>
  new Link(
    key,
    values.map((v) => new Link(v))
  );
const json = JSON.stringify;
const quoted = (s) =>
  s.split("'").length > s.split('"').length
    ? json(s)
    : `'${s.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;
const assetPath = /^(?:\.\.\/){3}(data\/runtime\/[a-z][a-z0-9-]*\.json)$/u;
const validName = (name) =>
  portableRecordName(name) && /^[a-z][a-zA-Z0-9]*$/u.test(name);

function joinedText(call) {
  return (
    call?.callee?.object?.type === 'ArrayExpression' &&
    call.callee.property?.name === 'join' &&
    call.arguments[0]?.value === '\n'
  );
}

function jsBindings(source) {
  const { program } = parseModule(source, 'module.js');
  const [joined, asset] = program.body;
  const declaration = joined?.declaration?.declarations?.[0];
  const call = declaration?.init;
  const spec = asset?.specifiers?.[0];
  if (
    program.body.length !== 2 ||
    joined.type !== 'ExportNamedDeclaration' ||
    !joinedText(call) ||
    spec?.local?.name !== 'default' ||
    !asset.source
  ) {
    return;
  }
  return {
    name: declaration.id.name,
    lines: call.callee.object.elements.map((item) => item?.value),
    alias: spec.exported.name,
    path: asset.source.value,
  };
}

function rustBindings(source) {
  const header =
    /^#\[allow\(non_upper_case_globals\)\]\npub const ([a-zA-Z0-9]+): &str = concat!\(\n((?: {4}"[^\n]*\n)+)\);\n\nmod asset \{\n {4}const INPUT: &str = include_str!\(("[^\n]*")\);\n/u.exec(
      source
    );
  const alias =
    /\n {4}pub const DEFAULT: &str = ("[^\n]*");\n\}\npub use self::asset::DEFAULT as ([a-zA-Z0-9]+);\n$/u.exec(
      source
    );
  if (!header || !alias) {
    return;
  }
  const lines = header[2]
    .trimEnd()
    .split('\n')
    .map((line) =>
      JSON.parse(
        line
          .trim()
          .replace(/, "\\n",$/u, '')
          .replace(/,$/u, '')
      )
    );
  return {
    name: header[1],
    lines,
    alias: alias[2],
    text: JSON.parse(alias[1]),
    path: JSON.parse(header[3]),
  };
}

function supported(value) {
  return (
    typeof value === 'string' &&
    value.isWellFormed() &&
    !/[\p{Cc}\u2028\u2029]/u.test(value.replaceAll(/[\n\t]/gu, ''))
  );
}

function validBindings({ name, alias, lines }) {
  return (
    lines.length > 0 &&
    lines.every((v) => supported(v) && !v.includes('\n')) &&
    validName(name) &&
    validName(alias) &&
    name !== alias
  );
}

function snapshot(path, load) {
  const target = assetPath.exec(path)?.[1];
  if (!target) {
    return;
  }
  const raw = load(target);
  const text = JSON.parse(raw);
  if (supported(text) && raw === `${json(text)}\n`) {
    return text;
  }
}

function read(source, language, load) {
  const js = language === 'javascript';
  const docs = [];
  for (const line of source.split('\n')) {
    const prefix = js ? '// ' : '//! ';
    if (!line.startsWith(prefix)) {
      break;
    }
    docs.push(line.slice(prefix.length));
  }
  const body = source.split('\n').slice(docs.length).join('\n');
  const bindings = js ? jsBindings(source) : rustBindings(body);
  if (!bindings) {
    return;
  }
  const { name, lines, alias, path } = bindings;
  if (!docs.length || !validBindings(bindings)) {
    return;
  }
  const text = snapshot(path, load);
  if (text === undefined || (!js && text !== bindings.text)) {
    return;
  }
  const tree = [
    new Link(profile, [
      field('documentation', ...docs),
      new Link('static-text-export', [
        field('name', name),
        field('ArrayLiteral', ...lines),
        field('separator', '\n'),
      ]),
      new Link('module-reexport', [
        field('name', alias),
        field('module-asset-import', path, 'default', 'json'),
        field('Text', text),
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
  const [documentation, local, asset] = readModules(meta)[0].values;
  const docs = references(documentation.values).map(
    (text) => (js ? '// ' : '//! ') + text
  );
  const name = reference(local.values[0].values);
  const lines = references(local.values[1].values);
  const separator = reference(local.values[2].values);
  const alias = reference(asset.values[0].values);
  const [path] = references(asset.values[1].values);
  const text = reference(asset.values[2].values);
  if (js) {
    return [
      ...docs,
      `export const ${name} = [`,
      ...lines.map((line) => `  ${quoted(line)},`),
      `].join(${json(separator).replaceAll('"', "'")});`,
      '',
      `export { default as ${alias} } from ${quoted(path)} with { type: 'json' };`,
      '',
    ].join('\n');
  }
  const parts = lines.map(
    (line, i) =>
      `    ${json(line)},${i + 1 < lines.length ? ` ${json(separator)},` : ''}`
  );
  return `${docs.join('\n')}
#[allow(non_upper_case_globals)]
pub const ${name}: &str = concat!(
${parts.join('\n')}
);

mod asset {
    const INPUT: &str = include_str!(${json(path)});
    const EXPECTED: &str = ${json(`${json(text)}\n`)};
    const _: () = {
        assert!(INPUT.len() == EXPECTED.len());
        let mut i = 0;
        while i < INPUT.len() {
            assert!(INPUT.as_bytes()[i] == EXPECTED.as_bytes()[i]);
            i += 1;
        }
    };
    pub const DEFAULT: &str = ${json(text)};
}
pub use self::asset::DEFAULT as ${alias};
`;
}

export function translateAssetModule(
  source,
  language,
  path,
  load = readSource
) {
  if (
    !/^(?:js|rust)\/src\/formal\/[a-z][a-z0-9_-]*\.(?:js|rs)$/u.test(path) ||
    !['javascript', 'rust'].includes(language) ||
    !source.includes('data/runtime/') ||
    !reaches(profile, 'module-export')
  ) {
    return;
  }
  const js = language === 'javascript';
  const cache = new Map();
  const get = (target) => {
    if (!cache.has(target)) {
      cache.set(target, load(target));
    }
    return cache.get(target);
  };
  try {
    const meta = read(source, language, get);
    if (!meta) {
      return translateLazyAsset(source, language, (path) =>
        snapshot(path, get)
      );
    }
    const output = emit(meta, !js);
    const other = js ? 'rust' : 'javascript';
    if (read(output, other, get) !== meta) {
      return;
    }
    if (!verifiedExports(js ? source : output, path, get)) {
      return;
    }
    return { meta, output, profile };
  } catch {
    return undefined;
  }
}

function verifiedExports(module, path, get) {
  const graph = linkModules([path], (target) =>
    target === path ? module : get(target)
  );
  const record = graph.get(path);
  const { name, alias } = jsBindings(module);
  const [request] = record.requests;
  const origin = record.exports.get(alias);
  return (
    record.exports.size === 2 &&
    record.exports.get(name)?.path === path &&
    request?.concept === 'module-asset-import' &&
    origin?.path === request.target &&
    origin.name === '*default*'
  );
}
