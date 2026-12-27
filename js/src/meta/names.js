// Neutral identifiers and bindings in the shared tree.

import { walk } from './tree.js';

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
  walk(program, (current) => {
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
  });
  return names;
}

// Shared by name spelling and the validation of external collection names.
export const collectionKeywords = {
  lua: 'and break do else elseif end false for function goto if in local nil not or repeat return then true until while',
  javascript:
    'arguments break case catch class const continue debugger default delete do else eval export extends false finally for function if import in instanceof let new null return super switch this throw true try typeof var void while with yield await',
  typescript:
    'arguments break case catch class const continue debugger default delete do else eval export extends false finally for function if import in instanceof let new null return super switch this throw true try typeof var void while with yield await enum',
  php: 'abstract and array as break callable case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile eval exit extends final finally fn for foreach function global goto if implements include instanceof insteadof interface isset list match namespace new or print private protected public readonly require return static switch throw trait try unset use var while xor yield',
  ruby: 'alias and begin break case class def defined do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield',
  kotlin:
    'as break class continue do else false for fun if in interface is null object package return super this throw true try typealias typeof val var when while',
  swift:
    'associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public rethrows static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as catch false is nil super self throw throws true try',
};
