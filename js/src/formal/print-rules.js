import { inheritOrigin } from '../translation/source-origins.js';
import { librarySpellings } from '../meta/ontology.js';
import { redirectsNativePrint } from './standard-error.js';
import { node, rewrite, text, walk } from '../meta/tree.js';
import { languageSyntax } from './languages.js';
import {
  isRustPrint,
  nativeRustPrint,
  rustPrintParts,
  unresolvedCapture,
} from './rust-print.js';

// The output procedures of each language, described as data.
const lineCalls = new Set(librarySpellings('library-print-line', 'call'));
const textCalls = new Set(librarySpellings('library-print', 'call'));
const percentCalls = new Set(librarySpellings('library-print', 'format'));

function joinWithSpaces(values, separator = text(' ')) {
  if (values.length === 1) {
    return values[0];
  }
  const parts = [];
  values.forEach((value, index) => {
    if (index > 0) {
      parts.push(separator);
    }
    parts.push(value);
  });
  return node('Interpolation', { parts });
}

// The parts of a printf-style format with its values, or undefined when the
// format holds a placeholder the meta language does not express (a width, a
// precision, a hexadecimal) or the values do not match the placeholders: the
// call then stays a call, since a text that drops a value or a digit is wrong.
function readPercentFormat(format, values) {
  const pattern = /%(?:l{0,2}d|i|s|c|v|t|%|l?[fgeG])|%/g;
  const parts = [];
  let last = 0;
  let index = 0;
  for (const match of format.matchAll(pattern)) {
    if (match[0] === '%') {
      return undefined;
    }
    if (match.index > last) {
      parts.push(text(format.slice(last, match.index)));
    }
    if (match[0] === '%%') {
      parts.push(text('%'));
    } else if (index < values.length) {
      parts.push(values[index++]);
    } else {
      return undefined;
    }
    last = match.index + match[0].length;
  }
  if (index < values.length) {
    return undefined;
  }
  if (last < format.length) {
    parts.push(text(format.slice(last)));
  }
  return parts;
}

export function partsToValue(parts) {
  const merged = [];
  for (const part of parts) {
    if (part.kind === 'Text' && merged.at(-1)?.kind === 'Text') {
      merged[merged.length - 1] = text(merged.at(-1).value + part.value);
    } else if (!(part.kind === 'Text' && part.value === '')) {
      merged.push(part);
    }
  }
  if (merged.length === 0) {
    return text('');
  }
  // A format with a single placeholder prints just that value.
  if (merged.length === 1) {
    return merged[0];
  }
  return node('Interpolation', { parts: merged });
}

function withoutTrailingNewline(parts) {
  const last = parts.at(-1);
  if (last?.kind === 'Text' && last.value.endsWith('\n')) {
    return {
      parts: [...parts.slice(0, -1), text(last.value.slice(0, -1))],
      newline: true,
    };
  }
  return { parts, newline: false };
}

function streamParts(expression) {
  if (expression.kind === 'Binary' && expression.operator === 'stream') {
    return [...streamParts(expression.left), expression.right];
  }
  return [expression];
}

const knownPrint = (callee) =>
  lineCalls.has(callee) ||
  textCalls.has(callee) ||
  percentCalls.has(callee) ||
  isRustPrint(callee) ||
  callee === 'echo';

// Which kind of output procedure a call names: 'line' when it ends the line,
// 'text' when the text carries its own line ends.
function printKind(
  callee,
  { printCalls: own, print: renamed, caseInsensitive }
) {
  // A version of one's own may give the line output another name.
  if (renamed?.line === callee && !knownPrint(callee)) {
    return 'line';
  }
  if (own) {
    const matches = (name) =>
      caseInsensitive
        ? name.toLowerCase() === callee.toLowerCase()
        : name === callee;
    return own.line.some(matches)
      ? 'line'
      : own.text.some(matches)
        ? 'text'
        : undefined;
  }
  if (lineCalls.has(callee)) {
    return 'line';
  }
  return textCalls.has(callee) || callee === 'echo' ? 'text' : undefined;
}

