// Acyclic definitions reference earlier Meta nodes. Expansion copies the
// tree, so a use can bind its own names without mutating another expansion.
import { linkFields, parseLinks, readRelations, reference } from './links.js';
import { ontologySources } from './ontology-sources.js';
import { node, rewrite } from './tree.js';

function operations(document) {
  const source = ontologySources[`${document}.lino`];
  const [root, ...rest] = readRelations(parseLinks(source));
  if (root?.id !== document || rest.length) {
    throw new Error(`Expected one ${document} document`);
  }
  const definitions = new Map();
  function expand({ id, values }) {
    if (!values.length) {
      if (!definitions.has(id)) {
        throw new Error(`Unknown operation ${id}`);
      }
      return definitions.get(id);
    }
    const item = node(id);
    for (const [field, children] of linkFields(values)) {
      if (['statements', 'arguments'].includes(field)) {
        item[field] = children.map(expand);
      } else if (['name', 'variable', 'operator', 'type'].includes(field)) {
        item[field] = reference(children);
      } else if (field === 'mutable') {
        item[field] = reference(children) === 'true';
      } else if (id === 'Number' && field === 'value') {
        item[field] = Number(reference(children));
      } else if (children.length === 1) {
        item[field] = expand(children[0]);
      } else {
        throw new Error(`Expected one node in ${id}.${field}`);
      }
    }
    return item;
  }
  for (const [name, links] of linkFields(root.values)) {
    if (links.length !== 1) {
      throw new Error(`Expected one definition of ${name}`);
    }
    definitions.set(name, expand(links[0]));
  }
  return definitions;
}

const documents = new Map();
export const streamOperation = (key, bindings) =>
  bind('stream-operations', key, bindings);
export const arrayOperation = (key, bindings) =>
  bind('array-operations', key, bindings);

function bind(document, key, bindings) {
  if (!documents.has(document)) {
    documents.set(document, operations(document));
  }
  const definitions = documents.get(document);
  return rewrite(definitions.get(key), (item) => {
    for (const field of ['name', 'variable']) {
      if (item[field] === undefined) {
        continue;
      }
      if (!Object.hasOwn(bindings, item[field])) {
        throw new Error(`Unbound ${item[field]} in ${key}`);
      }
      item[field] = bindings[item[field]];
    }
    return item;
  });
}
