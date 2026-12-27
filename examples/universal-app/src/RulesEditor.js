import { createElement as h, memo, useEffect, useState } from 'react';
import { templateKeys } from '../../../js/src/natural/catalog.js';
import {
  fieldsOf,
  fieldSort,
  reaches,
  termsUnder,
} from '../../../js/src/meta/ontology.js';
import { compileCustomRules } from '../../../js/src/translation/custom-rules.js';
import {
  formatRules,
  readRules,
  ruleStages as stages,
} from '../../../js/src/translation/rules-notation.js';
import { CodeEditor } from './CodeEditor.js';
import { linoLexicon } from './highlight.js';

// A visual editor for translation rules given as data, on a tab of its
// own: one table per stage of the pipeline, and the same rules as indented
// Links Notation, the text the command line (--rules) and the server read.
export { stages };

const rowStages = stages.filter((stage) => stage !== 'templates');
const metaStages = new Set(['parsed', 'generalized', 'adapted']);

function rulesForStage(stage, rows) {
  if (metaStages.has(stage)) {
    return rows
      .filter(
        ({ concept, field, find, replace }) =>
          concept && field && find && replace
      )
      .map(({ concept, field, find, replace, language }) => ({
        concept,
        field,
        find,
        replace,
        ...(language ? { language } : {}),
      }));
  }
  return rows
    .filter((row) => row.find)
    .map(({ find, replace = '', regex, language }) => ({
      find,
      replace,
      ...(stage === 'names' ? {} : { regex: Boolean(regex) }),
      ...(language && stage !== 'names' ? { language } : {}),
    }));
}

// The editor keeps templates as rows; the translator wants
// { language: { key: [templates] } }.
export function toRules(rows) {
  const rules = {};
  for (const stage of rowStages) {
    const list = rulesForStage(stage, rows[stage] ?? []);
    if (list.length) {
      rules[stage] = list;
    }
  }
  const templates = {};
  for (const row of rows.templates ?? []) {
    if (row.language && row.key && row.text) {
      templates[row.language] ??= {};
      (templates[row.language][row.key] ??= []).push(row.text);
    }
  }
  if (Object.keys(templates).length) {
    rules.templates = templates;
  }
  return rules;
}

// How many rules the rows make.
export function ruleCount(rows) {
  const rules = toRules(rows);
  return (
    rowStages.reduce((sum, stage) => sum + (rules[stage]?.length ?? 0), 0) +
    Object.values(rules.templates ?? {})
      .flatMap((keys) => Object.values(keys))
      .flat().length
  );
}

export function toRows(rules) {
  const rows = Object.fromEntries(
    rowStages.map((stage) => [stage, rules[stage] ?? []])
  );
  rows.templates = [];
  for (const [language, keys] of Object.entries(rules.templates ?? {})) {
    for (const [key, texts] of Object.entries(keys)) {
      for (const text of [texts].flat()) {
        rows.templates.push({ language, key, text });
      }
    }
  }
  return rows;
}

function input(props) {
  return h('input', { type: 'text', spellCheck: false, ...props });
}

function select(props, options) {
  return h(
    'select',
    props,
    options.map(({ value, label }) => h('option', { key: value, value }, label))
  );
}

const wordFields = (kind) =>
  fieldsOf(kind).filter((field) => fieldSort(kind, field) === 'word');

function suggestions(id, values) {
  return h(
    'datalist',
    { id },
    values.map((value) => h('option', { key: value, value }))
  );
}

const ConceptSuggestions = memo(() => {
  const kinds = termsUnder('node').filter(
    (kind) => !reaches(kind, 'reading') && wordFields(kind).length
  );
  return suggestions('rule-concepts', kinds.sort());
});

function metaCells({ id, row, set, t }, languages) {
  const fields = [
    ['concept', t('standards.concept'), 'rule-concepts'],
    ['field', t('rules.field'), `${id}-fields`],
    ['find', t('rules.find')],
    ['replace', t('rules.replace')],
  ];
  return [
    select(
      {
        'aria-label': t('rules.language'),
        id: `${id}-language`,
        value: row.language ?? '',
        onChange: set('language'),
      },
      languages
    ),
    ...fields.map(([field, label, list]) =>
      input({
        list,
        'aria-label': label,
        id: `${id}-${field}`,
        placeholder: label,
        value: row[field] ?? '',
        onChange: set(field),
      })
    ),
    suggestions(`${id}-fields`, wordFields(row.concept)),
  ];
}

