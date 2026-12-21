import { wideArgument, variadicValue } from './wide-accumulators.js';
import { node, rewrite, text, walk } from '../meta/tree.js';
import { splitVersion } from './versions.js';
import { libraryEnd, topLevel } from './objpak-reader.js';
import { isReal } from './numbers.js';
import routines from '../../../data/runtime/text-building.json' with { type: 'json' };

const runtimeId = (id) => (id === 'objc' ? 'c' : id);
const runtimeName = (id) => (id === 'zig' ? 'utText' : 'ut_text');

// strformat parses a decoded string. Quote the assembled pattern once,
// including the source of each field. fmt"..." is a raw string in Nim.
export function nimInterpolation(emitter, parts) {
  emitter.uses.add('strformat');
  const pattern = parts
    .map((part) =>
      part.kind === 'Text'
        ? part.value.replaceAll('{', '{{').replaceAll('}', '}}')
        : `{${emitter.expression(part).replaceAll('}', '\\}')}}`
    )
    .join('');
  return /["\\\n\r\t\0]/u.test(pattern)
    ? `fmt(${emitter.quote(pattern)})`
    : `fmt"${pattern}"`;
}

// A literal inside a replacement field can close the Python f-string or
// introduce a forbidden backslash. Literal segments outside fields are safe.
export function requiresConcatenation(syntax, parts) {
  if (syntax.textJoin === 'concatenation') {
    return true;
  }
  if (syntax.id !== 'python') {
    return false;
  }
  return parts.some((part) => {
    if (part.kind === 'Text') {
      return false;
    }
    let nested = false;
    walk(part, ({ kind }) => {
      nested ||= kind === 'Text' || kind === 'Interpolation';
    });
    return nested;
  });
}

// R and Lua 5.1 round large integers on implicit conversion to text.
export function exactIntegerText(emitter, value) {
  if (
    value.type === 'integer' &&
    (emitter.syntax.printLineWithIo || emitter.id === 'r')
  ) {
    return `${emitter.runtimeOperations.get('IntegerText')}(${emitter.expression(value)})`;
  }
  return undefined;
}

// A single field has no .. operator to coerce it. Booleans also require
// explicit conversion even when adjacent fields are strings.
export function luaConcatenation(emitter, parts) {
  return parts
    .map((part) => {
      if (part.kind === 'Text') {
        return emitter.quote(part.value);
      }
      return (
        exactIntegerText(emitter, part) ??
        (parts.length === 1 || part.type === 'boolean'
          ? `tostring(${emitter.expression(part)})`
          : emitter.expression(part, 6))
      );
    })
    .join(' .. ');
}

// A single computed field still converts its value to text. Without the
// empty literal, a join of one element returns the unconverted expression.
export function dotConcatenation(emitter, parts) {
  const fields =
    parts.length === 1 && parts[0].kind !== 'Text'
      ? [text(''), ...parts]
      : parts;
  return fields
    .map((part) =>
      part.kind === 'Text'
        ? emitter.quote(part.value)
        : emitter.expression(part, 6)
    )
    .join(' . ');
}

export function nameTextBuilder(program, id) {
  const base = runtimeName(id);
  const names = new Set();
  const plain = (value) => value.toLowerCase().replaceAll('_', '');
  const add = (value) => {
    if (value) {
      names.add(plain(value.split('.')[0]));
    }
  };
  walk(program, ({ name, variable, callee, kind, parameters }) => {
    add(name);
    add(variable);
    add(callee);
    if (kind === 'Function') {
      parameters.forEach((parameter) => add(parameter.name));
    }
  });
  let candidate = base;
  for (
    let suffix = 2;
    [...names].some((name) => name.startsWith(plain(candidate)));
    suffix += 1
  ) {
    candidate = `${base}${suffix}`;
  }
  return candidate;
}

export function buildsText(program) {
  // Count occurrences because a shared expression can have both roles.
  let printed = 0;
  let interpolations = 0;
  walk(program, (current) => {
    if (current.kind === 'Print' && current.value?.kind === 'Interpolation') {
      printed++;
    }
    if (current.kind === 'Interpolation') {
      interpolations++;
    }
  });
  return interpolations > printed;
}

export function textRuntimeLines(id, name) {
  return routines[runtimeId(id)]
    .replaceAll('$TEXT$', name)
    .trimEnd()
    .split('\n');
}

// Mask only the unchanged runtime, preserving offsets in the concrete tree.
export function textBuildingSource(source, syntax) {
  const id = runtimeId(syntax.id);
  const definitions = [];
  const bindings = [];
  const routine = routines[id];
  if (!routine) {
    return { source, definitions, bindings };
  }
  const [comment, heading] = routine.split('\n');
  const before = heading.split('$TEXT$')[0];
  const base = runtimeName(id);
  const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const head = new RegExp(
    `^[ \\t]*${escape(comment)}\\r?\\n[ \\t]*${escape(before)}(${base}[0-9]*)`,
    'gmu'
  );
  for (const match of source.matchAll(head)) {
    if (!topLevel(source, match.index, syntax)) {
      continue;
    }
    const end = libraryEnd(
      source,
      match.index,
      routine.replaceAll('$TEXT$', match[1]),
      syntax
    );
    if (end !== undefined) {
      definitions.push([match.index, end]);
      bindings.push(match[1]);
    }
  }
  let masked = source;
  for (const [start, end] of definitions) {
    masked =
      masked.slice(0, start) +
      source.slice(start, end).replace(/[^\r\n]/g, ' ') +
      masked.slice(end);
  }
  return { source: masked, definitions, bindings };
}

// A single computed part is still text. A lone literal keeps its usual form.
export function constructedText(parts) {
  const merged = [];
  for (const part of parts.flatMap((part) =>
    part.kind === 'Interpolation' ? part.parts : [part]
  )) {
    if (part.kind === 'Text' && merged.at(-1)?.kind === 'Text') {
      merged[merged.length - 1] = text(merged.at(-1).value + part.value);
    } else if (part.kind !== 'Text' || part.value !== '') {
      merged.push(part);
    }
  }
  return merged.length && (merged.length !== 1 || merged[0].kind !== 'Text')
    ? node('Interpolation', { parts: merged })
    : (merged[0] ?? text(''));
}

export function recognizeBuiltTextCalls(program, { from } = {}, readPercent) {
  const { textBuildingBindings = [], ...rest } = program;
  if (!textBuildingBindings.length) {
    return program;
  }
  const id = splitVersion(from).id;
  const bindings = new Set(textBuildingBindings);
  return rewrite(rest, (current) => {
    if (current.kind !== 'Call') {
      return current;
    }
    const [format, ...values] = current.arguments;
    if (id === 'fortran') {
      return bindings.has(current.callee) && values.length === 0 && format
        ? node('BuiltTextPart', { value: format })
        : current;
    }
    if (
      bindings.has(current.callee.replace(/_bool$/u, '')) &&
      current.callee.endsWith('_bool') &&
      values.length === 0 &&
      format
    ) {
      return node('BuiltTextPart', { value: format });
    }
    if (!bindings.has(current.callee) || format?.kind !== 'Text') {
      return current;
    }
    const parts =
      id === 'zig'
        ? zigBuilderParts(format.value, values)
        : readPercent(format.value, values);
    return parts ? constructedText(parts.map(unwrapTextPart)) : current;
  });
}

const unwrapTextPart = (part) =>
  part.kind === 'BuiltTextPart' ? part.value : part;

function zigBuilderParts(format, values) {
  return values.length === 1 && values[0].kind === 'ArrayLiteral'
    ? zigTextParts(format, values[0].elements)
    : undefined;
}

function zigTextParts(format, values) {
  let index = 0;
  let literal = '';
  const parts = [];
  for (const piece of format.split(/(\{\{|\}\}|\{(?:any|[ds])?\}|[{}])/u)) {
    if (piece === '{{' || piece === '}}') {
      literal += piece[0];
    } else if (piece.startsWith('{') && piece.length > 1) {
      if (literal) {
        parts.push(text(literal));
      }
      literal = '';
      if (index >= values.length) {
        return undefined;
      }
      parts.push(values[index++]);
    } else if (piece === '{' || piece === '}') {
      return undefined;
    } else {
      literal += piece;
    }
  }
  if (literal) {
    parts.push(text(literal));
  }
  return index === values.length ? parts : undefined;
}
// Keyword dialects join native strings and wrap only converted scalars.
const textPart = (value) => node('BuiltTextPart', { value });
const isCall = (value, callee) =>
  value?.kind === 'Call' && value.callee.toLowerCase() === callee;

const readNativeText = {
  pascal(current, callee, [value, flag]) {
    if (callee === 'system.concat') {
      return node('BuiltTextJoin', { parts: current.arguments });
    }
    if (
      callee === 'system.chr' &&
      value?.kind === 'Number' &&
      [0, 10, 13].includes(value.value) &&
      !flag
    ) {
      return text(String.fromCharCode(value.value));
    }
    if (callee === 'sysutils.inttostr' && value && !flag) {
      return textPart(value);
    }
    if (
      callee === 'sysutils.lowercase' &&
      isCall(value, 'sysutils.booltostr') &&
      value.arguments.length === 2 &&
      value.arguments[1].value === true
    ) {
      return textPart(value.arguments[0]);
    }
    return current;
  },
  fortran(current, callee, [value, flag]) {
    if (
      callee === 'trim' &&
      !flag &&
      isCall(value, 'merge') &&
      value.arguments.length === 3 &&
      value.arguments[0].value === 'true ' &&
      value.arguments[1].value === 'false'
    ) {
      return textPart(value.arguments[2]);
    }
    return current;
  },
  ada(current, callee, [value, flag, last]) {
    if (
      value &&
      !flag &&
      [
        'ada.strings.unbounded.to_string',
        'ada.strings.unbounded.to_unbounded_string',
      ].includes(callee)
    ) {
      return value;
    }
    if (
      value?.kind === 'AdaTextImage' &&
      ((callee === 'ada.strings.fixed.trim' &&
        flag?.name?.toLowerCase() === 'ada.strings.left' &&
        !last) ||
        (callee === 'ada.characters.handling.to_lower' && !flag))
    ) {
      return textPart(value.value);
    }
    return current;
  },
};

// Ada.Characters.Latin_1 names the ASCII controls in code point order.
export const adaControls = (
  'NUL SOH STX ETX EOT ENQ ACK BEL BS HT LF VT FF CR SO SI ' +
  'DLE DC1 DC2 DC3 DC4 NAK SYN ETB CAN EM SUB ESC FS GS RS US DEL'
).split(' ');

export function recognizeNativeText(program, { from } = {}) {
  const id = from && splitVersion(from).id;
  const read = Object.hasOwn(readNativeText, id) && readNativeText[id];
  if (!read) {
    return program;
  }
  return rewrite(program, (current) => {
    if (id === 'ada' && current.kind === 'Name') {
      const prefix = 'ADA.CHARACTERS.LATIN_1.';
      const name = current.name.toUpperCase();
      if (name.startsWith(prefix)) {
        const index = adaControls.indexOf(name.slice(prefix.length));
        if (index >= 0) {
          return text(String.fromCodePoint(index === 32 ? 127 : index));
        }
      }
    }
    return current.kind === 'Call'
      ? read(current, current.callee.toLowerCase(), current.arguments)
      : current;
  });
}

export function finishNativeText(program, { from } = {}) {
  const id = from && splitVersion(from).id;
  if (!['pascal', 'fortran', 'ada'].includes(id)) {
    return program;
  }
  return rewrite(program, (current) => {
    if (current.kind === 'BuiltTextPart') {
      return constructedText([current.value]);
    }
    const parts =
      current.kind === 'BuiltTextJoin'
        ? current.parts
        : current.kind === 'Binary' && current.operator === 'concatenate'
          ? [current.left, current.right]
          : undefined;
    return parts ? constructedText(parts) : current;
  });
}

export function prepareCText(emitter, program) {
  if (['c', 'objc'].includes(emitter.id)) {
    emitter.textBuilder = nameTextBuilder(program, emitter.id);
  }
}

export function cTextInterpolation(emitter, parts) {
  emitter.uses.add('text-building');
  const placeholders = { integer: '%d', text: '%s', boolean: '%s' };
  const helper = emitter.textBuilder;
  const format = parts
    .map((part) =>
      part.kind === 'Text'
        ? emitter.escape(part.value, { format: 'percent' })
        : isReal(part)
          ? '%s'
          : wideArgument(emitter.syntax, part) || part.wideAccumulator
            ? '%lld'
            : (placeholders[part.type] ?? '%d')
    )
    .join('');
  const values = parts
    .filter((part) => part.kind !== 'Text')
    .map((part) => {
      const value = emitter.printed(part);
      return part.type === 'boolean'
        ? `${helper}_bool(${value})`
        : variadicValue(emitter.syntax, part, value);
    });
  return `${helper}(${[`"${format}"`, ...values].join(', ')})`;
}

export function cTextPrelude(emitter, lines) {
  if (!emitter.uses.has('text-building')) {
    return;
  }
  const headers = ['stdarg.h', 'stdint.h', 'stdio.h', 'stdlib.h'];
  if (emitter.runtimeOperations?.has('TextSlice')) {
    headers.push('limits.h');
  }
  for (const header of headers) {
    const line = `#include <${header}>`;
    if (!lines.includes(line)) {
      lines.push(line);
    }
  }
  lines.push('', ...textRuntimeLines(emitter.id, emitter.textBuilder));
}
