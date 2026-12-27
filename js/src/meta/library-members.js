import { splitVersion } from './language-id.js';
import { declaredNames, neutralName } from './names.js';
import { librarySpellings } from './ontology.js';
import { runtimeOperation } from './runtime-operations.js';
import { name, node, text, walk } from './tree.js';

const absMember = 'library-absolute-value';
const scalarLength = 'library-scalar-length';
const utf16Length = 'library-utf16-length';
const utf8Length = 'library-utf8-length';
const arrayLength = 'library-array-length';
export const absoluteValueName = 'absolute-value';

const hasSpelling = (term, form, spelling, language) =>
  librarySpellings(term, form, language).includes(spelling);

export const overloadedLength = (form, spelling, language) =>
  hasSpelling(utf16Length, form, spelling, language) ||
  hasSpelling(utf8Length, form, spelling, language) ||
  hasSpelling(scalarLength, form, spelling, language);

export function absoluteValue(callee, args) {
  return callee === absoluteValueName && args.length === 1
    ? node('AbsoluteValue', { arguments: args })
    : undefined;
}

export function absoluteValueSpelling(language, type, shadowed = false) {
  if (['c', 'objc'].includes(language) && type === 'real') {
    return librarySpellings(absMember, 'call', language).find(
      (word) => word === 'fabs'
    );
  }
  if (language === 'rust') {
    return librarySpellings(absMember, 'call', language).find((spelling) =>
      spelling.startsWith(type === 'real' ? 'f64::' : 'i64::')
    );
  }
  const [call] = librarySpellings(absMember, 'call', language);
  const [method] = librarySpellings(absMember, 'method', language);
  return shadowed || !call ? method && `.${method}` : call;
}

function methodCall(current, method) {
  if (current.kind !== 'Call') {
    return [];
  }
  const { callee, arguments: args } = current;
  const suffix = `.${method}`;
  if (callee === suffix) {
    return args;
  }
  return callee.endsWith(suffix)
    ? [name(callee.slice(0, -suffix.length)), ...args]
    : [];
}

function memberAccess(current, typeOf) {
  if (current.kind === 'Method') {
    return ['property', current.name, current.receiver];
  }
  const call = current.kind === 'Call';
  const word = call ? current.callee : current.name;
  if (call && word.startsWith('.')) {
    if (current.arguments.length === 1) {
      return ['method', word.slice(1), current.arguments[0]];
    }
    return [];
  }
  const dot = word.lastIndexOf('.');
  if (dot > 0 && (!call || current.arguments.length === 0)) {
    const receiver = name(word.slice(0, dot));
    return [
      call ? 'method' : 'property',
      word.slice(dot + 1),
      { ...receiver, type: typeOf(receiver) },
    ];
  }
  return [];
}

const numeric = (type) => type === 'integer' || type === 'real';
const array = (value, type) =>
  value.kind === 'Name' && type?.startsWith('array');
const withSpelling = (operation, sourceMember) => ({
  ...operation,
  sourceMember,
});
const textLengthOperation = (kind, text, spelling) =>
  withSpelling(runtimeOperation(kind, [{ ...text, type: 'text' }]), spelling);
const utf8Encoding = (encoding) =>
  encoding?.kind === 'Text' && /^utf-?8$/iu.test(encoding.value);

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

const surrogatePairs = String.raw`[\uD800-\uDBFF][\uDC00-\uDFFF]`;
const utf8ReplacementWidths = [
  [String.raw`[\u0080-\u07FF]`, 2],
  [String.raw`[\u0800-\uFFFF]`, 3],
  [surrogatePairs, 4],
];

function ecmaReplacedText(current, pattern, width) {
  const [text, regex, replacement, ...extra] = methodCall(current, 'replace');
  if (
    extra.length ||
    !isCall(regex, 'new RegExp', 2) ||
    !isText(regex.arguments[0], pattern) ||
    !isText(regex.arguments[1], 'g') ||
    replacement?.kind !== 'Text' ||
    replacement.value.length !== width ||
    !/^[\x20-\x7e]+$/u.test(replacement.value) ||
    replacement.value.includes('$')
  ) {
    return undefined;
  }
  return text;
}

function ecmaReplacementLength(receiver, typeOf, ecmaBindings) {
  if (
    receiver.kind !== 'Call' ||
    !receiver.callee.endsWith('.replace') ||
    ecmaBindings.has('reg-exp')
  ) {
    return undefined;
  }
  const scalar = ecmaReplacedText(receiver, surrogatePairs, 1);
  if (scalar && typeOf(scalar) === 'text') {
    return textLengthOperation(
      'TextLength',
      scalar,
      '.replace(surrogatePairs).length'
    );
  }
  const utf8 = utf8ReplacementWidths.reduce(
    (current, [pattern, width]) =>
      current && ecmaReplacedText(current, pattern, width),
    receiver
  );
  return utf8 && typeOf(utf8) === 'text'
    ? textLengthOperation('TextUtf8Length', utf8, '.replace(utf8Widths).length')
    : undefined;
}

