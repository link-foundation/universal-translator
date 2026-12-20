// Only registered sibling files in both module trees may be paired.
// A star is safe for a complete one-binding dependency. A second export,
// an import or any initialization besides freezing the literal rejects it.
import { posix } from 'node:path';
import { createGrammarTranslator } from '../../js/src/translator.js';
import { spellName } from '../../js/src/formal/names.js';
import { portableRecordName } from '../../js/src/formal/record-model.js';
import { parseModule } from '../issue-32/source-obligations.mjs';
import { translateStaticModule } from '../issue-32/static-module.mjs';
import { linkModules } from './module-bindings.mjs';

export const reexports = new Set([
  'static-alias-reexport',
  'static-named-reexport',
  'static-star-reexport',
]);

function unique(pairs, language, path) {
  const matches = pairs.filter((pair) => pair[language] === path);
  return matches.length === 1 ? matches[0] : undefined;
}

function siblings(owner, pair) {
  const javascript = posix.basename(pair.javascript, '.js');
  const rust = posix.basename(pair.rust, '.rs');
  if (
    !/^[a-z][a-z0-9-]*$/u.test(javascript) ||
    !/^[a-z][a-z0-9_]*$/u.test(rust) ||
    !portableRecordName(rust) ||
    pair.javascript !==
      posix.join(posix.dirname(owner.javascript), `${javascript}.js`) ||
    pair.rust !== posix.join(posix.dirname(owner.rust), `${rust}.rs`)
  ) {
    return undefined;
  }

  return { javascript, rust };
}

export function staticResolver(path, language, modules, load) {
  const pairs = Array.from(modules, ([javascript, rust]) => ({
    javascript,
    rust,
  }));
  const owner = unique(pairs, language, path);
  const validOwner =
    owner &&
    !['mod.rs', 'lib.rs', 'main.rs'].includes(posix.basename(owner.rust)) &&
    unique(pairs, 'rust', owner.rust) === owner;
  const sources = new Map();
  const expected = new Map();
  const resolve = (fields) => {
    if (!validOwner) {
      return false;
    }
    const suffix = language === 'rust' ? '.rs' : '.js';
    const target = posix.join(
      posix.dirname(path),
      fields.get(language) + suffix
    );
    const pair = unique(pairs, language, target);
    if (!pair || pair === owner || unique(pairs, 'rust', pair.rust) !== pair) {
      return false;
    }
    const names = siblings(owner, pair);
    if (!names) {
      return false;
    }
    // Multiple aliases would expose reference identity across bindings.
    if (sources.has(pair.javascript)) {
      return false;
    }

    const source = load(pair.javascript);
    if (typeof source !== 'string') {
      return false;
    }
    const file = parseModule(source, pair.javascript);
    const generated = translateStaticModule(file, createGrammarTranslator());
    if (!generated || generated !== load(pair.rust)) {
      return false;
    }
    sources.set(pair.javascript, source);
    const graph = linkModules([pair.javascript], (file) => sources.get(file));
    const bindings = graph.get(pair.javascript).exports;
    const [symbol] = bindings.keys();
    if (
      bindings.size !== 1 ||
      (fields.has('symbol') && fields.get('symbol') !== symbol)
    ) {
      return false;
    }
    fields.set('symbol', symbol);
    fields.set('javascript', names.javascript);
    fields.set('rust', names.rust);
    const name = fields.has('alias')
      ? spellName(fields.get('alias'), 'camel')
      : symbol;
    expected.set(name, { target: pair.javascript, symbol });
    return true;
  };
  function matches(source) {
    const graph = linkModules([owner.javascript], (file) =>
      file === owner.javascript ? source : sources.get(file)
    );
    const entry = graph.get(owner.javascript);
    if (entry.ambiguous.length) {
      return false;
    }
    for (const [name, { target, symbol }] of expected) {
      const origin = entry.exports.get(name);
      if (
        !origin ||
        origin.external ||
        origin.path !== target ||
        origin.name !== symbol
      ) {
        return false;
      }
    }
    return true;
  }
  return { resolve, matches };
}
