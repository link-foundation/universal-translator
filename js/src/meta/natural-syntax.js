import { parseLinks, readRelations } from './links.js';
import { ontologySources } from './ontology-sources.js';
import { reaches } from './ontology.js';

const [document, ...rest] = readRelations(
  parseLinks(ontologySources['natural-syntax.lino'])
);
if (
  document?.id !== 'natural-syntax' ||
  rest.length ||
  !document.values.length
) {
  throw new Error('Expected a single natural-syntax document');
}
const sections = new Map(document.values.map(({ id, values }) => [id, values]));
const derivations = new Map(
  sections.get('derivations').map(({ id, values }) => [id, values[0]])
);

// Compose shared syntax as links. Bindings supply lexical terminals or the
// canonical projection of another definition; no sentence pattern lives here.
export function deriveSyntax(name, bindings) {
  const evaluate = (link, path) => {
    if (path.size > 128) {
      throw new Error('Natural derivation depth limit exceeded');
    }
    const { id, values } = link;
    if (id === 'literal') {
      return values[0].id;
    }
    if (id === 'capture') {
      return `{${values[0].id}}`;
    }
    if (id === 'sequence') {
      return values.map((value) => evaluate(value, path)).join('');
    }
    if (id !== 'reference') {
      throw new Error(`Unknown natural derivation ${id}`);
    }
    const target = values[0].id;
    if (path.has(target)) {
      throw new Error(`Cyclic natural derivation ${target}`);
    }
    const expression = derivations.get(target);
    let text = Object.hasOwn(bindings, target)
      ? bindings[target]
      : expression && evaluate(expression, new Set([...path, target]));
    if (typeof text !== 'string') {
      throw new Error(`Missing natural derivation ${target}`);
    }
    for (const binding of values.slice(1)) {
      text = text.replaceAll(`{${binding.id}}`, `{${binding.values[0].id}}`);
    }
    return text;
  };
  const definition = derivations.get(name);
  if (!definition) {
    throw new Error(`Unknown natural derivation ${name}`);
  }
  return evaluate(definition, new Set([name]));
}

export function technicalSyntax(language, name, captures) {
  return deriveSyntax('operation', {
    'quote-open': language.quotes[0],
    'quote-close': language.quotes[1],
    'operation-name': name,
    'operation-arguments': captures.length
      ? captures
          .map((value) =>
            deriveSyntax('argument', { 'argument-value': `{${value}}` })
          )
          .join('')
      : deriveSyntax('no-arguments', {}),
  });
}
export const definitionAlgebra = new Map(
  sections.get('algebra').map(({ id, values }) => [id, values[0].id])
);
export const productionSchema = new Map(
  sections.get('productions').map(({ id, values }) => {
    const fields = new Map(values.map(({ id, values }) => [id, values]));
    return [
      id,
      {
        meaning: fields.get('means')[0].id,
        evaluate: fields.get('evaluate')?.[0].id,
        required: fields.get('required')[0].id === 'yes',
        captures: new Map(
          fields.get('captures').map(({ id, values }) => [id, values[0].id])
        ),
      },
    ];
  })
);

const captureSorts = new Map();
for (const [key, spec] of productionSchema) {
  if (key === 'note') {
    continue;
  }
  for (const [role, sort] of spec.captures) {
    if (captureSorts.has(role) && captureSorts.get(role) !== sort) {
      throw new Error(`Conflicting natural capture sort ${role}`);
    }
    captureSorts.set(role, sort);
  }
}
export const captureSort = (role) => captureSorts.get(role);
for (const term of [
  ...definitionAlgebra.values(),
  ...[...productionSchema.values()].flatMap((spec) => [
    spec.meaning,
    ...spec.captures.values(),
  ]),
]) {
  if (!reaches(term, 'concept')) {
    throw new Error(
      `Natural syntax term ${term} is not defined by the ontology`
    );
  }
}

export function validateProduction(key, variants) {
  const spec = productionSchema.get(key);
  if (!spec) {
    throw new Error(`Natural definition: undefined production meaning ${key}`);
  }
  for (const text of variants) {
    const captures = [...text.matchAll(/\{([^}]+)\}/gu)].map(
      (match) => match[1]
    );
    if (
      new Set(captures).size !== captures.length ||
      captures.length !== spec.captures.size ||
      captures.some((key) => !spec.captures.has(key))
    ) {
      throw new Error(
        `Natural definition: ${key} needs captures ${[...spec.captures.keys()].join(', ') || '(none)'}`
      );
    }
  }
}