function ecmaEncodedLength(receiver, typeOf, { ecmaBindings }) {
  if (
    receiver.kind === 'Call' &&
    receiver.callee === 'Array.from' &&
    receiver.arguments.length === 1 &&
    !ecmaBindings.has('array') &&
    typeOf(receiver.arguments[0]) === 'text'
  ) {
    return textLengthOperation(
      'TextLength',
      receiver.arguments[0],
      'Array.from().length'
    );
  }
  const [encoder, text, ...extras] = methodCall(receiver, 'encode');
  if (
    encoder?.kind === 'Call' &&
    encoder.callee === 'new TextEncoder' &&
    !encoder.arguments.length &&
    !ecmaBindings.has('text-encoder') &&
    text &&
    !extras.length &&
    typeOf(text) === 'text'
  ) {
    return textLengthOperation(
      'TextUtf8Length',
      text,
      'new TextEncoder().encode().length'
    );
  }
  return ecmaReplacementLength(receiver, typeOf, ecmaBindings);
}

function textLengthKind(form, member, language) {
  if (hasSpelling(utf16Length, form, member, language)) {
    return 'TextUtf16Length';
  }
  if (hasSpelling(scalarLength, form, member, language)) {
    return 'TextLength';
  }
  if (hasSpelling(utf8Length, form, member, language)) {
    return 'TextUtf8Length';
  }
  return undefined;
}

function utf8EncodedText(current, typeOf) {
  const [text, encoding, ...extras] = methodCall(current, 'encode');
  return text &&
    utf8Encoding(encoding) &&
    !extras.length &&
    typeOf(text) === 'text'
    ? text
    : undefined;
}

function wholeCodePointCount(current, typeOf, language) {
  const argumentsWithReceiver = methodCall(current, 'codePointCount');
  if (argumentsWithReceiver.length !== 3) {
    return undefined;
  }
  const [text, start, end] = argumentsWithReceiver;
  const lengthOperand = end.arguments?.[0];
  if (
    text.kind === 'Name' &&
    typeOf(text) === 'text' &&
    start.kind === 'Number' &&
    start.value === 0 &&
    typeOf(start) === 'integer' &&
    end.kind === 'TextUtf16Length' &&
    lengthOperand?.kind === 'Name' &&
    lengthOperand.name === text.name
  ) {
    return textLengthOperation(
      'TextLength',
      text,
      ['java', 'groovy'].includes(language)
        ? '.codePointCount(0, text.length())'
        : '.codePointCount(0, text.length)'
    );
  }
  return undefined;
}

function jvmEncodedLength(receiver, typeOf) {
  const [text, encoding, ...extra] = methodCall(receiver, 'getBytes');
  if (
    text &&
    typeOf(text) === 'text' &&
    utf8Encoding(encoding) &&
    !extra.length
  ) {
    return textLengthOperation(
      'TextUtf8Length',
      text,
      '.getBytes(UTF-8).length'
    );
  }
  return undefined;
}

// Decoding UTF-8 bytes as Latin-1 gives one code unit per byte.
// Removing continuation bytes leaves exactly one code unit per scalar.
function javaScalarLength(receiver, typeOf, { imports }, shadowed) {
  const [decoded, pattern, replacement, ...extra] = methodCall(
    receiver,
    'replaceAll'
  );
  if (
    !isCall(decoded, 'new java.lang.String', 2) ||
    !isText(pattern, String.raw`[\x80-\xBF]`) ||
    !isText(replacement, '') ||
    extra.length ||
    imports.size ||
    shadowed('java')
  ) {
    return undefined;
  }
  const [bytes, charset] = decoded.arguments;
  const [sample, encoding, ...arguments_] = methodCall(bytes, 'getBytes');
  return isText(charset, 'ISO-8859-1') &&
    sample &&
    utf8Encoding(encoding) &&
    !arguments_.length &&
    typeOf(sample) === 'text'
    ? textLengthOperation(
        'TextLength',
        sample,
        '.replaceAll(continuation bytes).length()'
      )
    : undefined;
}

function textBeforeView(receiver, suffix, typeOf) {
  if (receiver.kind === 'Name' && receiver.name.endsWith(suffix)) {
    const text = name(receiver.name.slice(0, -suffix.length));
    if (typeOf(text) === 'text') {
      return text;
    }
  }
  return undefined;
}

function dartTextLength(receiver, typeOf, { imports }, shadowed) {
  const text = textBeforeView(receiver, '.runes', typeOf);
  if (text) {
    return textLengthOperation('TextLength', text, '.runes.length');
  }
  if (
    receiver.kind === 'Call' &&
    receiver.callee === 'utf8.encode' &&
    imports.has('import "dart:convert"') &&
    !shadowed('utf8') &&
    receiver.arguments.length === 1 &&
    typeOf(receiver.arguments[0]) === 'text'
  ) {
    return textLengthOperation(
      'TextUtf8Length',
      receiver.arguments[0],
      'utf8.encode(text).length'
    );
  }
  return undefined;
}

