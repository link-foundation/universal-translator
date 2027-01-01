// Neutral identifiers and bindings in the shared tree.

import { splitVersion } from './language-id.js';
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
  perl: 'if elsif else unless while until for foreach last next redo return my our local sub package use no require and or not xor eq ne lt gt le ge cmp print',
  dart: 'abstract as assert async await break case catch class const continue covariant default deferred do dynamic else enum export extends extension external factory false final finally for function get hide if implements import in interface is late library mixin new null on operator part required rethrow return set show static super switch sync this throw true try typedef var void while with yield main print',
  scala:
    'abstract case catch class def do else extends false final finally for forsome if implicit import lazy match new null object override package private protected return sealed super this throw trait try true type val var while with yield',
  groovy:
    'abstract as assert boolean break byte case catch char class const continue def default do double else enum extends false final finally float for goto if implements import in instanceof int interface long native new null package private protected public return short static super switch synchronized this threadsafe throw throws transient true try var void volatile while print println',
  lua: 'and break do else elseif end false for function goto if in local nil not or repeat return then true until while',
  javascript:
    'arguments break case catch class const continue debugger default delete do else eval export extends false finally for function if import in instanceof let new null return super switch this throw true try typeof var void while with yield await',
  typescript:
    'arguments break case catch class const continue debugger default delete do else eval export extends false finally for function if import in instanceof let new null return super switch this throw true try typeof var void while with yield await enum',
  php: 'abstract and array as break callable case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile eval exit extends final finally fn for foreach function global goto if implements include instanceof insteadof interface isset list match namespace new or print private protected public readonly require return static switch throw trait try unset use var while xor yield',
  ruby: 'alias and begin break case class def defined do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield',
  kotlin:
    'as break class continue do else false for fun if in interface is null object package return super this throw true try typealias typeof val var when while',
  julia:
    'baremodule begin break catch const continue do else elseif end export false finally for function global if import let local macro module quote return struct true try using while length',
  r: 'if else repeat while function for next break true false null inf nan na in',
  go: 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var true false nil main',
  rust: 'abstract as async await become box break const continue crate do dyn else enum extern false final fn for gen if impl in let loop macro match mod move mut override priv pub ref return self static struct super trait true try type typeof unsafe unsized use virtual where while yield main',
  gml: 'all and array_create array_length begin break case catch choose constructor continue default delete depth direction div do else end enum exit false finally for friction function global globalvar gravity health hspeed id if image_index lives local mean mod new noone not or other persistent power repeat return score self show_debug_message solid speed sprite_index static string switch then throw true try until var visible vspeed while with x xor y',
  swift:
    'associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public rethrows static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as catch false is nil super self throw throws true try',
};

function ecmaSourceBindings(program, language) {
  if (
    !language ||
    !['javascript', 'typescript'].includes(splitVersion(language).id)
  ) {
    return new Set();
  }
  const bindings = declaredNames(program);
  for (const line of program.imports ?? []) {
    const clause = /^import (.+?) from ['"]/u.exec(line)?.[1];
    for (const part of clause?.split(/[{},]/u) ?? []) {
      const local = part
        .trim()
        .split(/\s+as\s+/u)
        .at(-1);
      if (local) {
        bindings.add(neutralName(local));
      }
    }
  }
  return bindings;
}

function luaSourceBindings(program, language) {
  if (!language || splitVersion(language).id !== 'lua') {
    return new Set();
  }
  const bindings = declaredNames(program);
  walk(program, (current) => {
    if (
      current.kind === 'PropertyAssignment' &&
      current.object.kind === 'Name'
    ) {
      bindings.add(current.object.name);
    }
    if (current.kind === 'IndexAssignment') {
      bindings.add(current.name);
    }
  });
  return bindings;
}

export function librarySource(program, language) {
  return {
    ecmaBindings: ecmaSourceBindings(program, language),
    luaBindings: luaSourceBindings(program, language),
    imports: new Set(program.imports ?? []),
  };
}
