// The experiment works with a local field view. On the wire only the
// document root has an ID. Repeated operations refer to their concepts.
import { Link, formatNested } from 'links-notation';
import {
  parseLinks,
  readRelations,
  relation,
} from '../../js/src/meta/links.js';

function encode(link) {
  return link.values.length ? relation(link.id, link.values.map(encode)) : link;
}

export function formatModules(records) {
  const root =
    records.length === 1 ? records[0] : new Link('module-graph', records);
  return formatNested([new Link(root.id, root.values.map(encode))]);
}

export function readModules(source) {
  const roots = readRelations(parseLinks(source));
  return roots.length === 1 && roots[0].id === 'module-graph'
    ? roots[0].values
    : roots;
}

// Language variants are relations. Their children are ordered tuples of
// literals and capture names, so keep those anonymous tuples intact.
function readVariant(variant) {
  if (variant.id !== null) {
    return variant;
  }
  const [language, ...lines] = variant.values;
  return new Link(language.id, lines);
}

export function readLayouts(source) {
  const readRule = (rule) => new Link(rule.id, rule.values.map(readVariant));
  return parseLinks(source).map(
    ({ id, values }) => new Link(id, values.map(readRule))
  );
}
