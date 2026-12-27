import { wideArgument, variadicValue } from './wide-accumulators.js';
import { callableType } from './callable-writer.js';
import { isReal } from './numbers.js';
import { exactIntegerText } from './text-building.js';

export function mergeTexts(parts) {
  return parts.reduce((result, part) => {
    if (part.kind === 'Text' && result.at(-1)?.kind === 'Text') {
      return [
        ...result.slice(0, -1),
        { kind: 'Text', value: result.at(-1).value + part.value },
      ];
    }
    return [...result, part];
  }, []);
}

// "format string", value, value — for printf-like and format!-like calls.
export function formatArguments(emitter, parts, style) {
  const c = emitter.id === 'c';
  const placeholders = {
    integer: '%d',
    real: '%g',
    text: '%s',
    boolean: emitter.id === 'go' ? '%t' : '%d',
  };
  const format = parts
    .map((part) => {
      if (part.kind === 'Text') {
        return emitter.escape(part.value, { format: style });
      }
      if (style === 'braces') {
        return '{}';
      }
      if (wideArgument(emitter.syntax, part) || (c && part.wideAccumulator)) {
        return '%lld';
      }
      return c && isReal(part) ? '%s' : (placeholders[part.type] ?? '%d');
    })
    .join('');
  const values = parts
    .filter((part) => part.kind !== 'Text')
    .map((part) => {
      const value = c ? emitter.printed(part) : emitter.expression(part);
      return variadicValue(emitter.syntax, part, value);
    });
  return [`"${format}"`, ...values].join(', ');
}

// How each language writes a value to standard output. C, Go and Rust use
// format strings, so the value is rendered only where it is needed.
export const printers = {
  javascript: (emitter, { value, newline, single }) =>
    newline
      ? `console.log(${single()});`
      : `process.stdout.write(${value.type === 'text' ? single() : `String(${single()})`});`,
  python: (emitter, { value, newline, single }) => {
    if (!emitter.syntax.printStatement) {
      return newline ? `print(${single()})` : `print(${single()}, end="")`;
    }
    if (newline) {
      return value.kind === 'Text' && value.value === ''
        ? 'print'
        : `print ${single()}`;
    }
    emitter.uses.add('sys');
    return `sys.stdout.write(${value.type === 'text' ? single() : `str(${single()})`})`;
  },
  ruby: (emitter, { value: expression, newline, single }) => {
    const value = single();
    // puts suppresses the extra newline for an already terminated string.
    const end =
      expression.kind === 'Interpolation'
        ? expression.parts.at(-1)
        : expression;
    if (
      newline &&
      end?.type === 'text' &&
      (end.kind !== 'Text' || end.value.endsWith('\n'))
    ) {
      return `print(${value}, "\\n")`;
    }
    return value.startsWith('-') || value.startsWith('!')
      ? `${newline ? 'puts' : 'print'}(${value})`
      : `${newline ? 'puts' : 'print'} ${value}`;
  },
  lua: (emitter, { value, newline, single }) => {
    const integer = exactIntegerText(emitter, value);
    if (!newline) {
      return `io.write(${integer ?? single()})`;
    }
    // Lua 5.1's print truncates strings at a NUL byte.
    return emitter.syntax.printLineWithIo
      ? `io.write(${integer ?? `tostring(${single()})`}, "\\n")`
      : `print(${single()})`;
  },
  php: (emitter, { lineParts }) =>
    `echo ${emitter.interpolationOrText(lineParts)};`,
  c: (emitter, { value, newline, lineParts, single }) => {
    if (emitter.uses.has('input-lines') && value.type === 'text') {
      const names =
        emitter.syntax.id === 'objc'
          ? ['printLine', 'writeText']
          : ['print_line', 'write_text'];
      return `${names[newline ? 0 : 1]}(${single()});`;
    }
    emitter.uses.add('stdio');
    return `printf(${formatArguments(emitter, lineParts, 'percent')});`;
  },
  cpp: (emitter, { parts, newline }) => {
    emitter.uses.add('iostream');
    return `std::cout << ${parts.map((part) => emitter.printed(part, 6)).join(' << ')}${newline ? ' << std::endl' : ''};`;
  },
  go: (emitter, { parts, lineParts, newline, single }) => {
    emitter.uses.add('fmt');
    return parts.length === 1
      ? `fmt.${newline ? 'Println' : 'Print'}(${single()})`
      : `fmt.Printf(${formatArguments(emitter, lineParts, 'percent')})`;
  },
  rust: (emitter, { parts, newline }) =>
    `${newline ? 'println!' : 'print!'}(${formatArguments(emitter, parts, 'braces')});`,
  csharp: (emitter, { newline, single }) =>
    `System.Console.${newline ? 'WriteLine' : 'Write'}(${single()});`,
  java: (emitter, { newline, single }) =>
    `System.out.${newline ? 'println' : 'print'}(${single()});`,
  kotlin: (emitter, { newline, single }) =>
    `${newline ? 'println' : 'print'}(${single()})`,
  swift: (emitter, { newline, single }) => {
    // Swift 1 prints a line with println and text with print.
    const own = emitter.syntax.printCalls;
    if (own) {
      return `${newline ? own.line[0] : own.text[0]}(${single()})`;
    }
    return newline
      ? `print(${single()})`
      : `print(${single()}, terminator: "")`;
  },
  perl: (emitter, { lineParts }) =>
    `print(${emitter.interpolationOrText(lineParts)});`,
  dart: (emitter, { newline, single }) => {
    if (newline) {
      return `print(${single()});`;
    }
    emitter.uses.add('dart:io');
    return `stdout.write(${single()});`;
  },
  julia: (emitter, { newline, single }) =>
    `${newline ? 'println' : 'print'}(${single()})`,
  r: (emitter, { lineParts, value, newline, single }) => {
    if (
      emitter.uses.has('input-lines') &&
      value.type === 'text' &&
      value.kind !== 'Text'
    ) {
      return `${newline ? 'print_line' : 'write_text'}(${single()})`;
    }
    return `cat(${mergeTexts(lineParts)
      .map((part) => exactIntegerText(emitter, part) ?? emitter.printed(part))
      .join(', ')}, sep = "")`;
  },
};
printers.nim = (emitter, { parts, newline }) =>
  `${newline ? 'echo ' : 'stdout.write('}${parts.map((part) => emitter.expression(part)).join(', ')}${newline ? '' : ')'}`;
