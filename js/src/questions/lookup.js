// A lookup is a question about a named property. The binding is selected
// only after the target is known. Both runtimes read the same templates.
import context from '../../../data/translation/question-context.json' with { type: 'json' };
import templates from '../../../data/translation/questions.json' with { type: 'json' };
import { block, name, node } from '../meta/tree.js';

const identifier = /^[a-zA-Z][a-zA-Z0-9]{0,63}$/u;
const aliases = new Map([
  ['json', 'jsonpath'],
  ['yaml', 'yq'],
  ['xml', 'xpath'],
  ['lino', 'links'],
]);
const profile = (id) => id.replace(/^minimal-/u, '').split('-')[0];
const language = (to) => aliases.get(to) ?? to.split('@')[0];
const own = (map, key) => (Object.hasOwn(map, key) ? map[key] : undefined);

// SQL also has a full grammar. These projection dialects take one lookup.
export const lookupDialect = (id) =>
  id !== 'sql' && (aliases.has(id) || Object.hasOwn(templates.queries, id));

export function validPath(path) {
  const parts = path?.split('.');
  return (
    parts?.length === 2 &&
    parts.every(
      (part) =>
        identifier.test(part) && !['constructor', 'prototype'].includes(part)
    )
  );
}

function fill(template, path) {
  const [model, field] = path.split('.');
  return template.replaceAll('@m', model).replaceAll('@f', field);
}

// Parse only the two fields, then require *all* uses and literals to match.
// A changed method body is never explained as though it were still ours.
function matchTemplate(template, source) {
  if (!template || !source.startsWith(template.split('@')[0])) {
    return undefined;
  }
  let rest = source;
  const fields = {};
  for (const piece of template.split(/(@[mf])/u)) {
    if (piece === '@m' || piece === '@f') {
      const value = /^[a-zA-Z][a-zA-Z0-9]{0,63}/u.exec(rest)?.[0];
      if (!value) {
        return undefined;
      }
      fields[piece] = value;
      rest = rest.slice(value.length);
    } else {
      if (!rest.startsWith(piece)) {
        return undefined;
      }
      rest = rest.slice(piece.length);
    }
  }
  const path = `${fields['@m']}.${fields['@f']}`;
  return !rest && fill(template, path) === source ? path : undefined;
}

function englishPath(source) {
  const text = source.toLowerCase();
  for (const [path, title] of Object.entries(context.names)) {
    if (text === title.toLowerCase()) {
      return path;
    }
  }
  const hardware =
    /^(?:which|what) (cpu|gpu|processor|graphics card)(?: model)? (?:does (?:your|my|this|the) (?:machine|computer) have|(?:your|my|this|the) (?:machine|computer) has|do (?:i|you) have|is installed)\?$/u.exec(
      text
    );
  if (hardware) {
    return ['cpu', 'processor'].includes(hardware[1])
      ? 'machine.cpu'
      : 'machine.gpu';
  }
  const selector = /^What is ([a-z0-9]+\.[a-z0-9]+)\?$/iu.exec(source);
  if (selector && validPath(selector[1])) {
    return selector[1];
  }
  const of = /^what is (?:the )?([a-z0-9]+) of (?:the )?([a-z0-9]+)\?$/u.exec(
    text
  );
  if (
    of &&
    ![
      'type',
      'source',
      'documentation',
      'kind',
      'details',
      'length',
      'size',
    ].includes(of[1]) &&
    validPath(`${of[2]}.${of[1]}`)
  ) {
    return `${of[2]}.${of[1]}`;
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
  const question = context.names[path] ?? `What is ${path}?`;
  const details =
    context.bindings.find(
      (item) => item.path === path && Object.hasOwn(item.code, binding)
    )?.description ??
    own(context.services, binding)?.description ??
    (own(templates.queries, binding)
      ? `It selects ${path} from the supplied data source using ${binding}.`
      : `It reads ${
          path
        } from the supplied model or lookup API and returns the selected value.`);
  return `A function which answers the question “${question}” ${details}`;
}

function readEnglish(source) {
  const prefix = 'A function which answers the question “';
  if (!source.startsWith(prefix)) {
    const path = englishPath(source);
    return path ? lookupProgram(path) : undefined;
  }
  const question = source.slice(prefix.length).split('”')[0];
  const path = englishPath(question);
  if (!path) {
    return undefined;
  }
  const bindings = [
    'model',
    ...Object.keys(context.services),
    ...Object.keys(templates.queries),
    ...context.bindings
      .filter((item) => item.path === path)
      .flatMap((item) => Object.keys(item.code)),
  ];
  const binding = bindings.find(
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
    const path = matchTemplate(sentence, source);
    return path ? lookupProgram(path) : undefined;
  }
  for (const { path, code } of context.bindings) {
    if (own(code, id) === source) {
      return lookupProgram(path, id);
    }
  }
  for (const [api, { code }] of Object.entries(context.services)) {
    const path = matchTemplate(own(code, id), source);
    if (path) {
      return lookupProgram(path, api);
    }
  }
  const query = own(templates.queries, id);
  const path = matchTemplate(query ?? own(templates.model, id), source);
  return path ? lookupProgram(path, query ? id : 'model') : undefined;
}

export function writeLookup({ path, binding }, to, api) {
  // A projection over a supplied model must keep reading that model even
  // when the destination also offers a local system implementation.
  api ??= own(templates.queries, binding)
    ? 'model'
    : ['model', 'web', 'program'].includes(binding)
      ? binding
      : 'auto';
  const id = language(to);
  const natural = profile(id);
  const sentence = own(context.natural, natural);
  if (sentence) {
    return `${
      natural === 'english' ? description(path, binding) : fill(sentence, path)
    }\n`;
  }
  const query = own(templates.queries, id);
  if (query) {
    return `${fill(query, path)}\n`;
  }
  const native = context.bindings.find(
    (item) =>
      item.path === path &&
      (api === 'auto' || item.api === api) &&
      Object.hasOwn(item.code, id)
  );
  if (native) {
    return `${native.code[id]}\n`;
  }
  const template =
    api === 'model' || api === 'auto'
      ? own(templates.model, id)
      : own(own(context.services, api)?.code ?? {}, id);
  if (!template) {
    throw new Error(`No ${api} binding for ${path} in ${to}`);
  }
  return `${fill(template, path)}\n`;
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