function kotlinEncodedLength(receiver, typeOf, { imports }, shadowed) {
  const [text, encoding, ...extra] = methodCall(receiver, 'toByteArray');
  if (
    !imports.size &&
    !shadowed('to-byte-array') &&
    !shadowed('charsets') &&
    text &&
    typeOf(text) === 'text' &&
    encoding?.kind === 'Name' &&
    encoding.name === 'Charsets.UTF_8' &&
    !extra.length
  ) {
    return textLengthOperation(
      'TextUtf8Length',
      text,
      '.toByteArray(Charsets.UTF_8).size'
    );
  }
  return undefined;
}

function swiftStringViewLength(receiver, typeOf, { legacy = false } = {}) {
  for (const [view, kind] of [
    ['.unicodeScalars', 'TextLength'],
    ['.utf8', 'TextUtf8Length'],
  ]) {
    const text = textBeforeView(receiver, view, typeOf);
    if (text) {
      return textLengthOperation(
        kind,
        text,
        legacy ? `count(text${view})` : `${view}.count`
      );
    }
  }
  return undefined;
}

function scalarText(receiver, typeOf) {
  const type = typeOf(receiver);
  if (type === 'text') {
    return receiver;
  }
  return type === 'integer'
    ? node('Interpolation', { parts: [{ ...receiver, type }] })
    : undefined;
}

function rustCharCount(receiver, typeOf) {
  const [text, ...extras] = methodCall(receiver, 'chars');
  return text && !extras.length && typeOf(text) === 'text'
    ? textLengthOperation('TextLength', text, '.chars().count()')
    : undefined;
}

function rubyEncodedLength(receiver, typeOf) {
  const text = utf8EncodedText(receiver, typeOf);
  return text
    ? textLengthOperation('TextUtf8Length', text, '.encode(UTF-8).bytesize')
    : undefined;
}

const cppHeader = (imports, header) =>
  [...imports].some(
    (line) => /^#\s*include\s*(<[^>]+>)/u.exec(line)?.[1] === header
  );

function cppUtf32Converter(converter, imports) {
  return (
    converter?.kind === 'CppTemplateCall' &&
    converter.callee === 'std::wstring_convert' &&
    converter.typeArguments === 'std :: codecvt_utf8 < char32_t > , char32_t' &&
    !converter.arguments.length &&
    cppHeader(imports, '<codecvt>') &&
    cppHeader(imports, '<locale>')
  );
}

function cppFullByteRange(start, end) {
  if (end.kind !== 'Binary' || end.operator !== 'add') {
    return undefined;
  }
  const [text, ...dataArguments] = methodCall(start, 'data');
  const [endText, ...endArguments] = methodCall(end.left, 'data');
  return text?.kind === 'Name' &&
    !dataArguments.length &&
    endText?.kind === 'Name' &&
    endText.name === text.name &&
    !endArguments.length &&
    end.right.kind === 'TextUtf8Length' &&
    end.right.arguments[0]?.name === text.name
    ? text
    : undefined;
}

function cppDecodedLength(receiver, typeOf, { imports }) {
  const args = methodCall(receiver, 'from_bytes');
  const [converter, start, end] = args;
  if (args.length !== 3 || !cppUtf32Converter(converter, imports)) {
    return undefined;
  }
  const text = cppFullByteRange(start, end);
  return text && typeOf(text) === 'text'
    ? textLengthOperation('TextLength', text, '.from_bytes().size()')
    : undefined;
}

const textMembers = {
  cpp: { 'method:size': cppDecodedLength },
  dart: { 'property:length': dartTextLength },
  groovy: { 'property:length': jvmEncodedLength },
  java: {
    'method:length': javaScalarLength,
    'property:length': jvmEncodedLength,
  },
  javascript: { 'property:length': ecmaEncodedLength },
  kotlin: { 'property:size': kotlinEncodedLength },
  ruby: {
    'property:bytesize': rubyEncodedLength,
    'method:bytesize': rubyEncodedLength,
  },
  rust: { 'method:count': rustCharCount, 'method:to_string': scalarText },
  scala: { 'property:length': jvmEncodedLength },
  swift: { 'property:count': swiftStringViewLength },
  typescript: { 'property:length': ecmaEncodedLength },
};

function supportsTextLength(language, receiver, type, source) {
  return (
    type === 'text' &&
    (language !== 'cpp' ||
      (receiver.kind === 'Name' && cppHeader(source.imports, '<string>')))
  );
}

function resolveReceiver(current, language, typeOf, source, shadowed) {
  const [form, member, receiver] = memberAccess(current, typeOf);
  if (!receiver) {
    return undefined;
  }
  const compound = textMembers[language]?.[`${form}:${member}`];
  const operation = compound?.(receiver, typeOf, source, shadowed);
  if (operation) {
    return operation;
  }
  const type = typeOf(receiver);
  const word = current.callee ?? current.name;
  const spelling = () =>
    current.sourceMember ??
    (word?.includes('.') && !word.startsWith('.')
      ? word
      : `${receiver.name ?? ''}.${member}`);
  const textLength =
    supportsTextLength(language, receiver, type, source) &&
    textLengthKind(form, member, language);
  if (textLength) {
    return textLengthOperation(textLength, receiver, spelling());
  }
  if (
    array(receiver, type) &&
    hasSpelling(arrayLength, form, member, language)
  ) {
    return node('Length', { array: receiver });
  }
  if (
    form === 'method' &&
    hasSpelling(absMember, form, member, language) &&
    numeric(type)
  ) {
    return withSpelling(
      absoluteValue(absoluteValueName, [receiver]),
      spelling()
    );
  }
  return undefined;
}

