// A lookup is a question about a named property. The binding is selected
// only after the target is known. Both runtimes read the same question graph.
import { catalog as context, recognize, render, validPath } from './catalog.js';
import { block, name, node } from '../meta/tree.js';

const aliases = new Map(Object.entries(context.aliases));
const profile = (id) => id.replace(/^minimal-/u, '').split('-')[0];
const language = (to) => aliases.get(to) ?? to.split('@')[0];
const own = (map, key) => (Object.hasOwn(map, key) ? map[key] : undefined);

// SQL also has a full grammar. These projection dialects take one lookup.
export const lookupDialect = (id) =>
  id !== 'sql' && (aliases.has(id) || Object.hasOwn(context.queries, id));

export { validPath };

export function isQuestionApi(api) {
  return (
    api === 'model' ||
    api === 'auto' ||
    (typeof api === 'string' &&
      (Object.hasOwn(context.services, api) ||
        context.bindings.some((item) => item.api === api)))
  );
}

function englishPath(source) {
  const text = source.toLowerCase();
  for (const [path, title] of Object.entries(context.names)) {
    if (text === title.toLowerCase()) {
      return path;
    }
  }
  if (context.readings.has(text)) {
    return context.readings.get(text);
  }
  const selector = /^What is ([a-z0-9.]+)\?$/iu.exec(source);
  if (selector && validPath(selector[1])) {
    return selector[1];
  }
  const of = /^what is (.+)\?$/u.exec(text);
  if (of) {
    const parts = of[1].split(' of ').map((word) => word.replace(/^the /u, ''));
    const [field] = parts;
    const path = parts.reverse().join('.');
    if (
      ![
        'type',
        'source',
        'documentation',
        'kind',
        'details',
        'length',
        'size',
      ].includes(field) &&
      parts.every((part) => !part.includes('.')) &&
      validPath(path)
    ) {
      return path;
    }
  }
  return undefined;
}

export function lookupProgram(path, sourceMember = 'auto') {
  if (!validPath(path)) {
    throw new Error('Expected a model.field lookup');
  }
  const expression = node('Question', {
    aspect: 'lookup',
    subject: name(path),
    sourceMember,
  });
  return node('Program', {
    comments: [],
    imports: [],
    functions: [],
    mainComments: [],
    main: block([node('Evaluate', { expression })]),
  });
}

export function lookupOf(meta) {
  const statements = meta?.main?.statements;
  if (
    statements?.length !== 1 ||
    ['functions', 'definitions', 'imports', 'comments', 'mainComments'].some(
      (key) => meta[key]?.length
    )
  ) {
    return undefined;
  }
  const { kind, expression } = statements[0];
  if (
    kind !== 'Evaluate' ||
    expression?.kind !== 'Question' ||
    expression.aspect !== 'lookup' ||
    expression.subject?.kind !== 'Name'
  ) {
    return undefined;
  }
  const path = expression.subject.name;
  if (!validPath(path)) {
    throw new Error('Invalid lookup path');
  }
  return { path, binding: expression.sourceMember ?? 'auto' };
}

function description(path, binding) {
  const { phrases } = context;
  const title = context.names[path] ?? render(phrases.question, path);
  const details =
    context.bindings.find(
      (item) => item.path === path && Object.hasOwn(item.code, binding)
    )?.description ??
    own(context.services, binding)?.description ??
    render(
      own(context.queries, binding) ? phrases.query : phrases.model,
      path,
      { binding }
    );
  return render(phrases.summary, path, { title, details });
}

function answerBindings(path) {
  return [
    'model',
    ...Object.keys(context.services),
    ...Object.keys(context.queries),
    ...context.bindings
      .filter((item) => item.path === path)
      .flatMap((item) => Object.keys(item.code)),
  ];
}

function localizedDescription(sentence, natural, path, binding) {
  const summary = render(sentence, path);
  const native = context.bindings.find(
    (item) => item.path === path && Object.hasOwn(item.code, binding)
  );
  const template = native && own(context.phrases, `${natural}.native`);
  if (template) {
    return `${summary} ${render(template, path, { binding: native.sources[binding] })}`;
  }
  const key =
    native?.details ?? (own(context.queries, binding) ? 'query' : binding);
  const details = own(context.phrases, `${natural}.${key}`);
  return details ? `${summary} ${render(details, path, { binding })}` : summary;
}

