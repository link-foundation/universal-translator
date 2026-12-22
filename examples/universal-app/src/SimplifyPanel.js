import { createElement as h, useState } from 'react';
import { simplify } from '../../../js/src/live/simplify.js';

export function SimplifyPanel({ t }) {
  const [mode, setMode] = useState('sql');
  const [inputs, setInputs] = useState({
    sql: 'SELECT *\n  FROM people\n  WHERE active AND true;',
    graphql: 'query People {\n  people { id, name }\n}',
  });
  return h(
    'section',
    { className: 'translator-panel' },
    h(
      'label',
      { className: 'field' },
      t('options.mode'),
      h(
        'select',
        {
          id: 'query-mode',
          value: mode,
          onChange: (event) => setMode(event.target.value),
        },
        h('option', { value: 'sql' }, 'SQL'),
        h('option', { value: 'graphql' }, 'GraphQL')
      )
    ),
    h(
      'div',
      { className: 'code-grid' },
      h(
        'label',
        { className: 'field pane' },
        t('text.source'),
        h('textarea', {
          id: 'query-text',
          spellCheck: false,
          value: inputs[mode],
          onChange: (event) =>
            setInputs({ ...inputs, [mode]: event.target.value }),
        })
      ),
      h(
        'div',
        { className: 'field pane' },
        t('text.simplified'),
        h(
          'pre',
          { id: 'query-output', 'aria-live': 'polite' },
          simplify(inputs[mode], mode)
        )
      )
    )
  );
}
