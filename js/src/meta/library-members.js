import { librarySpellings } from './ontology.js';
import { textOperation } from './text-operations.js';
import { name, node } from './tree.js';

const absMember = 'library-absolute-value';
const scalarLength = 'library-scalar-length';
const utf16Length = 'library-utf16-length';
const arrayLength = 'library-array-length';
export const absoluteValueName = 'absolute-value';

const hasSpelling = (term, form, spelling, language) =>
  librarySpellings(term, form, language).includes(spelling);

export const overloadedLength = (form, spelling, language) =>
  hasSpelling(utf16Length, form, spelling, language) ||
  hasSpelling(
    scalarLength,
    form === 'call' ? form : 'member',
    spelling,
    language
  );

export function absoluteValue(callee, args) {
  return callee === absoluteValueName && args.length === 1
    ? node('AbsoluteValue', { arguments: args })
    : undefined;
}

export const absoluteValueCall = (language, value) => ({
  callee: absoluteValueSpelling(language, value.type),
  arguments: value.arguments,
});

export function absoluteValueSpelling(language, type) {
  if (language === 'rust') {
    return librarySpellings(absMember, 'call', language).find((spelling) =>
      spelling.startsWith(type === 'real' ? 'f64::' : 'i64::')
    );
  }
  return (
    librarySpellings(absMember, 'call', language)[0] ??
    librarySpellings(absMember, 'method', language).map((word) => `.${word}`)[0]
  );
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

function textLengthKind(form, member, language) {
  if (hasSpelling(utf16Length, form, member, language)) {
    return 'TextUtf16Length';
  }
  if (hasSpelling(scalarLength, 'member', member, language)) {
    return 'TextLength';
  }
  return undefined;
}

function resolveReceiver(current, language, typeOf) {
  const [form, member, receiver] = memberAccess(current, typeOf);
  if (!receiver) {
    return undefined;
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
    return withSpelling(textOperation(textLength, [receiver]), spelling());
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

function resolveCall(current, language, typeOf, shadowed) {
  const { callee, arguments: args } = current;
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
  const scalar = hasSpelling(scalarLength, 'call', callee, language);
  const arrayCall = hasSpelling(arrayLength, 'call', callee, language);
  if (scalar || arrayCall) {
    if (scalar && type === 'text') {
      return withSpelling(textOperation('TextLength', args), callee);
    }
    if (arrayCall && type && array(value, type)) {
      return node('Length', { array: value });
    }
    return { ...current, unresolvedMember: callee };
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

export function resolveLibraryExpression(current, language, typeOf, shadowed) {
  if (
    !language ||
    current.library ||
    !['Name', 'Call', 'Method'].includes(current.kind)
  ) {
    return current;
  }
  return (
    resolveReceiver(current, language, typeOf) ??
    (current.kind === 'Call'
      ? resolveCall(current, language, typeOf, shadowed)
      : current)
  );
}