function resolveLengthCall(current, language, version, typeOf, type) {
  const { callee, arguments: args } = current;
  const lengthKind = textLengthKind('call', callee, language);
  const arrayCall = hasSpelling(arrayLength, 'call', callee, language);
  if (!lengthKind && !arrayCall) {
    return undefined;
  }
  if (args.length === 1) {
    const [value] = args;
    if (
      lengthKind &&
      type === 'text' &&
      !(language === 'python' && version === '2')
    ) {
      return textLengthOperation(lengthKind, value, callee);
    }
    if (language === 'python' && version !== '2' && callee === 'len') {
      const text = utf8EncodedText(value, typeOf);
      if (text) {
        return textLengthOperation(
          'TextUtf8Length',
          text,
          'len(text.encode(UTF-8))'
        );
      }
    }
    if (arrayCall && array(value, type)) {
      return node('Length', { array: value });
    }
  }
  return { ...current, unresolvedMember: callee };
}

const qualifiedScalarLengths = {
  d: { call: 'std.utf.count', imports: ['import std.utf'] },
  go: { call: 'utf8.RuneCountInString', imports: ['import "unicode/utf8"'] },
  nim: {
    call: 'unicode.runeLen',
    imports: ['import unicode', 'import std/unicode'],
  },
  zig: {
    call: 'std.unicode.utf8CountCodepoints',
    imports: ['const std = @ import ( std ) ;'],
  },
};

function qualifiedLengthCall(
  current,
  language,
  version,
  typeOf,
  shadowed,
  imports
) {
  if (
    (language === 'java' && version !== '1.4') ||
    (['groovy', 'kotlin', 'scala'].includes(language) &&
      !imports.size &&
      !shadowed('code-point-count'))
  ) {
    return wholeCodePointCount(current, typeOf, language);
  }

  return importedScalarCount(current, language, typeOf, shadowed, imports);
}

function importedScalarCount(current, language, typeOf, shadowed, imports) {
  const { callee, arguments: args } = current;
  const [value] = args;
  const binding = qualifiedScalarLengths[language];
  if (
    binding?.call === callee &&
    (language !== 'zig' || current.catchUnreachable) &&
    binding.imports.some((source) => imports.has(source)) &&
    !shadowed(callee.split(/[.:]/u)[0]) &&
    args.length === 1 &&
    typeOf(value) === 'text'
  ) {
    return textLengthOperation('TextLength', value, callee);
  }
  if (language === 'zig' && binding.call === callee) {
    return { ...current, unresolvedMember: callee };
  }
  return undefined;
}

const isCall = (value, callee, arity) =>
  value?.kind === 'Call' &&
  value.callee === callee &&
  value.arguments.length === arity;
const isText = (node, value) => node?.kind === 'Text' && node.value === value;

const rocqOfNat = 'Stdlib.ZArith.BinInt.Z.of_nat';
const rocqString = 'Stdlib.Strings.String';

function rocqScalarSample(length) {
  if (!isCall(length, 'Stdlib.Lists.List.length', 1)) {
    return undefined;
  }
  const [filter] = length.arguments;
  if (!isCall(filter, 'Stdlib.Lists.List.filter', 2)) {
    return undefined;
  }
  const [predicate, characters] = filter.arguments;
  if (
    predicate.kind !== 'Lambda' ||
    predicate.parameters.length !== 1 ||
    !isCall(characters, `${rocqString}.list_ascii_of_string`, 1) ||
    !isCall(predicate.body, 'Corelib.Init.Datatypes.orb', 2)
  ) {
    return undefined;
  }
  const [parameter] = predicate.parameters;
  const isOctet = (value) => {
    const code = isCall(value, rocqOfNat, 1) && value.arguments[0];
    if (!isCall(code, 'Stdlib.Strings.Ascii.nat_of_ascii', 1)) {
      return false;
    }
    const [octet] = code.arguments;
    return octet.kind === 'Name' && octet.name === parameter;
  };
  const [lower, upper] = predicate.body.arguments;
  if (
    isCall(lower, 'Stdlib.ZArith.BinInt.Z.ltb', 2) &&
    isCall(upper, 'Stdlib.ZArith.BinInt.Z.leb', 2) &&
    isOctet(lower.arguments[0]) &&
    lower.arguments[1].kind === 'Number' &&
    lower.arguments[1].value === 128 &&
    upper.arguments[0].kind === 'Number' &&
    upper.arguments[0].value === 192 &&
    isOctet(upper.arguments[1])
  ) {
    return characters.arguments[0];
  }
  return undefined;
}

