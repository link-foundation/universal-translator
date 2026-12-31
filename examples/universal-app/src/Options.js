// The options of the Translate tab (issue 14):
//
// - under each language picker, the natural languages of its comments and
//   of its identifiers: on the left the ones the source is written in
//   (found from the text by default), on the right the ones the
//   translation is written in (the same as the source by default);
// - below the editors, how to translate and what to show.

import { createElement as h } from 'react';
import { conventions } from '../../../js/src/formal/names.js';
import { cppMacroStrategies } from '../../../js/src/formal/c-macros.js';

export const modes = ['context-dependent', 'literal', 'same-effect'];

// The indent widths offered besides the one the translation is written in.
export const indents = [
  ...Array.from({ length: 16 }, (_, i) => String(i + 1)),
  'tab',
];
const naming = Object.keys(conventions);
const preferences = {
  braces: ['same-line', 'next-line'],
  indent: indents,
  functionNaming: naming,
  variableNaming: naming,
};
const styleKey = 'universal-translator.style';

export function savedStyle(storage) {
  try {
    const data = JSON.parse(storage.getItem(styleKey));
    return Object.fromEntries(
      Object.entries(preferences)
        .filter(([key, values]) => values.includes(data?.[key]))
        .map(([key]) => [key, data[key]])
    );
  } catch {
    return {};
  }
}

export function saveStyle(storage, state) {
  try {
    storage.setItem(
      styleKey,
      JSON.stringify(
        Object.fromEntries(
          Object.keys(preferences).map((key) => [key, state[key]])
        )
      )
    );
  } catch {
    // Browsing with restricted storage still supports in-memory styles.
  }
}

// The style a translation is written in: only the parts chosen.
export function styleOptions({
  braces,
  indent,
  functionNaming,
  variableNaming,
}) {
  return {
    ...(braces ? { braces } : {}),
    ...(functionNaming ? { functionNaming } : {}),
    ...(variableNaming ? { variableNaming } : {}),
    ...(indent ? { indent: indent === 'tab' ? 'tab' : Number(indent) } : {}),
  };
}

// The selectors under the pickers, by side: [state key, element id, the
// label key, the key of the label of the default choice].
const sideSelectors = {
  source: [
    ['commentFrom', 'comment-from', 'options.comments', 'picker.auto'],
    ['identifierFrom', 'identifier-from', 'options.identifiers', 'picker.auto'],
  ],
  target: [
    [
      'commentLanguage',
      'comment-language',
      'options.comments',
      'options.commentsSame',
    ],
    [
      'identifierLanguage',
      'identifier-language',
      'options.identifiers',
      'options.commentsSame',
    ],
  ],
};

export {
  languageOptions,
  swappedLanguages,
} from '../../../js/src/live/direction.js';

function Select({ id, label, value, first, natural, onChange }) {
  return h(
    'label',
    { className: 'field', htmlFor: id },
    h('span', null, label),
    h(
      'select',
      { id, value, onChange: (event) => onChange(event.target.value) },
      h('option', { value: '' }, first),
      natural.map((entry) =>
        h(
          'option',
          { key: entry.id, value: entry.id },
          entry.option ?? entry.label
        )
      )
    )
  );
}

// The comment and identifier languages of one side ('source' or 'target').
export function SideOptions({ side, state, update, natural, t }) {
  return h(
    'div',
    { className: `side-options side-${side}`, 'data-side': side },
    sideSelectors[side].map(([key, id, label, first]) =>
      h(Select, {
        key,
        id,
        label: t(label),
        value: state[key] ?? '',
        first: t(first),
        natural,
        onChange: (value) => update({ [key]: value }),
      })
    )
  );
}

function Check({ id, checked, label, onChange }) {
  return h(
    'label',
    { className: 'check', htmlFor: id },
    h('input', {
      id,
      type: 'checkbox',
      checked,
      onChange: (event) => onChange(event.target.checked),
    }),
    h('span', null, label)
  );
}

// A select of the options: [value, its label].
function Choice({ id, label, value, choices, onChange }) {
  return h(
    'label',
    { className: 'field', htmlFor: id },
    h('span', null, label),
    h(
      'select',
      { id, value, onChange: (event) => onChange(event.target.value) },
      choices.map(([choice, text]) =>
        h('option', { key: choice, value: choice }, text)
      )
    )
  );
}

// Where the braces go and how deep blocks are indented.
function StyleOptions({ state, update, t }) {
  return [
    h(Choice, {
      key: 'braces',
      id: 'braces',
      label: t('options.braces'),
      value: state.braces ?? '',
      choices: [
        ['', t('options.bracesWritten')],
        ['same-line', t('options.sameLine')],
        ['next-line', t('options.nextLine')],
      ],
      onChange: (value) => update({ braces: value }),
    }),
    h(Choice, {
      key: 'indent',
      id: 'indent',
      label: t('options.indent'),
      value: state.indent ?? '',
      choices: [
        ['', t('options.indentWritten')],
        ...indents.map((width) => [
          width,
          width === 'tab'
            ? t('options.indentTab')
            : `${width} ${t('options.spaces')}`,
        ]),
      ],
      onChange: (value) => update({ indent: value }),
    }),
    ...['functionNaming', 'variableNaming'].map((key) =>
      h(Choice, {
        key,
        id: key,
        label: t(`options.${key}`),
        value: state[key] ?? '',
        choices: [
          ['', t('picker.default')],
          ...naming.map((name) => [
            name,
            conventions[name]([
              'my',
              key === 'functionNaming' ? 'function' : 'variable',
            ]),
          ]),
        ],
        onChange: (value) => update({ [key]: value }),
      })
    ),
  ];
}

// The options below the editors.
export function Options({ state, update, wrap, onWrap, t }) {
  const { mode, fragment, allOrNothing } = state;
  return h(
    'div',
    { className: 'options' },
    h(Choice, {
      id: 'mode',
      label: t('options.mode'),
      value: mode,
      choices: modes.map((name) => [name, t(`options.${name}`)]),
      onChange: (value) => update({ mode: value }),
    }),
    (state.from === 'rattle' || state.to === 'rattle') &&
      h(
        'a',
        {
          id: 'rattle-checks',
          href: 'https://github.com/link-foundation/universal-translator/tree/main/examples/rattle',
          target: '_blank',
          rel: 'noreferrer',
        },
        t('options.rattle')
      ),
    state.to === 'cpp' &&
      ['c', 'cpp', 'auto'].includes(state.from) &&
      h(Choice, {
        id: 'cpp-macros',
        label: 'C++ #define',
        value: state.cppMacros ?? 'preserve',
        choices: cppMacroStrategies.map((name) => [name, name]),
        onChange: (cppMacros) => update({ cppMacros }),
      }),
    ...StyleOptions({ state, update, t }),
    h(Check, {
      id: 'fragment',
      checked: fragment,
      label: t('options.fragment'),
      onChange: (value) => update({ fragment: value }),
    }),
    h(Check, {
      id: 'all-or-nothing',
      checked: allOrNothing,
      label: t('options.allOrNothing'),
      onChange: (value) => update({ allOrNothing: value }),
    }),
    h(Check, {
      id: 'word-wrap',
      checked: wrap,
      label: t('options.wrap'),
      onChange: onWrap,
    })
  );
}
