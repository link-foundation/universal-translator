import { readFileSync } from 'node:fs';
// GameMaker scripts use the ECMAScript block layout and var declarations.
// Render the independent CPython recipes. OpenGML treats backslashes literally.
import printers from '../../../data/runtime/real-printing.json' with { type: 'json' };
import runtime from '../../../data/runtime/runtime-operations.json' with { type: 'json' };
import { heading, statement } from './ecmascript.mjs';
import { braceLines } from './recipe-range.mjs';
import {
  files,
  symbols,
  operation,
  lambdaSource,
} from './recipe-operations.mjs';

function quote(text) {
  if (!text.includes('"')) {
    return `"${text}"`;
  }
  if (!text.includes("'")) {
    return `'${text}'`;
  }
  return `("${text.replaceAll('"', `" + '"' + "`)}")`;
}

export function gmlSource(rows, pageid) {
  if (pageid === 1917) {
    return readFileSync(new URL('./composition.gml', import.meta.url), 'utf8');
  }
  const helpers = new Map();
  function io(key, args) {
    const op = key.replace(/(^|-)([a-z])/gu, (_, sep, c) => c.toUpperCase());
    if (!runtime.gml[op]) {
      throw new Error(`Unsupported GML operation ${op}`);
    }
    const fn = `ut_${key.replaceAll('-', '_')}`;
    helpers.set(
      fn,
      `// Universal Translator I/O operation: ${fn}\n${runtime.gml[op].replaceAll('@NAME@', fn)}`
    );
    return `${fn}(${Object.values(args).map(value).join(', ')})`;
  }
  // The same short name can denote a number in one function and text
  // at the top level. Only compare text using the current scope.
  const mainText = new Set();
  const topLevel = new Set(
    rows.filter(([indent]) => indent === 0).map(([, , a]) => a)
  );
  let textNames = mainText;
  function isText([key, term]) {
    return key === 'text' || (key === 'name' && textNames.has(term));
  }
  function binary(key, a) {
    if (
      ['less', 'greater', 'less-or-equal', 'greater-or-equal'].includes(key) &&
      [a.left, a.right].some(isText)
    ) {
      const compare = operation('scalar-compare', 'gml', helpers, '//');
      return `(${compare}(${value(a.left)}, ${value(a.right)}) ${symbols[key]} 0)`;
    }
    const op =
      key === 'integer-divide'
        ? 'div'
        : symbols[key].replace('===', '==').replace('!==', '!=');
    return `(${value(a.left)} ${op} ${value(a.right)})`;
  }
  function value([key, a]) {
    if (Object.hasOwn(symbols, key) || key === 'integer-divide') {
      return binary(key, a);
    }
    return files.has(key) || key === 'process-arguments'
      ? io(key, a)
      : scalar(key, a);
  }
  function scalar(key, a) {
    switch (key) {
      case 'name':
        return operation(a, 'gml', helpers, '//');
      case 'literal-name':
      case 'number':
        return a;
      case 'bool':
        return String(a);
      case 'text':
        return quote(a);
      case 'items':
      case 'params':
        return a.map(value).join(', ');
      case 'join':
        return `(string(${value(a.left)}) + string(${value(a.right)}))`;
      case 'format-text':
        return `string(${value(a.value)})`;
      case 'not':
      case 'negate':
        return `(${key === 'not' ? '!' : '-'}(${value(a.operand)}))`;
      default:
        return compound(key, a);
    }
  }
  function compound(key, a) {
    switch (key) {
      case 'array':
        return `[${value(a.elements)}]`;
      case 'new-array':
        return `array_create(${value(a.length)}, ${value(a.fill)})`;
      case 'length':
        return `array_length(${value(a.array)})`;
      case 'element':
        return `${value(a.array)}[${value(a.index)}]`;
      case 'function-reference':
        return value(a.name);
      case 'invoke':
      case 'call':
      case 'invoke-without-arguments':
      case 'call-without-arguments':
        return `${value(a.callee ?? a.target)}(${a.arguments ? value(a.arguments) : ''})`;
      case 'lambda':
        return lambdaSource(value(a.parameters), value(a.body));
      default:
        throw new Error(`Unsupported GML expression ${key}`);
    }
  }
  function head(key, a) {
    if (key === 'function' || key === 'function-without-parameters') {
      textNames = new Set();
    } else if (topLevel.has(a)) {
      textNames = mainText;
    }
    if (key === 'declare' && a.value[0] === 'text') {
      textNames.add(a.name[1]);
    }
    const header = heading(key, a, value, 'var');
    // ++ narrows sums using the counter to i32 in the headless runner.
    return header?.replace(/\+\+\)$/u, ' += 1)').replace(/--\)$/u, ' -= 1)');
  }
  function line(key, a) {
    if (key === 'print-line') {
      const expression = value(a.value);
      if (a.value[0] === 'number' && /[.eE]/u.test(expression)) {
        helpers.set(
          'ut_real_text',
          printers.gml.replaceAll('$TEXT$', 'ut_real_text').trimEnd()
        );
        return `show_debug_message(ut_real_text(${expression}))`;
      }
      return `show_debug_message(${expression})`;
    }
    if (key === 'print') {
      return io('print-integer', a);
    }
    if (key === 'array-append') {
      const array = value(a.array);
      return `${array}[array_length(${array})] = ${value(a.value)}`;
    }
    return statement(key, a, value, 'var');
  }
  const lines = braceLines(rows, value, head, line);
  if (helpers.has('ut_read_character') && helpers.has('ut_read_line')) {
    const fn = 'ut_read_line';
    helpers.set(
      fn,
      `// Universal Translator I/O operation: ${fn}\n${runtime['gml-input'].ReadLine.replaceAll('@NAME@', fn)}`
    );
  }
  return [...helpers.values(), ...lines, ''].join('\n');
}