function rocqTextLength(current, { typeOf, shadowed }) {
  if (
    !isCall(current, rocqOfNat, 1) ||
    shadowed('Stdlib') ||
    shadowed('Corelib')
  ) {
    return undefined;
  }
  const [length] = current.arguments;
  if (isCall(length, `${rocqString}.length`, 1)) {
    const [sample] = length.arguments;
    return typeOf(sample) === 'text'
      ? textLengthOperation(
          'TextUtf8Length',
          sample,
          'Z.of_nat (String.length text)'
        )
      : undefined;
  }
  const sample = rocqScalarSample(length);
  if (sample && typeOf(sample) === 'text') {
    return textLengthOperation(
      'TextLength',
      sample,
      'List.filter UTF-8 start bytes'
    );
  }
  return undefined;
}

const adaUtf8Package = 'ada.strings.utf_encoding.wide_wide_strings';

function adaEncodingCall(current, method, arity) {
  return (
    current?.kind === 'Call' &&
    current.callee.toLowerCase() === `${adaUtf8Package}.${method}` &&
    current.arguments.length === arity
  );
}

function adaDecodedText(current, typeOf) {
  if (!adaEncodingCall(current, 'decode', 1)) {
    return undefined;
  }
  const input = current.arguments[0];
  if (input.kind === 'Text' && input.value.startsWith(' ')) {
    return { ...input, value: input.value.slice(1) };
  }
  if (input.kind === 'Interpolation' && input.parts.length === 2) {
    const [prefix, text] = input.parts;
    if (isText(prefix, ' ') && typeOf(text) === 'text') {
      return text;
    }
  }
  return undefined;
}

function adaTextLengths({ left, operator, right }, context) {
  const { imports, shadowed, typeOf } = context;
  if (
    operator !== 'subtract' ||
    left.kind !== 'AdaArrayLength' ||
    right.kind !== 'Number' ||
    right.value !== 1 ||
    typeOf(right) !== 'integer' ||
    !imports.has(`with ${adaUtf8Package}`) ||
    shadowed('ada')
  ) {
    return undefined;
  }
  const encoded = adaEncodingCall(left.value, 'encode', 2);
  const [decoded, scheme] = encoded ? left.value.arguments : [left.value];
  if (
    encoded &&
    (scheme.kind !== 'Name' ||
      scheme.name.toLowerCase() !== 'ada.strings.utf_encoding.utf_8')
  ) {
    return undefined;
  }
  const text = adaDecodedText(decoded, typeOf);
  return (
    text &&
    textLengthOperation(
      encoded ? 'TextUtf8Length' : 'TextLength',
      text,
      encoded ? "Encode (UTF_8)'Length - 1" : "Decode'Length - 1"
    )
  );
}

function pascalSystemArgument(current, routine) {
  if (
    current?.kind === 'Call' &&
    current.callee.toLowerCase() === `system.${routine}` &&
    current.arguments.length === 1
  ) {
    return current.arguments[0];
  }
  return undefined;
}

function pascalEncodedLength(current, conversion, { typeOf, shadowed }) {
  if (shadowed('system')) {
    return undefined;
  }
  const counted = pascalSystemArgument(current, 'length');
  const decoded = pascalSystemArgument(counted, conversion);
  const text = pascalSystemArgument(decoded, 'utf8decode');
  return text && typeOf(text) === 'text' ? text : undefined;
}

function pascalUtf8Length(current, context) {
  const text = pascalEncodedLength(current, 'utf8encode', context);
  return text && textLengthOperation('TextUtf8Length', text, current.callee);
}

function pascalScalarLength({ left, operator, right }, context) {
  if (
    operator !== 'subtract' ||
    right.kind !== 'Number' ||
    right.value !== 1 ||
    context.typeOf(right) !== 'integer'
  ) {
    return undefined;
  }
  const text = pascalEncodedLength(left, 'unicodestringtoucs4string', context);
  return (
    text && textLengthOperation('TextLength', text, 'System.Length(UCS4) - 1')
  );
}

function python2EncodedLength(
  current,
  encoding,
  { imports, shadowed, typeOf }
) {
  if (imports.size || shadowed('len') || !isCall(current, 'len', 1)) {
    return undefined;
  }
  const [decoded, encoded, ...extra] = methodCall(
    current.arguments[0],
    'encode'
  );
  if (!decoded || extra.length || !encoding(encoded)) {
    return undefined;
  }
  const [text, codec, ...decodeExtra] = methodCall(decoded, 'decode');
  return text &&
    !decodeExtra.length &&
    utf8Encoding(codec) &&
    typeOf(text) === 'text'
    ? text
    : undefined;
}

function python2Utf8Length(current, context) {
  if (context.version !== '2') {
    return undefined;
  }
  const text = python2EncodedLength(current, utf8Encoding, context);
  return (
    text &&
    textLengthOperation('TextUtf8Length', text, 'len(decoded.encode(UTF-8))')
  );
}

const utf32LeEncoding = (encoding) =>
  encoding?.kind === 'Text' && /^utf-32-?le$/iu.test(encoding.value);

function python2ScalarLength(current, context) {
  const { left, operator, right } = current;
  if (
    context.version !== '2' ||
    operator !== 'floorDivide' ||
    !integerFour(right, context.typeOf)
  ) {
    return undefined;
  }
  const text = python2EncodedLength(left, utf32LeEncoding, context);
  return (
    text &&
    textLengthOperation(
      'TextLength',
      text,
      'len(decoded.encode(UTF-32LE)) // 4'
    )
  );
}

