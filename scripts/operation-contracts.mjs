// Follow the member -> meaning -> result links. Only the remaining ABI
// information (argument labels, ownership and concrete spellings) is local.
import assert from 'node:assert/strict';
import {
  linkFields,
  parseLinks,
  readRelations,
  reference,
  references,
} from '../js/src/meta/links.js';
import {
  librarySpellings,
  ontology,
  reaches,
} from '../js/src/meta/ontology.js';

function values(id, key) {
  return ontology()
    .get(id)
    ?.keys.find((entry) => entry.key === key)?.values;
}

function take(fields, key) {
  const links = fields.get(key) ?? [];
  fields.delete(key);
  return links;
}

function integer(links, limit) {
  const number = Number(reference(links));
  assert(Number.isSafeInteger(number) && number >= 0 && number < limit);
  return number;
}

function flag(fields, key) {
  if (!fields.has(key)) {
    return {};
  }
  const word = reference(take(fields, key));
  assert(['true', 'false'].includes(word), key);
  return { [key]: word === 'true' };
}

function resultType(links) {
  const type = reference(links);
  assert(reaches(type, 'type'), `Unknown type ${type}`);
  return type;
}

function io(kind, name, fields) {
  const parameters = references(take(fields, 'parameters'));
  const types = values(kind, 'signatureParameters');
  assert.equal(new Set(parameters).size, parameters.length);
  if (types) {
    assert.equal(parameters.length, types.length, kind);
  }
  const [signature] = values(kind, 'yields') ?? [];
  const result = signature ?? resultType(take(fields, 'result'));
  const row = {
    name,
    parameters,
    result,
    ...flag(fields, 'machine'),
    ...flag(fields, 'stream'),
    ...flag(fields, 'filesystem'),
  };
  if (fields.has('rustType')) {
    row.rustType = reference(take(fields, 'rustType'));
  }
  if (fields.has('borrows')) {
    const names = references(take(fields, 'borrows'));
    row.borrows =
      names.length === 1 && names[0] === 'none'
        ? []
        : names.map((role) => {
            assert(
              parameters.includes(role),
              `Unknown parameter ${kind}.${role}`
            );
            return parameters.indexOf(role);
          });
  }
  return row;
}

function collection(fields) {
  const arity = integer(take(fields, 'arity'), Infinity);
  const links = take(fields, 'result');
  const result = reference(links) === 'element' ? 'element' : resultType(links);
  const row = { arity, result };
  if (fields.has('access')) {
    row.access = reference(take(fields, 'access'));
    assert(['read', 'write'].includes(row.access));
  }
  if (fields.has('stores')) {
    assert.equal(row.access, 'write');
    row.stores = integer(take(fields, 'stores'), arity);
  }
  return { ...row, ...flag(fields, 'key') };
}

export function contracts(source) {
  const root = linkFields(readRelations(parseLinks(source)));
  assert.deepEqual([...root.keys()], ['operations']);
  const rows = { io: {}, collection: {} };
  for (const [member, links] of linkFields(root.get('operations'))) {
    assert(reaches(member, 'library-member'), `Unknown member ${member}`);
    const [name, ...aliases] = librarySpellings(member, 'common-call');
    const [kind, ...others] = values(member, 'means') ?? [];
    assert(name && kind && !aliases.length && !others.length, member);
    const fields = linkFields(links);
    const shared = kind === 'CollectionCall';
    const target = shared ? rows.collection : rows.io;
    const key = shared ? name : kind;
    assert(!Object.hasOwn(target, key), member);
    target[key] = shared ? collection(fields) : io(kind, name, fields);
    assert.deepEqual([...fields.keys()], [], `Unexpected fields on ${member}`);
  }
  return rows;
}
