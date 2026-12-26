import { createElement as h } from 'react';

import { targetPath } from './targets.js';

const guides = [
  ['README', ''],
  ['CLI & API', '/blob/main/docs/api.md'],
  ['Translation', '/blob/main/docs/translation.md'],
  ['Language profiles', '/blob/main/docs/scalar-languages.md'],
  ['Questions', '/blob/main/docs/questions.md'],
  ['Source layout', '/blob/main/docs/source-layout.md'],
  ['Web • Electron • Android • iOS', '/tree/main/examples/universal-app'],
  ['Grammar', '/blob/main/docs/grammar-workspace.md'],
  ['CST', '/blob/main/docs/concrete-syntax.md'],
  ['Unicode', '/blob/main/docs/unicode-text.md'],
  ['JavaScript ↔ Rust', '/blob/main/docs/parity.md'],
  ['Contributing', '/blob/main/docs/CONTRIBUTING.md'],
];

export function Docs({ repositoryUrl, entries, target, t }) {
  const commands = [
    `git clone ${repositoryUrl}.git universal-translator`,
    'cd universal-translator',
    'npm ci',
    'node --test js/tests/lookup-questions.test.js',
    'node bin/universal-translator.js translate javascript python examples/programs/factorial.js',
    'npm ci --prefix examples/universal-app',
    'npm run example:web:dev',
  ];
  return h(
    'article',
    { className: 'docs panel' },
    h('h2', null, t('tabs.docs')),
    h('p', null, t('docs.use')),
    h('h3', null, t('docs.install')),
    h('p', null, t('docs.node')),
    h('pre', { dir: 'ltr' }, h('code', null, commands.join('\n'))),
    h('h3', null, t('docs.pages')),
    h(
      'nav',
      { className: 'target-list', 'aria-label': t('docs.pages') },
      entries.map(({ id, label }) =>
        h(
          'a',
          {
            key: id,
            href:
              (target?.root ?? './') +
              targetPath(id) +
              (globalThis.location.protocol === 'file:' ? 'index.html' : ''),
          },
          label
        )
      )
    ),
    h('h3', null, t('docs.guides')),
    h(
      'ul',
      null,
      guides.map(([label, path]) =>
        h('li', { key: label }, h('a', { href: repositoryUrl + path }, label))
      )
    )
  );
}