const integerFour = (node, typeOf) =>
  node.kind === 'Number' && node.value === 4 && typeOf(node) === 'integer';

function dotnetEncodedText(
  current,
  encoding,
  { language, typeOf, imports, shadowed }
) {
  if (current.kind !== 'Call' || current.arguments.length !== 1) {
    return undefined;
  }
  const vb = language === 'vb';
  const method = `System.Text.Encoding.${encoding}.GetByteCount`;
  const callee = vb ? current.callee.toLowerCase() : current.callee;
  const standard = vb ? method.toLowerCase() : method;
  const rootQualified = `${vb ? 'global.' : 'global::'}${standard}`;
  const alias = vb ? /^imports\s+system\s*=/iu : /^using\s+System\s*=/u;
  const [text] = current.arguments;
  if (typeOf(text) !== 'text') {
    return undefined;
  }
  return callee === rootQualified ||
    (callee === standard &&
      !shadowed('system') &&
      ![...imports].some((line) => alias.test(line)))
    ? text
    : undefined;
}

function dotnetUtf8Length(current, context) {
  const text = dotnetEncodedText(current, 'UTF8', context);
  return text && textLengthOperation('TextUtf8Length', text, current.callee);
}

function dotnetScalarLength(current, context) {
  const { left, operator, right } = current;
  if (operator !== 'divide' || !integerFour(right, context.typeOf)) {
    return undefined;
  }
  const text = dotnetEncodedText(left, 'UTF32', context);
  return (
    text &&
    textLengthOperation('TextLength', text, 'Encoding.UTF32.GetByteCount / 4')
  );
}

function luaLeadingBytePattern(pattern) {
  if (pattern?.kind !== 'Interpolation' || pattern.parts.length !== 3) {
    return false;
  }
  const [start, range, end] = pattern.parts;
  const bytes = [128, 45, 191];
  return (
    isText(start, '[^') &&
    isText(end, ']') &&
    isCall(range, 'string.char', bytes.length) &&
    range.arguments.every(
      (byte, index) => byte.kind === 'Number' && byte.value === bytes[index]
    )
  );
}

function luaScalarCount(current, { version, typeOf, shadowed }) {
  const [first, substitution] = current.arguments;
  if (version !== '5.1' && isCall(current, 'utf8.len', 1)) {
    return typeOf(first) === 'text'
      ? textLengthOperation('TextLength', first, current.callee)
      : undefined;
  }
  if (
    !isCall(current, 'select', 2) ||
    first.kind !== 'Number' ||
    first.value !== 2 ||
    shadowed('string') ||
    !isCall(substitution, 'string.gsub', 3)
  ) {
    return undefined;
  }
  const [text, pattern, replacement] = substitution.arguments;
  if (
    typeOf(text) === 'text' &&
    isText(replacement, '') &&
    luaLeadingBytePattern(pattern)
  ) {
    return textLengthOperation('TextLength', text, 'select(2, string.gsub)');
  }
  return undefined;
}

function phpScalarCount(current, { typeOf }) {
  const [pattern, text] = current.arguments;
  if (
    isCall(current, 'preg_match_all', 2) &&
    (isText(pattern, '/./us') || isText(pattern, '/./su')) &&
    typeOf(text) === 'text'
  ) {
    return textLengthOperation('TextLength', text, current.callee);
  }
  return undefined;
}

function perlTextLength(current, { typeOf, imports, shadowed }) {
  if (!isCall(current, 'length', 1) || !imports.has('use utf8')) {
    return undefined;
  }
  const [value] = current.arguments;
  if (
    imports.has('use Encode ( )') &&
    !shadowed('encode') &&
    isCall(value, 'Encode::encode', 2)
  ) {
    const [encoding, text] = value.arguments;
    if (utf8Encoding(encoding) && typeOf(text) === 'text') {
      return textLengthOperation(
        'TextUtf8Length',
        text,
        'length(Encode::encode)'
      );
    }
  }
  if (!imports.has('use bytes') && typeOf(value) === 'text') {
    return textLengthOperation('TextLength', value, current.callee);
  }
  return undefined;
}

function matlabContinuationTest({ kind, operator, left, right }) {
  if (
    kind !== 'Binary' ||
    operator !== 'notEqual' ||
    right.kind !== 'Number' ||
    right.value !== 128 ||
    !isCall(left, 'bitand', 2)
  ) {
    return undefined;
  }
  const [bytes, mask] = left.arguments;
  return mask.kind === 'Number' && mask.value === 192 ? bytes : undefined;
}

function matlabTextLength(current, { typeOf, shadowed }) {
  const [argument] = current.arguments;
  const scalars = isCall(current, 'sum', 1);
  if (scalars ? shadowed('bitand') : !isCall(current, 'numel', 1)) {
    return undefined;
  }
  const encoded = scalars ? matlabContinuationTest(argument) : argument;
  if (shadowed('unicode2native') || !isCall(encoded, 'unicode2native', 2)) {
    return undefined;
  }
  const [text, encoding] = encoded.arguments;
  if (!utf8Encoding(encoding) || typeOf(text) !== 'text') {
    return undefined;
  }
  return textLengthOperation(
    scalars ? 'TextLength' : 'TextUtf8Length',
    text,
    scalars ? 'sum(non-continuation UTF-8 bytes)' : 'numel(unicode2native)'
  );
}