printers.d = (emitter, { parts, newline }) =>
  `${newline ? 'writeln' : 'write'}(${parts.map((part) => emitter.printed(part)).join(', ')});`;
printers.typescript = printers.javascript;
printers.scala = printers.kotlin;
printers.groovy = printers.kotlin;

// Scala lexes a colon immediately after a trailing underscore as part of the name.
function scalaBinding(name, type) {
  return `${name}${name.endsWith('_') ? ' ' : ''}: ${type}`;
}

// How each language declares a local variable.
const rustTypes = { integer: ': i64', real: ': f64' };
export const declarers = {
  javascript: (emitter, { name, mutable, initial, functionScoped }) => {
    const keyword = functionScoped ? 'var' : emitter.syntax.declarationKeyword;
    return `${keyword ?? (mutable ? 'let' : 'const')} ${name} = ${initial};`;
  },
  python: (emitter, { name, initial }) => `${name} = ${initial}`,
  php: (emitter, { name, initial }) => `$${name} = ${initial};`,
  lua: (emitter, { name, initial }) => `local ${name} = ${initial}`,
  go: (emitter, { name, initial }) => `${name} := ${initial}`,
  rust: (emitter, { name, type, mutable, initial }) => {
    const callable = callableType(emitter, type);
    const annotation = callable ? `: ${callable}` : (rustTypes[type] ?? '');
    return `let ${mutable ? 'mut ' : ''}${name}${annotation} = ${initial};`;
  },
  kotlin: (emitter, { name, mutable, initial }) =>
    `${mutable ? 'var' : 'val'} ${name} = ${initial}${emitter.terminator()}`,
  swift: (emitter, { name, mutable, initial }) =>
    `${mutable ? 'var' : 'let'} ${name} = ${initial}`,
  perl: (emitter, { name, initial }) =>
    `my ${emitter.variable(name)} = ${initial};`,
  dart: (emitter, { name, type, mutable, initial }) => {
    // An untyped empty literal infers List<dynamic>, invalid at typed calls.
    const declaration =
      initial === '[]' ? emitter.type(type) : mutable ? 'var' : 'final';
    return `${declaration} ${name} = ${initial};`;
  },
  scala: (emitter, { name, type, mutable, initial }) =>
    `${mutable ? 'var' : 'val'} ${scalaBinding(name, emitter.type(type))} = ${initial}`,
  r: (emitter, { name, initial }) => `${name} <- ${initial}`,
  nim: (emitter, { name, type, mutable, initial }) => {
    const callable = callableType(emitter, type);
    return `${mutable ? 'var' : 'let'} ${name}${callable ? `: ${callable}` : ''} = ${initial}`;
  },
  typedPrefix: (emitter, { name, type, initial }) =>
    `${emitter.type(type)} ${name} = ${initial}${emitter.terminator()}`,
};
declarers.typescript = declarers.javascript;
declarers.ruby = declarers.python;
declarers.julia = declarers.python;

