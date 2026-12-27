import { text } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';
import { characterCode } from './cpp-characters.js';

const encoder = new globalThis.TextEncoder();
const decoder = new globalThis.TextDecoder('utf-8', {
  fatal: true,
  ignoreBOM: true,
});

// C++ hex escapes consume all following hex digits, octal at most three.
// Only decode escapes whose byte is independently an ASCII character.
function literal(raw) {
  const tokens = /[^\\]+|\\(?:x[0-9a-fA-F]+|[0-7]{1,3}|.)?/gu;
  let result = '';
  for (const [token] of raw.matchAll(tokens)) {
    if (token.startsWith('\\')) {
      const code = characterCode(token);
      if (code === undefined) {
        return;
      }
      result += String.fromCharCode(code);
    } else {
      result += token;
    }
  }
  return result;
}

function integer(item, bindings) {
  if (item.kind === 'Name') {
    const value = bindings.get(item.name)?.value;
    return value?.kind === 'Number' ? value.value : undefined;
  }
  if (
    item.kind === 'Number' &&
    item.type === 'integer' &&
    Number.isInteger(item.value) &&
    Math.abs(item.value) <= 32767
  ) {
    return item.value;
  }
}

// substr clips the requested byte count but throws for an invalid position.
// A counted constructor instead requires the entire range to exist.
function slice(value, args, bindings, counted) {
  const bytes = encoder.encode(value);
  const bounds = args.map((arg) => integer(arg, bindings));
  if (counted) {
    bounds.unshift(0);
  }
  if (bounds.some((n) => n === undefined || n < 0) || bounds.length > 2) {
    return;
  }
  const [start = 0, count = bytes.length] = bounds;
  if (start > bytes.length || (counted && count > bytes.length)) {
    return;
  }
  const end = Math.min(start + count, bytes.length);
  // Even an empty slice must not start inside a multibyte scalar.
  if ([start, end].some((i) => (bytes[i] & 0xc0) === 0x80)) {
    return;
  }
  const result = decoder.decode(bytes.subarray(start, end));
  return result.includes('\0') ? undefined : result;
}

function literalView(args, bindings) {
  const value = literal(args[0].raw);
  if (value === undefined) {
    return;
  }
  // The pointer-only overload stops at the first NUL.
  return args.length === 1
    ? value.split('\0', 1)[0]
    : slice(value, args.slice(1), bindings, true);
}

function view(args, bindings) {
  const [first] = args;
  if (first?.kind === 'CppStringLiteral') {
    return literalView(args, bindings);
  }
  if (args.length !== 1) {
    return;
  }
  if (first.kind === 'Name') {
    const previous = bindings.get(first.name)?.value;
    return previous?.kind === 'Text' ? previous.value : undefined;
  }
  if (first.kind === 'Call' && first.callee.endsWith('.substr')) {
    const previous = bindings.get(
      first.callee.slice(0, -'.substr'.length)
    )?.value;
    if (previous?.kind === 'Text') {
      return slice(previous.value, first.arguments, bindings, false);
    }
  }
}

function declaration(item, bindings, imported) {
  if (
    item.mutable ||
    bindings.has(item.name) ||
    item.value?.kind !== 'CppDirectInitializer'
  ) {
    return;
  }
  const type = item.cppType?.replace('source:const ', 'source:');
  const args = item.value.arguments;
  if (
    type === 'source:int' &&
    args.length === 1 &&
    args[0].kind === 'Number' &&
    integer(args[0], bindings) !== undefined
  ) {
    return args[0];
  }
  if (
    type === 'source:std :: string_view' ||
    (imported && type === 'source:string_view')
  ) {
    const value = view(args, bindings);
    if (value !== undefined) {
      return inheritOrigin({ ...text(value), type: 'text' }, item.value);
    }
  }
}

function printed(item, bindings) {
  if (item.kind === 'Interpolation') {
    const parts = item.parts.map((part) => printed(part, bindings));
    return parts.every(Boolean) && inheritOrigin({ ...item, parts }, item);
  }
  if (
    item.kind === 'Text' ||
    (item.kind === 'Number' && integer(item, bindings) !== undefined)
  ) {
    return item;
  }
  const entry = item.kind === 'Name' && bindings.get(item.name);
  if (entry) {
    entry.printed = true;
    return inheritOrigin({ ...item, type: entry.value.type }, item);
  }
}

function lowerMain(program) {
  let imported = program.imports.includes('using std::string_view');
  const bindings = new Map();
  const statements = [];
  for (const item of program.main.statements) {
    if (item.kind === 'Import' && item.text === 'using std::string_view') {
      imported = true;
    } else if (item.kind === 'Declaration') {
      const value = declaration(item, bindings, imported);
      if (!value) {
        return;
      }
      bindings.set(item.name, { value });
      const local = { ...item, type: value.type, value };
      delete local.cppType;
      delete local.cppFileOrder;
      statements.push(inheritOrigin(local, item));
    } else if (item.kind === 'Print') {
      const value = printed(item.value, bindings);
      if (!value) {
        return;
      }
      statements.push(inheritOrigin({ ...item, value }, item));
    } else if (['Blank', 'Comment'].includes(item.kind)) {
      statements.push(item);
    } else {
      return;
    }
  }
  if (
    ![...bindings.values()].some(
      (entry) => entry.printed && entry.value.kind === 'Text'
    )
  ) {
    return;
  }
  return inheritOrigin(
    {
      ...program.main,
      statements: statements.filter(
        (s) => s.kind !== 'Declaration' || bindings.get(s.name).printed
      ),
    },
    program.main
  );
}

// With no other functions, literal-backed views cannot outlive their storage.
// Validate every use before removing imports and folding intermediate views.
export function lowerCppStringViews(program, to) {
  if (
    to === 'cpp' ||
    !program.imports?.includes('#include <string_view>') ||
    program.functions?.length ||
    program.mainParameters?.length ||
    !program.main?.statements
  ) {
    return program;
  }
  const main = lowerMain(program);
  return main ? inheritOrigin({ ...program, main }, program) : program;
}
