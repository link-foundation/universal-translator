// Identifier naming. The meta language stores each name the program declares
// as neutral lower-case words joined by "-" (for example
// "greatest-common-divisor"); every language description states how it
// spells such words. Names the program does not declare (library procedures)
// are left exactly as written.

import { mapOrigins } from '../translation/source-origins.js';
import { declaredNames, neutralName } from '../meta/names.js';
import { scalarKeywords } from './scalar-keywords.js';
import { rewrite, walk } from '../meta/tree.js';

export { declaredNames, nameWords, neutralName } from '../meta/names.js';

const capitalize = (word) => {
  const [first = '', ...rest] = word;
  return first.toUpperCase() + rest.join('');
};

export const conventions = {
  camel: (words) =>
    words
      .map((word, index) => (index === 0 ? word : capitalize(word)))
      .join(''),
  pascal: (words) => words.map(capitalize).join(''),
  ada: (words) => words.map(capitalize).join('_'),
  snake: (words) => words.join('_'),
};

export function spellName(neutral, convention) {
  const spell = conventions[convention];
  if (!spell) {
    throw new Error(`Unknown naming convention "${convention}"`);
  }
  return spell(neutral.split('-'));
}

// Machine identifiers must be ASCII. Use a reserved family of symbol
// names for spellings that would merge when read as neutral words.
export function machineSymbol(identifier, spelled) {
  if (
    !spelled.startsWith('utid_') &&
    /^\p{ASCII}+$/u.test(spelled) &&
    neutralName(spelled) === identifier
  ) {
    return spelled;
  }
  return encodedSymbol(identifier);
}

export function encodedSymbol(identifier, width = 1) {
  return `utid_${[...identifier].map((c) => c.codePointAt(0).toString(16).padStart(width, '0')).join('_')}`;
}

export function readMachineSymbol(symbol) {
  if (symbol.startsWith('utid_')) {
    const parts = symbol.slice(5).split('_');
    if (parts.every((part) => /^[0-9a-f]{1,6}$/u.test(part))) {
      const points = parts.map((part) => Number.parseInt(part, 16));
      if (points.every((point) => point <= 0x10ffff)) {
        const name = points
          .map((point) => String.fromCodePoint(point))
          .join('');
        if (/^[\p{L}_][\p{L}\p{M}\p{N}_-]*$/u.test(name)) {
          return name;
        }
      }
    }
  }
  return neutralName(symbol);
}

// Apply `rename(name, role)` to every declared name; role is "function" or
// "variable" so languages such as C# can spell methods differently.
export function renameDeclared(program, rename, keepMemberSpelling = false) {
  const declared = declaredNames(program);
  const functionNames = new Set(program.functions.map((item) => item.name));
  const change = (identifier) => {
    if (!declared.has(identifier)) {
      return identifier;
    }
    return rename(
      identifier,
      functionNames.has(identifier) ? 'function' : 'variable'
    );
  };
  const changeReference = (identifier) => {
    const dot = identifier.indexOf('.');
    return dot > 0 && !declared.has(identifier)
      ? change(identifier.slice(0, dot)) + identifier.slice(dot)
      : change(identifier);
  };
  const renameReference = (current, field) => {
    const spelling = current[field];
    const renamed = changeReference(spelling);
    return {
      ...current,
      [field]: renamed,
      ...(keepMemberSpelling &&
        spelling !== renamed &&
        spelling.includes('.') &&
        !current.sourceMember && { sourceMember: spelling }),
    };
  };
  const changeClosureBindings = (closure) => {
    const renamed = { ...closure };
    for (const field of [
      'parameters',
      'captures',
      'mutableCaptures',
      'callableCaptures',
    ]) {
      if (closure[field]) {
        renamed[field] = closure[field].map(change);
      }
    }
    return renamed;
  };
  const renameItem = (current) => {
    switch (current.kind) {
      case 'Name':
      case 'FunctionReference':
        return renameReference(current, 'name');
      case 'Call':
      case 'CppTemplateCall':
        return renameReference(current, 'callee');
      case 'Declaration':
      case 'Catch':
      case 'Assignment':
      case 'AssignmentExpression':
      case 'IndexAssignment':
        return { ...current, name: change(current.name) };
      case 'CountingLoop':
      case 'ForEach':
      case 'Query':
        return { ...current, variable: change(current.variable) };
      case 'Lambda':
      case 'BlockLambda':
        return changeClosureBindings(current);
      default:
        return current;
    }
  };
  const renamed = rewrite(program, (current) =>
    current.kind === 'InstanceMethod'
      ? {
          ...current,
          parameters: current.parameters.map((parameter) => ({
            ...parameter,
            name: change(parameter.name),
          })),
        }
      : renameItem(current)
  );
  return {
    ...renamed,
    ...(renamed.mainParameters && {
      mainParameters: renamed.mainParameters.map((parameter) => ({
        ...parameter,
        name: change(parameter.name),
      })),
    }),
    functions: mapOrigins(renamed.functions, (item) => ({
      ...item,
      name: change(item.name),
      parameters: item.parameters.map((parameter) => ({
        ...parameter,
        name: change(parameter.name),
      })),
    })),
  };
}

