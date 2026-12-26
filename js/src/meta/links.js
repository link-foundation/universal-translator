import { Link, Parser, formatBinaryDocument } from 'links-notation';

export function parseLinks(source) {
  return new Parser().parse(source, { syntax: false });
}

// In a relation, the first reference names the relationship. Keep this
// projection separate from parsing: an arbitrary anonymous tuple (e.g. a
// grammar pattern) need not be a relation. Old named fields still work.
export function readRelations(links) {
  return links.map(({ id, values }) => {
    const [head] = values;
    if (id === null && head && head.id !== null && !head.values.length) {
      return new Link(head.id, readRelations(values.slice(1)));
    }
    return new Link(id, readRelations(values));
  });
}

export function relation(name, links) {
  return new Link(null, [new Link(name), ...links]);
}

// Only a named link with children defines an ID. Leaf references, including
// aliases of the same quoted spelling, can occur any number of times.
export function checkDefinitions(links) {
  const definitions = new Map();
  function visit(children, path) {
    for (const [index, { id, values }] of children.entries()) {
      if (!values.length) {
        continue;
      }
      const here = `${path}/${id ?? ''}[${index}]`;
      if (id !== null) {
        if (definitions.has(id)) {
          throw new Error(
            `Multiple definitions of ${JSON.stringify(id)} at ${definitions.get(id)} and ${here}. Use a reference for a repeated relation.`
          );
        }
        definitions.set(id, here);
      }
      visit(values, here);
    }
  }
  visit(links, '');
}

export function linkFields(values) {
  const fields = new Map();
  for (const { id, values: children } of values) {
    if (id === null || fields.has(id)) {
      throw new Error(`Expected a unique field name, received ${id}`);
    }
    fields.set(id, children);
  }
  return fields;
}

export function references(values) {
  return values.map(({ id, values: children }) => {
    if (id === null || children.length) {
      throw new Error('Expected a reference');
    }
    return id;
  });
}

export function reference(values) {
  if (values?.length !== 1) {
    throw new Error('Expected exactly one reference');
  }
  return references(values)[0];
}

export function namedLinks(values, name) {
  return values.map((link) => {
    if (link.id !== name) {
      throw new Error(`Expected a ${name} link`);
    }
    return link.values;
  });
}

export function formatRecord(id, fields) {
  return formatBinaryDocument([
    relation(
      id,
      Object.entries(fields).map(([name, value]) =>
        relation(name, [new Link(String(value))])
      )
    ),
  ]);
}