function readLocalized(sentence, natural, source) {
  for (const path of Object.keys(context.names)) {
    const title = own(context.phrases, `${natural}.${path}`);
    if (title && render(title) === source) {
      return lookupProgram(path);
    }
  }
  const question = own(context.phrases, `${natural}.question`);
  const direct = recognize(question, source) ?? recognize(sentence, source);
  if (direct) {
    return lookupProgram(direct);
  }
  // Match the complete explanation before trusting its data source.
  const path = recognize(sentence, source, true);
  const binding =
    path &&
    answerBindings(path).find(
      (candidate) =>
        localizedDescription(sentence, natural, path, candidate) === source
    );
  return binding ? lookupProgram(path, binding) : undefined;
}

function readEnglish(source) {
  const prefix = render(context.phrases.prefix);
  if (!source.startsWith(prefix)) {
    const path = englishPath(source);
    return path ? lookupProgram(path) : undefined;
  }
  const question = source.slice(prefix.length).split('”')[0];
  const path = englishPath(question);
  if (!path) {
    return undefined;
  }
  const binding = answerBindings(path).find(
    (candidate) => description(path, candidate) === source
  );
  return binding ? lookupProgram(path, binding) : undefined;
}

export function readLookup(text, from) {
  if (text.length > 4096) {
    return undefined;
  }
  const source = text.trim();
  const id = language(from);
  const natural = profile(id);
  const sentence = own(context.natural, natural);
  if (sentence) {
    if (natural === 'english') {
      return readEnglish(source);
    }
    return readLocalized(sentence, natural, source);
  }
  for (const { path, code } of context.bindings) {
    if (own(code, id) && render(code[id], path) === source) {
      return lookupProgram(path, id);
    }
  }
  for (const [api, { code }] of Object.entries(context.services)) {
    const path = recognize(own(code, id), source);
    if (path) {
      return lookupProgram(path, api);
    }
  }
  return readProjection(source, id);
}

function readProjection(source, id) {
  const query = own(context.queries, id);
  const path =
    recognize(query ?? own(context.model, id), source) ??
    recognize(own(context.nestedQueries, id), source);
  if (path && query && render(queryRule(path, id), path) !== source) {
    return undefined;
  }
  return path ? lookupProgram(path, query ? id : 'model') : undefined;
}

function queryRule(path, id) {
  const nested = path.split('.').length > 2 && own(context.nestedQueries, id);
  return nested || own(context.queries, id);
}

// A natural description can be the first destination, before the caller
// picks a programming language. Prefer the known implementation, then
// the first matching catalog binding, just as for a code destination.
function explanationBinding(path, binding, api) {
  if (api === undefined || api === 'auto') {
    return binding;
  }
  const candidates = context.bindings.filter(
    (item) => item.path === path && item.api === api
  );
  if (candidates.some((item) => Object.hasOwn(item.code, binding))) {
    return binding;
  }
  if (candidates.length) {
    // Match the ordered keys of the Rust catalog.
    return Object.keys(candidates[0].code).sort()[0];
  }
  if (api === 'model' || Object.hasOwn(context.services, api)) {
    return api;
  }
  throw new Error(`No ${api} binding for ${path}`);
}

export function writeLookup({ path, binding }, to, api) {
  const id = language(to);
  const natural = profile(id);
  const sentence = own(context.natural, natural);
  if (sentence) {
    binding = explanationBinding(path, binding, api);
    return `${
      natural === 'english'
        ? description(path, binding)
        : localizedDescription(sentence, natural, path, binding)
    }\n`;
  }
  const query = own(context.queries, id);
  if (query) {
    if (![undefined, 'model', 'auto'].includes(api)) {
      throw new Error(`No ${api} binding for ${path} in ${to}`);
    }
    return `${render(queryRule(path, id), path)}\n`;
  }
  // A projection over a supplied model must keep reading that model even
  // when the destination also offers a local system implementation.
  api ??= own(context.queries, binding)
    ? 'model'
    : binding === 'model' || Object.hasOwn(context.services, binding)
      ? binding
      : 'auto';
  const native = context.bindings.find(
    (item) =>
      item.path === path &&
      (api === 'auto' || item.api === api) &&
      Object.hasOwn(item.code, id)
  );
  if (native) {
    return `${render(native.code[id], path)}\n`;
  }
  const expression =
    api === 'model' || api === 'auto'
      ? own(context.model, id)
      : own(own(context.services, api)?.code ?? {}, id);
  if (!expression) {
    throw new Error(`No ${api} binding for ${path} in ${to}`);
  }
  return `${render(expression, path)}\n`;
}

export function translateQuestion(
  question,
  to,
  { from = 'english', api, path } = {}
) {
  const lookup = lookupOf(
    path ? lookupProgram(path) : readLookup(question, from)
  );
  if (!lookup) {
    throw new Error(
      'Unknown lookup. Provide a model.field path or use discoverQuestion.'
    );
  }
  return writeLookup(lookup, to, api);
}