// Words each language reserves. A declared name spelled as one of them gets a
// suffix, which `restoreReserved` drops again when reading it back.
const reservedLists = {
  ...scalarKeywords,
  javascript:
    'arguments break case catch class const continue debugger default delete do else eval export extends false finally for function if import in instanceof let new null return super switch this throw true try typeof var void while with yield await',
  typescript:
    'arguments break case catch class const continue debugger default delete do else eval export extends false finally for function if import in instanceof let new null return super switch this throw true try typeof var void while with yield await enum',
  python:
    'and as assert async await break class continue def del elif else except false finally for from global if import in is lambda none nonlocal not or pass raise return true try while with yield print',
  ruby: 'alias and begin break case class def defined do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield',
  lua: 'and break do else elseif end false for function goto if in local nil not or repeat return then true until while',
  php: 'abstract and array as break callable case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile eval exit extends final finally fn for foreach function global goto if implements include instanceof insteadof interface isset list match namespace new or print private protected public readonly require return static switch throw trait try unset use var while xor yield',
  c: 'auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while bool true false main',
  cpp: 'and auto bool break case catch char class const continue default delete do double else enum explicit export extern false float for friend goto if inline int long mutable namespace new not or private protected public register return short signed sizeof static struct switch template this throw true try typedef typename union unsigned using virtual void volatile while xor main',
  csharp:
    'abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sbyte sealed short sizeof static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while',
  java: 'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static super switch synchronized this throw throws transient try void volatile while true false null var',
  go: 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var true false nil main',
  rust: 'abstract as async await become box break const continue crate do dyn else enum extern false final fn for gen if impl in let loop macro match mod move mut override priv pub ref return self static struct super trait true try type typeof unsafe unsized use virtual where while yield main',
  kotlin:
    'as break class continue do else false for fun if in interface is null object package return super this throw true try typealias typeof val var when while',
  swift:
    'associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public rethrows static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as catch false is nil super self throw throws true try',
  perl: 'if elsif else unless while until for foreach last next redo return my our local sub package use no require and or not xor eq ne lt gt le ge cmp print',
  dart: 'abstract as assert async await break case catch class const continue covariant default deferred do dynamic else enum export extends extension external factory false final finally for function get hide if implements import in interface is late library mixin new null on operator part required rethrow return set show static super switch sync this throw true try typedef var void while with yield main print',
  scala:
    'abstract case catch class def do else extends false final finally for forsome if implicit import lazy match new null object override package private protected return sealed super this throw trait try true type val var while with yield',
  julia:
    'baremodule begin break catch const continue do else elseif end export false finally for function global if import let local macro module quote return struct true try using while length',
  r: 'if else repeat while function for next break true false null inf nan na in',
  objc: 'auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while bool id self super nil yes no in out inout bycopy byref oneway main',
  nim: 'addr and as asm bind block break case cast concept const continue converter defer discard distinct div do elif else end enum except export finally for from func if import in include interface is isnot iterator let macro method mixin mod nil not notin object of or out proc ptr raise ref return shl shr static template try tuple type using var when while xor yield echo result stdout int string bool true false',
  d: 'abstract alias align asm assert auto body bool break byte case cast catch cdouble cent cfloat char class const continue creal dchar debug default delegate delete deprecated do double else enum export extern false final finally float for foreach foreach_reverse function goto idouble if ifloat immutable import in inout int interface invariant ireal is lazy long macro mixin module new nothrow null out override package pragma private protected public pure real ref return scope shared short static struct super switch synchronized template this throw true try typeid typeof ubyte ucent uint ulong union unittest ushort version void wchar while with text write writeln main',
  pascal:
    'and array asm begin break case const constructor continue destructor div do downto else end exit file for forward function goto if implementation in inherited inline interface label mod nil not object of on operator or packed procedure program record repeat result self set shl shr string then to type unit until uses var while with xor true false write writeln int64 boolean length setlength utintegerarray utrealarray uttextarray main',
  fortran:
    'allocatable call character contains count do else end exit function if implicit integer intent logical mod module none parity print product program recursive repeat result return size stop subroutine then use value while write main',
  ada: 'abort abs abstract accept access aliased all and array at begin body case constant declare delay delta digits do else elsif end entry exception exit for function generic goto if in interface is limited loop mod new not null of or others out overriding package parallel pragma private procedure protected raise range record rem renames requeue return reverse select separate some subtype synchronized tagged task terminate then type until use when while with xor put put_line new_line long_io ut_integers ut_texts ut_reals integer_io long_long_integer boolean string true false main',
  vb: 'addhandler addressof alias and andalso as boolean byref byte byval call case catch cbool cbyte cchar cdate cdbl cdec char cint class clng cobj const continue csbyte cshort csng cstr ctype cuint culng cushort date decimal declare default delegate dim directcast do double each else elseif end endif enum erase error event exit false finally for friend function get gettype getxmlnamespace global gosub goto handles if implements imports in inherits integer interface is isnot let lib like long loop me mod module mustinherit mustoverride mybase myclass namespace narrowing new next not nothing notinheritable notoverridable object of on operator option optional or orelse overloads overridable overrides paramarray partial private property protected public raiseevent readonly redim rem removehandler resume return sbyte select set shadows shared short single static step stop string structure sub synclock then throw to true try trycast typeof uinteger ulong ushort using variant wend when while widening with withevents writeonly xor console vblf main program',
  matlab:
    'break case catch classdef continue disp else elseif end false fix for fprintf function global if otherwise parfor persistent rem result return source sprintf spmd switch true try while',
  zig: 'addrspace align allowzero and anyframe anytype asm break callconv catch comptime const continue defer else enum errdefer error export extern false fn for if inline linksection noalias noinline nosuspend opaque or orelse packed pub resume return struct suspend switch test threadlocal true try undefined union unreachable usingnamespace var volatile while out buffer writer init std common_library main',
  lean: 'abbrev at axiom break by calc class continue deriving do else end example export extends false for from fun have if import in inductive instance let local macro match mut mutual namespace notation open partial private protected pure repeat return section show structure syntax then theorem this true universe variable where while with default main commonlibrary',
  rocq: 'as at cofix definition else end eval exists fix fixpoint for forall fun if in let load match mod module return set struct then type where with pure stop bind loop_while for_range print print_line line_end digits show value call run item with_item with_item_at filled size default outcome going returned action tt unit negb andb orb list nil cons string bool true false nat length commonlibrary common_library main no_arguments real_of_integer real_gt real_ge real_scale real_scaled real_remainder real_ratio real_magnitude real_nearest real_shortest real_zeros real_trim real_format real_render show_real default_real default_real_array real_item real_with_item_at real_with_item real_filled real_size ut_struct ut_struct_zero',
  nasm: 'ut_print_real ut_real_remainder',
  gas: 'ut_print_real ut_real_remainder',
  arm64: 'ut_print_real ut_real_remainder',
  llvm: 'ut_print_real ut_real_remainder',
  wat: 'print_real real_remainder',
  cil: 'printreal newrealarray',
  jvm: 'printreal newrealarray',
  gml: 'all and array_create array_length begin break case catch constructor continue default delete depth direction div do else end enum exit false finally for friction function global globalvar gravity health hspeed id if image_index lives local mod new noone not or other persistent repeat return score self show_debug_message solid speed sprite_index static string switch then throw true try until var visible vspeed while with x xor y',
  bash: 'case coproc dirname do done echo elif else esac fi for function if in local printf return select then time until while',
  groovy:
    'abstract as assert boolean break byte case catch char class const continue def default do double else enum extends false final finally float for goto if implements import in instanceof int interface long native new null package private protected public return short static super switch synchronized this threadsafe throw throws transient true try var void volatile while print println',
};

