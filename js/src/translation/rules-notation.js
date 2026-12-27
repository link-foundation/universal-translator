// Translation rules as indented Links Notation, the form the command line
// (--rules), the server and the web demo read and write:
//
//   source:
//     rule
//       find colour
//       replace color
//       language english
//   templates:
//     english
//       print
//         sequence
//           literal 'Say '
//           capture value
//           literal '.'
//   names:
//     rule
//       find x
//       replace count
//
// Each rule groups a dictionary of fields. Older files use a line of
// (field value) links. The Rust twin is rust/src/custom_rules.rs.
//
// Rules written as JSON (text that starts with "{") are still read, so
// older rule files keep working.

import { parseLinks, readRelations } from '../meta/links.js';
import {
  compileDefinitions,
  formatDefinitions,
} from '../natural/definitions.js';
import { productionSchema } from '../meta/natural-syntax.js';

export const ruleStages = [
  'source',
  'templates',
  'parsed',
  'generalized',
  'names',
  'adapted',
  'output',
];

const nodeFields = ['concept', 'field', 'find', 'replace', 'language'];
const ruleFields = {
  parsed: nodeFields,
  generalized: nodeFields,
  adapted: nodeFields,
  source: ['find', 'replace', 'regex', 'language'],
  output: ['find', 'replace', 'regex', 'language'],
  names: ['find', 'replace'],
};

const plainWord = /^[\p{L}\p{N}_.+*/<>=!?-]+$/u;

// A value as Links Notation: plain words stay plain, anything else is
// quoted with ' (a ' inside is doubled).
export function linoValue(value) {
  const text = String(value);
  return plainWord.test(text) ? text : `'${text.split("'").join("''")}'`;
}

const words = (values) =>
  values.map((link) => {
    if (link.values?.length) {
      throw new Error('Expected a word or a quoted text');
    }
    return link.id ?? '';
  });

// A rule groups its fields. A single legacy field such as (find x) is
// parsed as the link itself.
function readRule(line, stage, index) {
  const where = `${stage} rule ${index + 1}`;
  const links = line.values.every((link) => !link.values?.length)
    ? [line]
    : line.values;
  const rule = {};
  for (const link of links) {
    const [field, ...rest] = link.id
      ? [link.id, ...words(link.values)]
      : words(link.values);
    if (!ruleFields[stage].includes(field)) {
      throw new Error(
        `The ${where} has no field "${field}"; use ${ruleFields[stage].join(', ')}`
      );
    }
    if (field in rule) {
      throw new Error(`The ${where} has "${field}" twice`);
    }
    if (rest.length !== 1) {
      throw new Error(`The ${where} needs one value for "${field}"`);
    }
    const [value] = rest;
    if (field === 'regex') {
      if (value !== 'true' && value !== 'false') {
        throw new Error(`The ${where} has "regex" ${value}; use true or false`);
      }
      rule.regex = value === 'true';
    } else {
      rule[field] = value;
    }
  }
  return rule;
}

function readTemplates(values) {
  const templates = {};
  for (const { id: language, values: keys } of values) {
    if (!language || language in templates) {
      throw new Error(
        'Templates are given once per natural language: "english:"'
      );
    }
    templates[language] = {};
    for (const { id: key, values: texts } of keys) {
      if (!key || key in templates[language]) {
        throw new Error(
          `Templates of ${language} are given once per key: "print:"`
        );
      }
      templates[language][key] = texts.some(({ values }) => values.length)
        ? compileDefinitions(
            [{ id: 'productions', values: [{ id: key, values: texts }] }],
            [...productionSchema.keys()]
          ).projections.get(key)
        : words(texts);
    }
  }
  return templates;
}

// Links Notation (or JSON) text -> the rules object of createTranslator.
export function readRules(text = '') {
  const source = String(text).trim();
  if (!source) {
    return {};
  }
  if (source.startsWith('{')) {
    return JSON.parse(source);
  }
  const rules = {};
  for (const { id, values: children } of parseLinks(source)) {
    const values = readRelations(children);
    if (!ruleStages.includes(id)) {
      throw new Error(
        `Unknown rule stage "${id ?? '(…)'}"; use ${ruleStages.map((stage) => `${stage}:`).join(', ')}`
      );
    }
    if (id in rules) {
      throw new Error(`The stage "${id}" is given twice`);
    }
    rules[id] =
      id === 'templates'
        ? readTemplates(values)
        : values.map((line, index) => readRule(line, id, index));
  }
  return rules;
}

function formatRule(rule, stage) {
  const fields =
    ruleFields[stage] === nodeFields
      ? [
          ['concept', rule.concept],
          ['field', rule.field],
        ]
      : [];
  fields.push(['find', rule.find]);
  if (rule.replace !== undefined && rule.replace !== null) {
    fields.push(['replace', rule.replace]);
  }
  if (stage !== 'names' && rule.regex) {
    fields.push(['regex', 'true']);
  }
  if (stage !== 'names' && rule.language) {
    fields.push(['language', rule.language]);
  }
  return [
    '  rule',
    ...fields.map(([field, value]) => `    ${field} ${linoValue(value)}`),
  ].join('\n');
}

// The rules object -> Links Notation text ('' when there are no rules).
export function formatRules(rules = {}) {
  const lines = [];
  for (const stage of ruleStages) {
    if (stage === 'templates') {
      const languages = Object.entries(rules.templates ?? {}).filter(
        ([, keys]) => Object.keys(keys ?? {}).length
      );
      if (!languages.length) {
        continue;
      }
      lines.push('templates:');
      for (const [language, keys] of languages) {
        lines.push(`  ${language}`);
        for (const [key, texts] of Object.entries(keys)) {
          const definition = formatDefinitions(texts, linoValue, '      ');
          lines.push(definition ? `    ${key}` : `    (${key})`);
          if (definition) {
            lines.push(`      ${definition}`);
          }
        }
      }
    } else if (rules[stage]?.length) {
      lines.push(`${stage}:`);
      lines.push(...rules[stage].map((rule) => formatRule(rule, stage)));
    }
  }
  return lines.length ? `${lines.join('\n')}\n` : '';
}
