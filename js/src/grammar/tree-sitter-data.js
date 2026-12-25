import { formatNested, Link } from 'links-notation';
import {
  linkFields,
  parseLinks,
  readRelations,
  relation,
  reference,
} from '../meta/links.js';

const isObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function valueLink(value) {
  if (Array.isArray(value)) {
    return relation('array', value.map(valueLink));
  }
  if (isObject(value)) {
    return relation('object', propertyLinks(value));
  }
  if (value === null) {
    return new Link('null');
  }
  return relation(typeof value, [
    new Link(Object.is(value, -0) ? '-0' : String(value)),
  ]);
}

function propertyLinks(object) {
  return Object.entries(object).map(([key, value]) =>
    relation(key, [valueLink(value)])
  );
}

function readValue({ id, values }) {
  switch (id) {
    case 'object':
      return readProperties(values);
    case 'array':
      return values.map(readValue);
    case 'string':
      return reference(values);
    case 'number':
    case 'boolean': {
      const value = JSON.parse(reference(values));
      if (typeof value === id && (id !== 'number' || Number.isFinite(value))) {
        return value;
      }
      break;
    }
    case 'null':
      if (values.length === 0) {
        return null;
      }
      break;
  }
  throw new Error(`Invalid Tree-sitter data value ${id}`);
}

function readProperties(links, grammarRoot = false) {
  return Object.fromEntries(
    [...linkFields(links)].map(([key, values]) => {
      if (grammarRoot && key === 'rules') {
        return [key, readProperties(values)];
      }
      if (values.length !== 1) {
        throw new Error(`Expected one value for Tree-sitter property ${key}`);
      }
      return [key, readValue(values[0])];
    })
  );
}

function readDocument(source, id) {
  const [document, ...rest] = readRelations(parseLinks(source));
  if (rest.length || document?.id !== id) {
    throw new Error(`Expected one ${id} document`);
  }
  return document.values;
}

function checkData(grammar, nodeTypes) {
  if (
    !isObject(grammar) ||
    typeof grammar.name !== 'string' ||
    !grammar.name ||
    !isObject(grammar.rules) ||
    !Object.keys(grammar.rules).length
  ) {
    throw new Error('Expected grammar.json with a name and a rules object');
  }
  if (
    !Array.isArray(nodeTypes) ||
    nodeTypes.some(
      (node) =>
        !isObject(node) ||
        typeof node.type !== 'string' ||
        typeof node.named !== 'boolean'
    )
  ) {
    throw new Error(
      'Expected the node-types.json array of named/anonymous types'
    );
  }
}

/** Import both Tree-sitter JSON documents without lowering their syntax. */
export function importTreeSitterData(grammarJson, nodeTypesJson) {
  const grammar = JSON.parse(grammarJson);
  const nodeTypes = JSON.parse(nodeTypesJson);
  checkData(grammar, nodeTypes);
  const properties = Object.entries(grammar).map(([key, value]) =>
    relation(key, key === 'rules' ? propertyLinks(value) : [valueLink(value)])
  );
  const nodes = nodeTypes.map((node) => relation('node', propertyLinks(node)));
  return {
    grammar: `${formatNested([new Link('tree-sitter-grammar', properties)])}\n`,
    nodeTypes: `${formatNested([new Link('tree-sitter-node-types', nodes)])}\n`,
  };
}

/** Read the Links Notation sources back into Tree-sitter generator data. */
export function readTreeSitterData(grammarSource, nodeTypesSource) {
  const grammar = readProperties(
    readDocument(grammarSource, 'tree-sitter-grammar'),
    true
  );
  const nodeTypes = readDocument(nodeTypesSource, 'tree-sitter-node-types').map(
    ({ id, values }) => {
      if (id !== 'node') {
        throw new Error('Expected a node link');
      }
      return readProperties(values);
    }
  );
  checkData(grammar, nodeTypes);
  return { grammar, nodeTypes };
}
