import { discoverQuestion } from '../questions/discovery.js';
import { checkRequest, checkRules, isObject } from './request.js';
import { direction } from './direction.js';
import { runProgram, runWorker } from './node-execution.js';

function checkedPair(body, options) {
  const { reverse = false, autoLanguage = 'javascript' } = body;
  for (const name of ['reverse', 'execute', 'fragment', 'allOrNothing']) {
    if (body[name] !== undefined && typeof body[name] !== 'boolean') {
      throw new Error(`"${name}" must be a boolean`);
    }
  }
  if (
    typeof autoLanguage !== 'string' ||
    !autoLanguage ||
    autoLanguage === 'auto'
  ) {
    throw new Error('"autoLanguage" must name a language');
  }
  const {
    from,
    to,
    source,
    rules,
    fragment,
    allOrNothing,
    options: settings,
  } = checkRequest(
    { from: 'auto', to: 'python', fragment: true, ...body },
    options
  );
  return {
    input: source,
    reverse,
    rules,
    fragment,
    allOrNothing,
    mode: settings.mode,
    ...(settings.cppMacros && { cppMacros: settings.cppMacros }),
    ...(settings.questionApi && { questionApi: settings.questionApi }),
    commonLibrary: settings.commonLibrary,
    layout: settings.layout,
    braces: settings.braces,
    indent: settings.indent,
    functionNaming: settings.functionNaming,
    variableNaming: settings.variableNaming,
    ...direction({ from, to, reverse, autoLanguage, ...settings }),
  };
}

function checkedRequest(task, body, options) {
  if (!isObject(body)) {
    throw new Error('Send a JSON object');
  }
  if (task === 'standards') {
    const {
      language,
      name,
      entries,
      remove,
      words,
      word,
      definition,
      definitions,
      standard,
      online,
    } = body;
    return {
      language,
      name,
      entries,
      remove,
      words,
      word,
      definition,
      definitions,
      standard,
      online,
    };
  }
  if (task === 'rules') {
    return { rules: checkRules(body.rules, options.allowRegexRules) ?? {} };
  }
  if (typeof body.source !== 'string') {
    throw new Error('Send a JSON object with a "source" string');
  }
  if (task === 'simplify') {
    if (!['sql', 'graphql'].includes(body.language)) {
      throw new Error('"language" must be sql or graphql');
    }
    return { source: body.source, language: body.language };
  }
  if (task === 'execute') {
    const { source, from, rules } = checkRequest(
      { from: 'auto', ...body, to: 'javascript' },
      options
    );
    return { input: source, from, rules };
  }
  if (task === 'live') {
    return checkedPair(body, options);
  }
  throw new Error('Unknown operation');
}

// No caller-provided meta tree, worker URL, host or file options cross the
// boundary. Parse source in one worker, then execute each reading separately.
export async function liveRequest(
  task,
  body,
  { allowRegexRules = false, signal } = {}
) {
  const request = checkedRequest(task, body, { allowRegexRules });
  const { backend = 'meta', timeoutMs = 10000, standards, selection } = body;
  if (
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 100 ||
    timeoutMs > 300000
  ) {
    throw new Error('"timeoutMs" must be an integer from 100 to 300000');
  }
  if (!['meta', 'wasm', 'javascript'].includes(backend)) {
    throw new Error('"backend" must be meta, wasm or javascript');
  }
  const pair = await runWorker(
    { task, request, standards, selection },
    { timeoutMs, signal }
  );
  if (pair.error) {
    throw new Error(pair.error);
  }
  if (task !== 'live' && task !== 'execute') {
    return pair;
  }
  return runViews(pair, task, task === 'execute' || body.execute !== false, {
    mode: backend,
    timeoutMs,
    signal,
  });
}

async function runViews(pair, task, execute, settings) {
  const results = [];
  if (execute) {
    for (const view of pair.views) {
      results.push(
        view.source.trim()
          ? await runProgram({ ...view, ...settings })
          : { output: '', code: '' }
      );
    }
  }
  if (task === 'execute') {
    return results[0];
  }
  const { views, text, ...translation } = pair;
  return {
    ...translation,
    left: views[0].source,
    right: views[1].source,
    output: text,
    views: views.map(({ source, language, meta, specializedMeta, error }) => ({
      source,
      language,
      meta,
      specializedMeta,
      error,
    })),
    results,
  };
}

// Discovery uses trusted caller options only. An HTTP body cannot enable a
// provider, invoke a verifier or pass a meta program across the worker boundary.
export async function translateLive(request, options = {}) {
  const { discovery, signal } = options;
  if (!discovery) {
    return liveRequest('live', request, options);
  }
  const pair = checkedRequest('live', request, options);
  if (!['auto', 'english'].includes(pair.from) || request.selection) {
    throw new Error('Discovery expects a complete English question');
  }
  signal?.throwIfAborted();
  const api =
    discovery.api ??
    pair.questionApi ??
    (discovery.examples?.length ? 'model' : 'auto');
  const { path, code, attempts, errors } = await discoverQuestion(
    pair.input,
    pair.to,
    {
      ...discovery,
      api,
      signal,
    }
  );
  signal?.throwIfAborted();
  const answer = await liveRequest(
    'live',
    {
      ...request,
      source: `What is ${path}?`,
      questionApi: api,
      execute: false,
      ...(pair.reverse ? { to: 'english' } : { from: 'english' }),
    },
    options
  );
  if (answer.output !== code) {
    throw new Error('Live output differs from the verified translation');
  }
  answer[pair.reverse ? 'right' : 'left'] = pair.input;
  answer.views[pair.reverse ? 1 : 0].source = pair.input;
  answer.discovery = { path, attempts, errors };
  return answer;
}
export const executeProgram = (request, options) =>
  liveRequest('execute', request, options);

export const editStandards = (request, options) =>
  liveRequest('standards', request, options);
export const editRules = (request, options) =>
  liveRequest('rules', request, options);
