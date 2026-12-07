// Neutral identifiers and bindings in the shared tree.

import { rewrite } from './tree.js';

export const asciiLowercase = (value) =>
  value.replace(/[A-Z]/gu, (letter) => letter.toLowerCase());

// "greatestCommonDivisor", "greatest_common_divisor" and
// "GreatestCommonDivisor" all become ["greatest", "common", "divisor"].
// Letters of every script count: "суммаКвадратов" is ["сумма", "квадратов"].
export function nameWords(identifier) {
  return identifier
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2')
    .split(/[\s_]+/)
    .filter(Boolean)
    .map((word) => word.toLowerCase());
}

export function neutralName(identifier) {
  return nameWords(identifier).join('-');
}

// Every name the program itself introduces.
export function declaredNames(program) {
  const names = new Set((program.mainParameters ?? []).map(({ name }) => name));
  for (const item of program.functions) {
    names.add(item.name);
    item.parameters.forEach((parameter) => names.add(parameter.name));
  }
  rewrite(program, (current) => {
    if (current.kind === 'InstanceMethod') {
      current.parameters.forEach(({ name }) => names.add(name));
    }
    if (['Declaration', 'Catch'].includes(current.kind) && current.name) {
      names.add(current.name);
    }
    if (['CountingLoop', 'ForEach', 'Query'].includes(current.kind)) {
      names.add(current.variable);
    }
    if (current.kind === 'Lambda' || current.kind === 'BlockLambda') {
      current.parameters.forEach((parameter) => names.add(parameter));
    }
    return current;
  });
  return names;
}