function rTextLength(current, { typeOf, shadowed }) {
  if (!isCall(current, 'nchar', 2)) {
    return undefined;
  }
  const [value, mode] = current.arguments;
  if (mode.kind !== 'NamedArgument' || mode.name !== 'type') {
    return undefined;
  }
  if (isText(mode.value, 'chars') && typeOf(value) === 'text') {
    return textLengthOperation('TextLength', value, 'nchar(type = chars)');
  }
  if (
    isText(mode.value, 'bytes') &&
    !shadowed('enc2utf8') &&
    isCall(value, 'enc2utf8', 1) &&
    typeOf(value.arguments[0]) === 'text'
  ) {
    return textLengthOperation(
      'TextUtf8Length',
      value.arguments[0],
      'nchar(enc2utf8, type = bytes)'
    );
  }
  return undefined;
}

const configuredTextLengths = {
  csharp: dotnetUtf8Length,
  lua: luaScalarCount,
  matlab: matlabTextLength,
  pascal: pascalUtf8Length,
  perl: perlTextLength,
  php: phpScalarCount,
  python: python2Utf8Length,
  r: rTextLength,
  rocq: rocqTextLength,
  swift: ({ callee, arguments: args }, { version, typeOf }) =>
    version === '1' && callee === 'count' && args.length === 1
      ? swiftStringViewLength(args[0], typeOf, { legacy: true })
      : undefined,
  vb: dotnetUtf8Length,
};

const binaryMembers = {
  ada: adaTextLengths,
  csharp: dotnetScalarLength,
  pascal: pascalScalarLength,
  python: python2ScalarLength,
  vb: dotnetScalarLength,
};

function parenthesizedArrayIndex(current, language, typeOf) {
  // Resolve a(i) against the array binding in the current lexical scope.
  if (
    ['scala', 'vb', 'ada'].includes(language) &&
    current.kind === 'Call' &&
    current.arguments.length === 1
  ) {
    const [index] = current.arguments;
    const receiver = name(current.callee);
    const type = typeOf(receiver);
    if (array(receiver, type)) {
      return node('Index', { array: { ...receiver, type }, index });
    }
  }
  return undefined;
}

function isPowerCall(language, callee, args, shadowed) {
  return (
    args.length === 2 &&
    hasSpelling('library-power', 'call', callee, language) &&
    !shadowed(callee) &&
    !shadowed(callee.split(/[.:]/u)[0])
  );
}

function resolveCall(
  current,
  language,
  version,
  typeOf,
  shadowed,
  { imports, luaBindings }
) {
  const { callee, arguments: args } = current;
  if (isPowerCall(language, callee, args, shadowed)) {
    const binary = node('Binary', {
      operator: 'power',
      left: args[0],
      right: args[1],
    });
    return mixedOperands(binary, { language, typeOf, shadowed }) ?? binary;
  }
  if (isGoProductConversion(current, language, typeOf, shadowed)) {
    return args[0];
  }
  const qualified = qualifiedLengthCall(
    current,
    language,
    version,
    typeOf,
    shadowed,
    imports
  );
  if (qualified) {
    return qualified;
  }
  const isShadowed = (word) =>
    !(
      current.sourceMember === word &&
      ((language === 'go' && word === 'len') ||
        (language === 'julia' && word === 'length'))
    ) &&
    (shadowed(word) || luaBindings.has(word));
  if (isShadowed(callee.split(/\.|::/u)[0])) {
    return current;
  }
  if (
    language === 'gml' &&
    callee === 'chr' &&
    args.length === 1 &&
    args[0].kind === 'Number' &&
    args[0].value === 0
  ) {
    return text('\0');
  }
  const configured = configuredTextLengths[language]?.(current, {
    language,
    version,
    typeOf,
    shadowed: isShadowed,
    imports,
  });
  if (configured) {
    return configured;
  }
  return resolveScalarCall(current, language, version, imports, typeOf);
}

function resolveScalarCall(current, language, version, imports, typeOf) {
  const { callee, arguments: args } = current;
  const [value] = args;
  const type = args.length === 1 ? typeOf(value) : undefined;
  // Sprint inserts spaces between adjacent non-string operands. A single
  // integer or string uses the same conversion as Rust's to_string().
  if (hasSpelling('library-format-text', 'call', callee, language)) {
    const scalar =
      args.length === 1 && imports.has('import "fmt"')
        ? scalarText(value, typeOf)
        : undefined;
    return scalar ?? { ...current, unresolvedMember: callee };
  }
  if (hasSpelling(absMember, 'call', callee, language)) {
    return numeric(type) ||
      (args.length === 1 && value.kind === 'Name' && !type)
      ? withSpelling(absoluteValue(absoluteValueName, args), callee)
      : { ...current, unresolvedMember: callee };
  }
  const length = resolveLengthCall(current, language, version, typeOf, type);
  if (length) {
    return length;
  }
  if (
    ['library-print', 'library-format-text'].some((term) =>
      hasSpelling(term, 'format', callee, language)
    )
  ) {
    return { ...current, unresolvedMember: callee };
  }
  return current;
}

