import { cppMacroStrategies } from '../formal/c-macros.js';
import { isQuestionApi } from '../questions/lookup.js';
import { readRules } from '../translation/rules-notation.js';
import { checkStyle } from '../translation/style.js';

const MODES = ['context-dependent', 'literal', 'same-effect'];

// Regular expressions from a client could take exponential time (ReDoS),
// so a server accepts only plain text rules unless it is told otherwise.
const hasRegexRule = (rules) =>
  ['source', 'output'].some(
    (stage) =>
      Array.isArray(rules[stage]) && rules[stage].some((rule) => rule?.regex)
  );

export const isObject = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// Rules are Links Notation text or an object; regular expressions in them
// only when allowed.
export function checkRules(given, allowRegexRules) {
  if (given === undefined) {
    return undefined;
  }
  const rules = typeof given === 'string' ? readRules(given) : given;
  if (!isObject(rules)) {
    throw new Error('"rules" must be Links Notation text or an object');
  }
  if (!allowRegexRules && hasRegexRule(rules)) {
    throw new Error(
      'This server accepts only plain text rules (start it with allowRegexRules to accept regular expressions)'
    );
  }
  return rules;
}

export function questionOptions(body) {
  if (body.questionApi !== undefined && !isQuestionApi(body.questionApi)) {
    throw new Error('Unknown questionApi');
  }
  return body.questionApi ? { questionApi: body.questionApi } : {};
}

function macroOptions(body) {
  if (
    body.cppMacros !== undefined &&
    !cppMacroStrategies.includes(body.cppMacros)
  ) {
    throw new Error(`Unknown C++ macro strategy: ${String(body.cppMacros)}`);
  }
  return body.cppMacros ? { cppMacros: body.cppMacros } : {};
}

export function checkRequest(body, { allowRegexRules = false } = {}) {
  if (!isObject(body)) {
    throw new Error('Send a JSON object');
  }
  for (const key of ['source', 'from', 'to']) {
    if (typeof body[key] !== 'string' || (key !== 'source' && !body[key])) {
      throw new Error(`"${key}" must be a string`);
    }
  }
  if (body.mode !== undefined && !MODES.includes(body.mode)) {
    throw new Error(`"mode" must be one of ${MODES.join(', ')}`);
  }
  for (const key of [
    'commentLanguage',
    'commentFrom',
    'identifierLanguage',
    'identifierFrom',
  ]) {
    if (body[key] !== undefined && typeof body[key] !== 'string') {
      throw new Error(`"${key}" must be a string`);
    }
  }
  if (
    body.layout !== undefined &&
    !['source', 'target'].includes(body.layout)
  ) {
    throw new Error('"layout" must be one of source, target');
  }
  checkStyle(body);
  const rules = checkRules(body.rules, allowRegexRules);
  return {
    source: body.source,
    from: body.from,
    to: body.to,
    fragment: body.fragment === true,
    allOrNothing: body.allOrNothing === true,
    rules,
    options: {
      mode: body.mode,
      ...macroOptions(body),
      ...questionOptions(body),
      commonLibrary: body.commonLibrary === true,
      commentLanguage: body.commentLanguage,
      commentFrom: body.commentFrom,
      identifierLanguage: body.identifierLanguage,
      identifierFrom: body.identifierFrom,
      layout: body.layout,
      braces: body.braces,
      indent: body.indent,
      functionNaming: body.functionNaming,
      variableNaming: body.variableNaming,
    },
  };
}
