// The Settings button opens the
// settings panel of @link-foundation/ui-components as a drawer.

import { createElement as h, useEffect, useRef } from 'react';
import { createSettingsPanel } from '@link-foundation/ui-components/settings';
import '@link-foundation/ui-components/controls.css';
import '@link-foundation/ui-components/settings.css';

export function SettingsLink({ schema, values, messages, label, onChange }) {
  const panel = useRef();
  const sync = useRef();
  const latest = useRef(onChange);
  latest.current = onChange;

  // A new schema (the labels of another interface language) needs a new
  // panel; the values it shows are the current ones.
  const current = useRef(values);
  current.current = values;
  useEffect(() => {
    const created = createSettingsPanel(schema, {
      target: {
        values: () => current.current,
        update: (next) => {
          current.current = next;
        },
        subscribe: (refresh) => {
          sync.current = refresh;
          return () => {
            sync.current = undefined;
          };
        },
      },
      mode: 'drawer',
      randomLocked: ['locale'],
      messages,
      label,
      onChange: (next) => latest.current(next),
    });
    created.element.id = 'settings-panel';
    document.body.appendChild(created.element);
    panel.current = created;
    return () => {
      created.destroy();
      panel.current = undefined;
    };
  }, [schema]);
  useEffect(() => {
    sync.current?.(values);
  }, [values]);

  return h(
    'button',
    {
      id: 'settings-link',
      type: 'button',
      'aria-label': label,
      title: label,
      className: 'settings-link',
      onClick: (event) => panel.current?.open(event.currentTarget),
    },
    h(
      'svg',
      {
        viewBox: '0 0 24 24',
        width: 20,
        height: 20,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 2,
        strokeLinecap: 'round',
        'aria-hidden': true,
      },
      h('path', { d: 'M3 7h3m6 0h9M3 17h9m6 0h3' }),
      h('circle', { cx: 9, cy: 7, r: 3 }),
      h('circle', { cx: 15, cy: 17, r: 3 })
    ),
    h('span', null, label)
  );
}