// A Go conversion on a real product enforces the rounding already
// required by the binary64 meta operation. Keep integer casts distinct.
function isGoProductConversion(current, id, typeOf, shadowed) {
  return (
    id === 'go' &&
    current.callee === 'float64' &&
    current.arguments.length === 1 &&
    current.arguments[0].kind === 'Binary' &&
    current.arguments[0].operator === 'multiply' &&
    typeOf(current.arguments[0]) === 'real' &&
    !shadowed('float64')
  );
}

// Remove a conversion only when the containing numeric operation supplies
// that promotion itself. Standalone calls and shadowed conversions survive.
const conversions = new Map(
  Object.entries({
    ada: 'long_float',
    go: 'float64',
    kova: 'f64',
    lean: 'Float.ofInt',
    nim: 'float',
    swift: 'Double',
    python: 'float',
    fortran: 'real',
  })
);

function promotedInteger(cast, language, shadowed) {
  if (cast.kind === 'ToReal') {
    return cast.operand;
  }
  if (cast.kind === 'Name' && ['ruby', 'scala'].includes(language)) {
    const suffix = language === 'ruby' ? '.to_f' : '.toDouble';
    if (cast.name.endsWith(suffix)) {
      return name(cast.name.slice(0, -suffix.length));
    }
  }
  if (cast.kind !== 'Call') {
    return;
  }
  if (language === 'blood' || language === 'kotlin') {
    const args = methodCall(cast, language === 'blood' ? 'to_f64' : 'toDouble');
    return args.length === 1 ? args[0] : undefined;
  }
  return conversionArgument(cast, language, shadowed);
}

function conversionArgument(cast, language, shadowed) {
  const callee = ['ada', 'fortran'].includes(language)
    ? cast.callee.toLowerCase()
    : cast.callee;
  if (callee !== conversions.get(language) || shadowed(cast.callee)) {
    return;
  }
  const args = cast.arguments;
  if (language === 'fortran') {
    return args.length === 2 && args[1].kind === 'Number' && args[1].value === 8
      ? args[0]
      : undefined;
  }
  return args.length === 1 ? args[0] : undefined;
}

// A runtime exponent can be negative. Infer the operation again without
// the casts so that a real power never becomes an integer power.
function promotedPower(current, left, right, typeOf) {
  const operands = {
    left: left ?? current.left,
    right: right ?? current.right,
  };
  if (typeOf(node('Binary', { operator: 'power', ...operands })) === 'real') {
    return { ...current, ...operands };
  }
}

function isDivision(current) {
  return (
    current.operator === 'divide' ||
    current.operator === 'realDivide' ||
    (current.operator === 'floorDivide' && current.slashDivision)
  );
}

function mixedOperands(current, { language, typeOf, shadowed }) {
  const division = isDivision(current);
  const integer = (value) => {
    const operand = promotedInteger(value, language, shadowed);
    return operand && typeOf(operand) === 'integer'
      ? { ...operand, type: 'integer' }
      : undefined;
  };
  const left = integer(current.left);
  const right = integer(current.right);
  if (left && right && division) {
    return { ...current, left, right, operator: 'realDivide' };
  }
  if (!left && !right) {
    return;
  }
  if (current.operator === 'power') {
    return promotedPower(current, left, right, typeOf);
  }
  const partner = typeOf(left ? current.right : current.left);
  if (partner === 'real' || (division && partner === 'integer')) {
    return {
      ...current,
      ...(division ? { operator: 'realDivide' } : {}),
      ...(left ? { left } : { right }),
    };
  }
}

function resolveBinary(current, settings) {
  return (
    mixedOperands(current, settings) ??
    binaryMembers[settings.language]?.(current, settings) ??
    current
  );
}

export function resolveLibraryExpression(
  current,
  language,
  typeOf,
  shadowed,
  source
) {
  if (!language || current.library) {
    return current;
  }
  const { id, version } = splitVersion(language);
  if (
    current.kind === 'CUnsignedCharCast' &&
    ['c', 'objc'].includes(id) &&
    current.operand.kind === 'Index'
  ) {
    const { array, index } = current.operand;
    if (typeOf(array) === 'text' && typeOf(index) === 'integer') {
      return runtimeOperation('TextUtf8Byte', [array, index]);
    }
  }
  if (current.kind === 'Binary') {
    return resolveBinary(current, {
      language: id,
      version,
      typeOf,
      imports: source.imports,
      shadowed,
    });
  }
  if (!['Name', 'Call', 'Method'].includes(current.kind)) {
    return current;
  }
  return (
    resolveReceiver(current, id, typeOf, source, shadowed) ??
    parenthesizedArrayIndex(current, id, typeOf) ??
    (current.kind === 'Call'
      ? resolveCall(current, id, version, typeOf, shadowed, source)
      : current)
  );
}
