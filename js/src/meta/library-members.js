import { declaredNames, neutralName } from '../formal/names.js';
import { splitVersion } from '../formal/versions.js';
import { librarySpellings } from './ontology.js';
import { runtimeOperation } from './runtime-operations.js';
import { name, node } from './tree.js';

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

export function librarySource(program, language) {
  return {
    ecmaBindings: ecmaSourceBindings(program, language),
    imports: new Set(program.imports ?? []),
  };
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
  return undefined;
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
      language === 'java'
        ? '.codePointCount(0, text.length())'
        : '.codePointCount(0, text.length)'
    );
  }
  return undefined;
}

function javaEncodedLength(receiver, typeOf) {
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

function swiftStringViewLength(receiver, typeOf) {
  for (const [view, kind] of [
    ['.unicodeScalars', 'TextLength'],
    ['.utf8', 'TextUtf8Length'],
  ]) {
    const text = textBeforeView(receiver, view, typeOf);
    if (text) {
      return textLengthOperation(kind, text, `${view}.count`);
    }
  }
  return undefined;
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

const compoundTextLengths = {
  dart: { 'property:length': dartTextLength },
  java: { 'property:length': javaEncodedLength },
  javascript: { 'property:length': ecmaEncodedLength },
  kotlin: { 'property:size': kotlinEncodedLength },
  ruby: {
    'property:bytesize': rubyEncodedLength,
    'method:bytesize': rubyEncodedLength,
  },
  rust: { 'method:count': rustCharCount },
  swift: { 'property:count': swiftStringViewLength },
  typescript: { 'property:length': ecmaEncodedLength },
};

function resolveReceiver(current, language, typeOf, source, shadowed) {
  const [form, member, receiver] = memberAccess(current, typeOf);
  if (!receiver) {
    return undefined;
  }
  const compound = compoundTextLengths[language]?.[`${form}:${member}`];
  const compoundLength = compound?.(receiver, typeOf, source, shadowed);
  if (compoundLength) {
    return compoundLength;
  }
  const type = typeOf(receiver);
  const word = current.callee ?? current.name;
  const spelling = () =>
    current.sourceMember ??
    (word?.includes('.') && !word.startsWith('.')
      ? word
      : `${receiver.name ?? ''}.${member}`);
  const textLength = type === 'text' && textLengthKind(form, member, language);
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
    if (lengthKind && type === 'text') {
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

function qualifiedLengthCall(
  current,
  language,
  version,
  typeOf,
  shadowed,
  imports
) {
  const { callee, arguments: args } = current;
  if (
    (language === 'java' && version !== '1.4') ||
    (language === 'kotlin' && !imports.size && !shadowed('code-point-count'))
  ) {
    return wholeCodePointCount(current, typeOf, language);
  }
  const [value] = args;
  if (
    language === 'go' &&
    callee === 'utf8.RuneCountInString' &&
    imports.has('import "unicode/utf8"') &&
    !shadowed('utf8') &&
    args.length === 1 &&
    typeOf(value) === 'text'
  ) {
    return textLengthOperation('TextLength', value, callee);
  }
  return undefined;
}

function resolveCall(
  current,
  language,
  version,
  typeOf,
  shadowed,
  { imports }
) {
  const { callee, arguments: args } = current;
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
  if (shadowed(callee.split(/\.|::/u)[0])) {
    return current;
  }
  const [value] = args;
  const type = args.length === 1 ? typeOf(value) : undefined;
  if (hasSpelling(absMember, 'call', callee, language)) {
    return numeric(type)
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

export function resolveLibraryExpression(
  current,
  language,
  typeOf,
  shadowed,
  source
) {
  if (
    !language ||
    current.library ||
    !['Name', 'Call', 'Method'].includes(current.kind)
  ) {
    return current;
  }
  const { id, version } = splitVersion(language);
  return (
    resolveReceiver(current, id, typeOf, source, shadowed) ??
    (current.kind === 'Call'
      ? resolveCall(current, id, version, typeOf, shadowed, source)
      : current)
  );
}
