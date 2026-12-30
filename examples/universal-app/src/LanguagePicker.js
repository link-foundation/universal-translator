// One select of languages (one entry per language) and a select of its
// versions: Python 3 or 2, American or
// British English down to the semantic primes, standards of one's own.
// With `auto` the first choice is to detect the language of the text.

import { createElement as h } from 'react';
import { defaultChoice, entryOf, versionLabel } from './languages.js';

const browserLanguages = () => globalThis.navigator?.languages ?? [];

// Machine code targets get a group of their own in the list.
const pickerGroup = (entry) => (entry.machine ? 'machine' : entry.group);

export function LanguagePicker({
  id,
  label,
  value,
  entries,
  onChange,
  locked,
  auto,
  t,
}) {
  const detecting = Boolean(auto) && value === 'auto';
  const entry = detecting ? undefined : (entryOf(entries, value) ?? entries[0]);
  const selected = entry?.versions.find((item) => item.id === value);
  const groups = [
    ['programming', t('picker.programming')],
    ['machine', t('picker.machine')],
    ['natural', t('picker.natural')],
  ];
  return h(
    'div',
    { className: 'picker' },
    h(
      'label',
      { className: 'field', htmlFor: `${id}-language` },
      h(
        'span',
        { className: locked ? 'target-label' : undefined },
        label,
        locked &&
          h(
            'svg',
            {
              width: '1.1em',
              height: '1.1em',
              viewBox: '0 0 24 24',
              fill: 'none',
              stroke: 'currentColor',
              strokeWidth: 2,
              'aria-hidden': true,
            },
            h('rect', { x: 5, y: 10, width: 14, height: 11, rx: 2 }),
            h('path', { d: 'M8 10V7a4 4 0 0 1 8 0v3M12 14v3' })
          )
      ),
      h(
        'select',
        {
          id: `${id}-language`,
          disabled: locked,
          value: detecting ? 'auto' : entry.id,
          onChange: (event) =>
            onChange(
              event.target.value === 'auto'
                ? 'auto'
                : defaultChoice(
                    entries.find((it) => it.id === event.target.value),
                    browserLanguages()
                  )
            ),
        },
        auto ? h('option', { value: 'auto' }, auto) : null,
        groups.map(([group, groupLabel]) =>
          h(
            'optgroup',
            { key: group, label: groupLabel },
            entries
              .filter((it) => pickerGroup(it) === group)
              .map((it) =>
                h('option', { key: it.id, value: it.id }, it.option ?? it.label)
              )
          )
        )
      )
    ),
    // The version select is always there (disabled when there is nothing
    // to choose), so the pickers keep their width and place.
    h(
      'label',
      { className: 'field version', htmlFor: `${id}-version` },
      h('span', null, t('picker.version')),
      h(
        'select',
        {
          id: `${id}-version`,
          title: selected && versionLabel(selected, t),
          value: entry ? value : '',
          disabled: locked || !entry || entry.versions.length < 2,
          onChange: (event) => onChange(event.target.value),
        },
        entry
          ? entry.versions.map((version) =>
              h(
                'option',
                { key: version.id, value: version.id },
                versionLabel(version, t)
              )
            )
          : h('option', { value: '' }, '—')
      )
    )
  );
}