// How each language writes a function head.
export const signatures = {
  javascript: ({ name, names }) => `function ${name}(${names})`,
  typescript: ({ name, typed, returns }) =>
    `function ${name}(${typed((id, type) => `${id}: ${type}`)}): ${returns}`,
  python: ({ name, names }) => `def ${name}(${names})`,
  lua: ({ name, names }) => `local function ${name}(${names})`,
  php: ({ name, typed }) =>
    `function ${name}(${typed((id, _type, _meta, passing) => `${passing === 'mutable-reference' ? '&' : ''}$${id}`)})`,
  go: ({ name, typed, after }) =>
    `func ${name}(${typed((id, type) => `${id} ${type}`)})${after(' ')}`,
  rust: ({ name, typed, after }) =>
    `fn ${name}(${typed((id, type) => `${id}: ${type}`)})${after(' -> ')}`,
  kotlin: ({ name, typed, after }) =>
    `fun ${name}(${typed((id, type) => `${id}: ${type}`)})${after(': ')}`,
  swift: ({ name, typed, after, version }) => {
    const parameters = typed((id, type) =>
      version === '1'
        ? type.startsWith('inout ')
          ? `inout ${id}: ${type.slice(6)}`
          : `${id}: ${type}`
        : `_ ${id}: ${type.startsWith('(') ? '@escaping ' : ''}${type}`
    );
    return `func ${name}(${parameters})${after(' -> ')}`;
  },
  csharp: ({ name, typed, returns }) =>
    `static ${returns} ${name}(${typed((id, type) => `${type} ${id}`)})`,
  perl: ({ name }) => `sub ${name}`,
  scala: ({ name, typed, returns }) =>
    `def ${name}(${typed(scalaBinding)}): ${returns} =`,
  julia: ({ name, names }) => `function ${name}(${names})`,
  r: ({ name, names }) => `${name} <- function(${names})`,
  nim: ({ name, typed, after }) =>
    `proc ${name}(${typed((id, type) => `${id}: ${type}`)})${after(': ')} =`,
  c: ({ name, typed, returns, integer }) =>
    `${returns} ${name}(${typed((id, native, type) => {
      if (type?.startsWith('function<')) {
        return native.replace('(*)', `(*${id})`);
      }
      if (type === 'array<text>') {
        return `const char *${id}[]`;
      }
      if (type === 'array<real>') {
        return `double ${id}[]`;
      }
      if (type === 'array') {
        return `${integer} ${id}[]`;
      }
      return `${native} ${id}`;
    })})`,
  typedPrefix: ({ name, typed, returns }) =>
    `${returns} ${name}(${typed((id, type) => `${type} ${id}`)})`,
};
signatures.ruby = signatures.python;
signatures.java = signatures.csharp;