// Python's print(..., sep=, end=) and Swift's print(..., separator:,
// terminator:): an empty end keeps the line open ("" reads as an empty
// interpolation where quotes interpolate), and any other end is printed
// after the values, so `end="!"` is not lost.
function printLine(values, named, rubyPuts) {
  if (rubyPuts && values.length === 1) {
    const [value] = values;
    const { parts, newline } = withoutTrailingNewline(
      value.kind === 'Interpolation' ? value.parts : [value]
    );
    if (newline) {
      return node('Print', { value: partsToValue(parts), newline });
    }
  }
  const separator = named.sep ?? named.separator;
  const joined = values.length ? joinWithSpaces(values, separator) : text('');
  const end = named.end ?? named.terminator;
  if (end === undefined) {
    return node('Print', { value: joined, newline: true });
  }
  const empty =
    (end.kind === 'Text' && end.value === '') ||
    (end.kind === 'Interpolation' && end.parts.length === 0);
  if (empty) {
    return node('Print', { value: joined, newline: false });
  }
  const flat = [joined, end].flatMap((value) =>
    value.kind === 'Interpolation' ? value.parts : [value]
  );
  const { parts, newline } = withoutTrailingNewline(flat);
  return node('Print', { value: partsToValue(parts), newline });
}

function printFromCall(call, syntax) {
  const kind = printKind(call.callee, syntax);
  const values = call.arguments.filter(
    (value) => value.kind !== 'NamedArgument'
  );
  const namedArguments = call.arguments.filter(
    (value) => value.kind === 'NamedArgument'
  );
  if (isRustPrint(call.callee)) {
    return printFromRust(call, values, namedArguments);
  }
  const named = Object.fromEntries(
    namedArguments.map((value) => [value.name, value.value])
  );
  // D's writeln prints its arguments one after another, without spaces.
  if (kind === 'line' && syntax.printCalls?.adjacent) {
    const flat = values.flatMap((value) =>
      value.kind === 'Interpolation' ? value.parts : [value]
    );
    const value = partsToValue(flat);
    if (values.length === 1 && value.kind === 'Interpolation') {
      inheritOrigin(value, values[0]);
    }
    return node('Print', { value, newline: true });
  }
  if (kind === 'line') {
    return printLine(
      values,
      named,
      syntax.id === 'ruby' && call.callee === 'puts'
    );
  }
  if (kind === 'text') {
    const flat = values.flatMap((value) =>
      value.kind === 'Interpolation' ? value.parts : [value]
    );
    const { parts, newline } = withoutTrailingNewline(flat);
    return node('Print', { value: partsToValue(parts), newline });
  }
  if (percentCalls.has(call.callee) && values[0]?.kind === 'Text') {
    const read = readPercentFormat(values[0].value, values.slice(1));
    if (!read) {
      return undefined;
    }
    const { parts, newline } = withoutTrailingNewline(read);
    return node('Print', { value: partsToValue(parts), newline });
  }
  return undefined;
}

function printFromRust(call, [format, ...values], named) {
  const line = call.callee === 'println!';
  if (line && !format && named.length === 0) {
    return node('Print', { value: text(''), newline: true });
  }
  if (format?.kind !== 'Text') {
    return undefined;
  }
  const formatParts = rustPrintParts(format.value, values, named);
  if (formatParts === undefined) {
    return node('Evaluate', {
      expression: nativeRustPrint(call, format.value, named),
    });
  }
  const { parts, newline } = line
    ? { parts: formatParts, newline: true }
    : withoutTrailingNewline(formatParts);
  return node('Print', { value: partsToValue(parts), newline });
}

// Replace each known output procedure with the Print concept.
export function recognizePrint(program, { from } = {}) {
  const syntax = from ? languageSyntax(from) : {};
  // Captures without a source binding must remain in the format string.
  // Turning them into later operands changes compiler diagnostic order.
  const names = new Set();
  if (syntax.id === 'rattle') {
    walk(program, (item) => {
      if (item.name && item.kind !== 'Name') {
        names.add(item.name);
      }
      for (const param of item.parameters ?? []) {
        names.add(param.name);
      }
      if (item.variable) {
        names.add(item.variable);
      }
    });
  }
  return rewrite(program, (current) => {
    if (current.kind !== 'Evaluate') {
      return current;
    }
    const expression = current.expression;
    if (expression.kind === 'Call') {
      return redirectsNativePrint(expression, syntax) ||
        (syntax.id === 'rattle' && unresolvedCapture(expression, names))
        ? current
        : (printFromCall(expression, syntax) ?? current);
    }
    if (expression.kind === 'Binary' && expression.operator === 'stream') {
      const [stream, ...values] = streamParts(expression);
      if (stream.kind === 'Name' && /cout$/.test(stream.name)) {
        const endsLine =
          values.at(-1)?.kind === 'Name' && /endl$/.test(values.at(-1).name);
        const { parts, newline } = withoutTrailingNewline(
          endsLine ? [...values.slice(0, -1), text('\n')] : values
        );
        return node('Print', { value: partsToValue(parts), newline });
      }
    }
    return current;
  });
}

export { readPercentFormat };
