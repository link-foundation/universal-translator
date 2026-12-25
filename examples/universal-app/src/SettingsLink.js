// The Settings button opens the
// settings panel of @link-foundation/ui-components as a drawer.

import { createElement as h, useEffect, useRef } from 'react';
import { defineIconElement } from '@link-foundation/ui-components/icons';
import { createSettingsPanel } from '@link-foundation/ui-components/settings';
import '@link-foundation/ui-components/controls.css';
import '@link-foundation/ui-components/settings.css';

// Keep the panel's translated names and event handlers on its native buttons.
function compactActions(panel) {
  defineIconElement();
  for (const [selector, name] of [
    [':scope > h2 + button', 'close'],
    ['.settings-row > button, .settings-sections summary + button', 'reset'],
  ]) {
    for (const button of panel.querySelectorAll(selector)) {
      button.title = button.textContent;
      button.setAttribute('aria-label', button.title);
      const icon = document.createElement('ui-icon');
      icon.setAttribute('name', name);
      button.classList.add('icon-action');
      button.replaceChildren(icon);
    }
  }
}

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
    compactActions(created.element);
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
    h('ui-icon', { name: 'settings' }),
    h('span', null, label)
  );
}
