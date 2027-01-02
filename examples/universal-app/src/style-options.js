import { conventions } from '../../../js/src/formal/names.js';
import {
  linkFields,
  parseLinks,
  reference,
} from '../../../js/src/meta/links.js';

// The indent widths offered besides the one the translation is written in.
export const indents = [
  ...Array.from({ length: 16 }, (_, i) => String(i + 1)),
  'tab',
];
export const naming = Object.keys(conventions);
const preferences = {
  braces: ['same-line', 'next-line'],
  indent: indents,
  functionNaming: naming,
  variableNaming: naming,
};
const styleKey = 'universal-translator.style';

// These choices are single Links Notation words. Only persist known values.
function styleEntries(data) {
  return Object.entries(preferences)
    .filter(([key, values]) => values.includes(data?.[key]))
    .map(([key]) => [key, data[key]]);
}

export function savedStyle(storage) {
  try {
    const text = (storage.getItem(styleKey) ?? '').trim();
    // Older versions saved a JSON object. The next save migrates it.
    const data = text.startsWith('{')
      ? JSON.parse(text)
      : Object.fromEntries(
          [...linkFields(parseLinks(text))].map(([key, values]) => [
            key,
            reference(values),
          ])
        );
    return Object.fromEntries(styleEntries(data));
  } catch {
    return {};
  }
}

export function saveStyle(storage, state) {
  try {
    storage.setItem(
      styleKey,
      styleEntries(state)
        .map(([key, value]) => `${key}: ${value}\n`)
        .join('')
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