function RuleRow({ stage, row, index, update, remove, languages, t }) {
  const id = `rule-${stage}-${index}`;
  const set = (field) => (event) =>
    update({
      ...row,
      [field]:
        event.target.type === 'checkbox'
          ? event.target.checked
          : event.target.value,
    });
  const anyLanguage = [
    { value: '', label: t('rules.anyLanguage') },
    ...languages,
  ];
  const cells = metaStages.has(stage)
    ? metaCells({ id, row, set, t }, anyLanguage)
    : stage === 'templates'
      ? [
          select(
            {
              'aria-label': t('rules.naturalLanguage'),
              id: `${id}-language`,
              value: row.language ?? '',
              onChange: set('language'),
            },
            [
              { value: '', label: t('rules.chooseLanguage') },
              ...languages.filter((language) => language.natural),
            ]
          ),
          select(
            {
              'aria-label': t('rules.template'),
              id: `${id}-key`,
              value: row.key ?? '',
              onChange: set('key'),
            },
            [
              { value: '', label: t('rules.chooseTemplate') },
              ...templateKeys.map((key) => ({ value: key, label: key })),
            ]
          ),
          input({
            'aria-label': t('rules.wording'),
            id: `${id}-text`,
            placeholder: '{left} is not above {right}',
            value: row.text ?? '',
            onChange: set('text'),
          }),
        ]
      : [
          stage === 'names'
            ? null
            : select(
                {
                  'aria-label': t('rules.language'),
                  id: `${id}-language`,
                  value: row.language ?? '',
                  onChange: set('language'),
                },
                anyLanguage
              ),
          input({
            'aria-label': t('rules.find'),
            id: `${id}-find`,
            placeholder: t(stage === 'names' ? 'rules.name' : 'rules.findText'),
            value: row.find ?? '',
            onChange: set('find'),
          }),
          input({
            'aria-label': t('rules.replace'),
            id: `${id}-replace`,
            placeholder: t(
              stage === 'names' ? 'rules.newName' : 'rules.replaceText'
            ),
            value: row.replace ?? '',
            onChange: set('replace'),
          }),
          stage === 'names'
            ? null
            : h(
                'label',
                { className: 'check' },
                h('input', {
                  type: 'checkbox',
                  id: `${id}-regex`,
                  checked: Boolean(row.regex),
                  onChange: set('regex'),
                }),
                h('span', null, t('rules.regex'))
              ),
        ];
  return h(
    'div',
    { className: 'rule-row' },
    ...cells.filter(Boolean),
    h(
      'button',
      {
        type: 'button',
        className: 'remove',
        'aria-label': t('rules.remove'),
        'data-action': 'remove-rule',
        onClick: remove,
      },
      '×'
    )
  );
}

// The rules as indented Links Notation, the text the command line
// (--rules) and the server read: it follows the tables, and a text typed
// here replaces them when it is applied.
function TextView({ rows, onChange, engine, wrap, t }) {
  const current = formatRules(toRules(rows));
  const [draft, setDraft] = useState(current);
  const [problem, setProblem] = useState('');
  const [edited, setEdited] = useState(false);
  useEffect(() => {
    if (!edited) {
      setDraft(current);
    }
  }, [current, edited]);
  const apply = () => {
    try {
      const rules = readRules(draft);
      // Reject invalid imports before incomplete rows can be filtered out.
      compileCustomRules(rules);
      onChange(toRows(rules));
      setProblem('');
      setEdited(false);
    } catch (error) {
      setProblem(error.message);
    }
  };
  return h(
    'section',
    { className: 'rules-text', 'aria-labelledby': 'rules-text-title' },
    h('h3', { id: 'rules-text-title' }, t('rules.text')),
    h('p', { className: 'hint' }, t('rules.textHint')),
    h(
      'div',
      { className: 'field' },
      h(CodeEditor, {
        id: 'rules-text',
        engine,
        wrap,
        label: t('rules.text'),
        value: draft,
        lexicon: linoLexicon,
        onChange: (text) => {
          setDraft(text);
          setEdited(true);
        },
      })
    ),
    h(
      'div',
      { className: 'actions' },
      h(
        'button',
        {
          type: 'button',
          id: 'apply-rules',
          className: 'primary',
          disabled: !edited,
          onClick: apply,
        },
        t('rules.applyText')
      ),
      h(
        'button',
        {
          type: 'button',
          id: 'reset-rules-text',
          disabled: !edited,
          onClick: () => {
            setEdited(false);
            setDraft(current);
            setProblem('');
          },
        },
        t('rules.resetText')
      )
    ),
    problem
      ? h(
          'p',
          { id: 'rules-text-error', className: 'error', role: 'alert' },
          problem
        )
      : null
  );
}

function stageTitle(stage, t) {
  if (!metaStages.has(stage)) {
    return t(`rules.${stage}.title`);
  }
  const side = stage === 'adapted' ? t('text.translation') : t('text.source');
  const form =
    stage === 'generalized' ? t('text.generalized') : t('text.specialized');
  return `${side} · ${form} (${stage})`;
}

export function RulesEditor({
  rows,
  onChange,
  languages,
  error,
  engine,
  wrap,
  t,
}) {
  const setStage = (stage, list) => onChange({ ...rows, [stage]: list });
  return h(
    'section',
    { className: 'rules-editor', 'aria-labelledby': 'rules-title' },
    h('h2', { id: 'rules-title' }, t('rules.title')),
    h('p', null, t('rules.intro')),
    h(ConceptSuggestions),
    stages.map((id) =>
      h(
        'fieldset',
        { key: id, className: 'rule-stage', id: `stage-${id}` },
        h('legend', null, stageTitle(id, t)),
        h(
          'p',
          { className: 'hint' },
          metaStages.has(id) ? t('rules.exact') : t(`rules.${id}.hint`)
        ),
        (rows[id] ?? []).map((row, index) =>
          h(RuleRow, {
            key: index,
            stage: id,
            row,
            index,
            languages,
            t,
            update: (next) =>
              setStage(
                id,
                rows[id].map((old, at) => (at === index ? next : old))
              ),
            remove: () =>
              setStage(
                id,
                rows[id].filter((_, at) => at !== index)
              ),
          })
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'add-rule',
            id: `add-${id}`,
            onClick: () => setStage(id, [...(rows[id] ?? []), {}]),
          },
          `+ ${t('rules.add')}`
        )
      )
    ),
    h(TextView, { rows, onChange, engine, wrap, t }),
    error
      ? h('p', { id: 'rules-error', role: 'alert', className: 'error' }, error)
      : null
  );
}
