// Recursive concept sets are monotone. Start with no members and propagate
// references until a pass adds nothing. No unfolding or source-order limit.
import {
  linkFields,
  parseLinks,
  readRelations,
  reference,
  references,
} from './links.js';

export function bindingValues(links) {
  const fields = linkFields(links);
  for (const key of fields.keys()) {
    if (!['form', 'literal', 'languages'].includes(key)) {
      throw new Error(`Unknown binding field ${key}`);
    }
  }
  const form = reference(fields.get('form'));
  const word = reference(fields.get('literal'));
  const languages = references(fields.get('languages') ?? []);
  if (
    !form.startsWith('bind-') ||
    !word ||
    (fields.has('languages') && !languages.length)
  ) {
    throw new Error(
      'Expected a binding form, spelling and optional language references'
    );
  }
  return [form.slice('bind-'.length), word, ...languages];
}

function expression(link, path, context, depth = 0) {
  const { id, values } = link;
  const here = `${path}/${id}`;
  if (depth > 64 || !values.length) {
    throw new Error(`${here}: invalid definition depth or empty expression`);
  }
  if (id === 'terms' || id === 'include') {
    const names = references(values);
    const index = id === 'terms' ? context.parents : context.sets;
    for (const name of names) {
      if (!index.has(name)) {
        throw new Error(`${here}: ${name} is not defined`);
      }
    }
    return id === 'terms'
      ? () => names
      : () => names.flatMap((name) => [...context.sets.get(name)]);
  }
  if (id === 'union') {
    const parts = values.map((value) =>
      expression(value, here, context, depth + 1)
    );
    return () => parts.flatMap((part) => part());
  }
  if (id === 'children' && values.length === 1) {
    const parents = expression(values[0], here, context, depth + 1);
    return () => parents().flatMap((name) => context.children.get(name) ?? []);
  }
  throw new Error(`${here}: unknown expression or invalid arity`);
}

export function resolveDefinitions(source, parents) {
  const [document, ...rest] = readRelations(parseLinks(source));
  if (
    document?.id !== 'definitions' ||
    rest.length ||
    !document.values.length
  ) {
    throw new Error('Expected a single nonempty definitions document');
  }
  const entries = linkFields(document.values);
  const sets = new Map([...entries.keys()].map((name) => [name, new Set()]));
  const children = childrenOf(parents);
  const expressions = [];
  for (const [name, body] of entries) {
    if (parents.has(name) || body.length !== 1) {
      throw new Error(`${name}: expected one distinct definition`);
    }
    expressions.push([
      sets.get(name),
      expression(body[0], name, { parents, sets, children }),
    ]);
  }
  let changed;
  do {
    changed = false;
    for (const [members, evaluate] of expressions) {
      const size = members.size;
      for (const member of evaluate()) {
        members.add(member);
      }
      changed ||= members.size !== size;
    }
  } while (changed);
  for (const [name, members] of sets) {
    if (!members.size) {
      throw new Error(`${name}: no grounded members`);
    }
  }
  return sets;
}

function childrenOf(parents) {
  const children = new Map();
  for (const [name, parent] of parents) {
    if (name !== parent) {
      if (!children.has(parent)) {
        children.set(parent, []);
      }
      children.get(parent).push(name);
    }
  }
  return children;
}
