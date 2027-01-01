import { createElement as h, useEffect, useRef } from 'react';
import { createRovingTabindex } from '@link-foundation/ui-components/a11y';
import { SettingsLink } from './SettingsLink.js';

const icons = {
  translate: 'M3 7h17m-5-5 5 5-5 5M21 17H4m5 5-5-5 5-5',
  rules:
    'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 4h4v4H7zM13 10h4v4h-4zM7 16h4v4H7z',
  simplify: 'M3 5h18l-7 8v5l-4 2v-7z',
  standards: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  docs: 'M6 3h8l5 5v13H6zM14 3v6h5M9 13h7M9 17h5',
};

function icon(name) {
  return h(
    'svg',
    {
      viewBox: '0 0 24 24',
      width: 18,
      height: 18,
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.8,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': true,
    },
    h('path', { d: icons[name] })
  );
}

const tabs = Object.keys(icons);

export function AppHeader({
  release,
  target,
  tab,
  setTab,
  schema,
  settings,
  text,
  changeSettings,
}) {
  const { t } = text;
  const home =
    (target?.root ?? './') +
    (globalThis.location.protocol === 'file:' ? 'index.html' : '');
  const list = useRef(null);
  useEffect(() => {
    const node = list.current;
    return createRovingTabindex([...node.children], {
      initial: tabs.indexOf(tab),
      rtl: text.direction === 'rtl',
      onChange: (index) => setTab(tabs[index]),
    }).attach(node);
  }, [tab, setTab, text.direction]);

  // One schema keeps the shortcuts and drawer in the same order and language.
  function shortcut(key) {
    const field = schema.fields.get(key);
    return h(
      'label',
      { key, className: 'shortcut' },
      field.label,
      h(
        'select',
        {
          id: `quick-${key}`,
          value: settings[key],
          onChange: (event) =>
            changeSettings({ ...settings, [key]: event.target.value }),
        },
        field.props['option-labels'].map(([value, label]) =>
          h(
            'option',
            { key: value, value, title: label },
            key === 'locale' && value === 'auto' ? t('picker.auto') : label
          )
        )
      )
    );
  }

  return h(
    'header',
    { className: 'app-header' },
    h(
      'div',
      { className: 'brand' },
      target
        ? h(
            'a',
            {
              className: 'brand-mark',
              href: home,
              title: t('app.title'),
              'aria-label': t('app.title'),
            },
            target.image
              ? h('img', { src: target.root + target.image, alt: '' })
              : target.mark
          )
        : h('span', { className: 'brand-mark' }, icon('translate')),
      h(
        'div',
        null,
        h(
          'h1',
          { id: 'translator-title' },
          target ? t('docs.target', { language: target.label }) : t('app.title')
        ),
        h(
          'p',
          { className: 'eyebrow' },
          target ? h('a', { href: home }, t('app.title')) : t('app.eyebrow'),
          release &&
            h(
              'a',
              {
                className: 'header-version',
                href: release.url,
                target: '_blank',
                rel: 'noreferrer',
              },
              `v${release.version}`
            ),
          target?.nativeLabel && target.nativeLabel !== target.label
            ? h('bdi', { className: 'endonym' }, target.nativeLabel)
            : null
        )
      )
    ),
    h(
      'div',
      { className: 'shortcuts' },
      ['theme', 'scheme', 'locale'].map(shortcut)
    ),
    h(
      'div',
      {
        className: 'tabs',
        ref: list,
        role: 'tablist',
        'aria-labelledby': 'translator-title',
      },
      tabs.map((id) =>
        h(
          'button',
          {
            key: id,
            id: `tab-${id}`,
            type: 'button',
            role: 'tab',
            'aria-selected': tab === id,
            'aria-controls': `panel-${id}`,
            onClick: () => setTab(id),
          },
          icon(id),
          t(`tabs.${id}`)
        )
      )
    ),
    h(SettingsLink, {
      schema,
      values: settings,
      messages: text.panelMessages,
      label: t('footer.settings'),
      onChange: changeSettings,
    })
  );
}
