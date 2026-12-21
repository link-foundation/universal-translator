import { writeName } from '../../js/src/natural/writer.js';

export function render(profile) {
  const phrase = (key, values) =>
    profile.templates[key][0].replace(/\{([\w-]+)\}/gu, (_, field) => {
      if (!Object.hasOwn(values, field)) {
        throw new Error(`Missing ${field} in the ${key} template`);
      }
      return values[field];
    });
  const line = (depth, key, values, end = profile.sentenceEnd) => {
    const text = phrase(key, values);
    return `${'  '.repeat(depth)}${text.charAt(0).toUpperCase()}${text.slice(1)}${end}`;
  };
  return {
    phrase,
    line,
    block: (depth, key, values) => line(depth, key, values, profile.blockEnd),
    name: (name) => writeName(name, profile),
    text: (value) => `${profile.quotes[0]}${value}${profile.quotes[1]}`,
  };
}