export const reservedWords = Object.fromEntries(
  Object.entries(reservedLists).map(([language, words]) => [
    language,
    new Set(words.split(' ')),
  ])
);

// Ada and Nim names cannot end with an underscore.
const reservedSuffixes = { ada: '_Value', nim: 'Value' };

// A spelled name that does not collide with a reserved word of the language.
export function avoidReserved(spelled, language) {
  return reservedWords[language]?.has(spelled.toLowerCase())
    ? `${spelled}${reservedSuffixes[language] ?? '_'}`
    : spelled;
}

// Reserved words a program may declare a name over: the built-in procedures
// and types the writer avoids, which a programmer may also shadow. A name
// read with the suffix and such a stem (Nim's `intValue`) is the
// programmer's own and is kept as spelled.
const declarableReserved = Object.fromEntries(
  Object.entries({
    bash: 'echo printf dirname',
    dart: 'print',
    groovy: 'print println',
    fortran: 'print write',
    matlab: 'builtin disp fix fprintf rem sprintf',
    nim: 'echo stdout int string bool',
    pascal: 'write writeln int64 boolean string',
    perl: 'print',
    php: 'echo print',
    python: 'print',
  }).map(([language, words]) => [language, new Set(words.split(' '))])
);

// The reserved word a spelled name was written for: Nim's `resultValue` and
// Ada's `Result_Value` read back as `result`. A name whose stem is not
// reserved, or is a reserved word a program may declare, keeps its suffix.
export function restoreReserved(spelled, language) {
  const suffix = reservedSuffixes[language] ?? '_';
  const stem = spelled.endsWith(suffix) ? spelled.slice(0, -suffix.length) : '';
  const lower = stem.toLowerCase();
  return reservedWords[language]?.has(lower) &&
    !declarableReserved[language]?.has(lower)
    ? stem
    : spelled;
}

// Languages whose names are ASCII letters, digits and underscores only (or
// whose compilers accept other letters only with extra flags). A name in
// another script is transliterated for them; what has no transliteration
// is written as its code point ("u4e16").
const asciiOnly = new Set([
  'ada',
  'bash',
  'c',
  'cpp',
  'dart',
  'fortran',
  'gml',
  'lua',
  'matlab',
  'objc',
  'pascal',
  'perl',
  'r',
  'zig',
]);

export const asciiNames = (language, syntax = {}) =>
  asciiOnly.has(language) || Boolean(syntax.machine);

// Each letter and its Latin spelling, lower case.
const latinPairs =
  'а a б b в v г g д d е e ё e ж zh з z и i й y к k л l м m н n о o п p ' +
  'р r с s т t у u ф f х kh ц ts ч ch ш sh щ shch ъ _ ы y ь _ э e ю yu ' +
  'я ya і i ї yi є ye ґ g ў u α a β b γ g δ d ε e ζ z η i θ th ι i κ k ' +
  'λ l μ m ν n ξ x ο o π p ρ r σ s ς s τ t υ y φ f χ ch ψ ps ω o ß ss ' +
  'æ ae œ oe ø o å a ł l đ d ð d þ th ı i';

const latin = new Map(
  latinPairs
    .split(' ')
    .flatMap((word, at, words) => (at % 2 ? [] : [[word, words[at + 1]]]))
    .map(([letter, spelled]) => [letter, spelled === '_' ? '' : spelled])
);

// Latin letters with marks and the letters without them (no Unicode
// normalization, so that the Rust twin writes the same names).
const marked = [
  ...'àáâãäåçèéêëìíîïñòóôõöùúûüýÿāăąćĉċčďēĕėęěĝğġģĥĩīĭįĵķĺļľńņňōŏőŕŗřśŝşšţťũūŭůűųŵŷźżžơưǎǐǒǔǖǘǚǜǟǡǧǩǫǭǰǵǹǻȁȃȅȇȉȋȍȏȑȓȕȗșțȟȧȩȫȭȯȱȳ',
];
const unmarked =
  'aaaaaaceeeeiiiinooooouuuuyyaaaccccdeeeeegggghiiiijklllnnnooorrrssssttuuuuuuwyzzzouaiouuuuuaagkoojgnaaaeeiioorruusthaeooooy';
marked.forEach((letter, at) => latin.set(letter, unmarked[at]));

function latinLetter(letter) {
  const lower = letter.toLowerCase();
  const spelled = latin.get(lower) ?? lower;
  if (!/^[a-z0-9_]*$/.test(spelled)) {
    return `u${letter.codePointAt(0).toString(16)}`;
  }
  return letter === lower ? spelled : capitalize(spelled);
}

// A spelled name in the letters a language accepts.
export function asciiName(spelled, language, syntax) {
  // eslint-disable-next-line no-control-regex
  if (!asciiNames(language, syntax) || /^[\x00-\x7f]*$/.test(spelled)) {
    return spelled;
  }
  return [...spelled]
    .map((letter) => (letter < '\x80' ? letter : latinLetter(letter)))
    .join('');
}

export function forEachNamePart(program, visit) {
  walk(program, (current) => {
    // Parameters can be plain records or lambda names, so walking child
    // nodes alone misses a shadowed constructor and a reused counter.
    for (const parameter of current.parameters ?? []) {
      const id = typeof parameter === 'string' ? parameter : parameter.name;
      if (id) {
        visit(id);
      }
    }
    for (const field of ['name', 'variable', 'callee']) {
      const value = current[field];
      if (typeof value === 'string') {
        value.split('.').forEach(visit);
      }
    }
  });
}
