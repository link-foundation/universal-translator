// The same module reader as rust/src/rust_python.rs. Compile on the first
// unsupported module only. A fresh instance isolates each translation.
import first from './rust-python-0.json' with { type: 'json' };
import second from './rust-python-1.json' with { type: 'json' };

const { WebAssembly, atob, TextEncoder, TextDecoder } = globalThis;
let compiled;
function moduleText(source, partial = false) {
  if (!compiled) {
    const bytes = Uint8Array.from(atob(first + second), (c) => c.charCodeAt(0));
    compiled = new WebAssembly.Module(bytes);
  }
  const { memory, reserve, translate, length } = new WebAssembly.Instance(
    compiled
  ).exports;
  const input = new TextEncoder().encode(source);
  const position = reserve(input.length);
  new Uint8Array(memory.buffer, position, input.length).set(input);
  const output = translate(partial);
  return new TextDecoder().decode(
    new Uint8Array(memory.buffer, output, length())
  );
}

function enabled(from, to, options) {
  return (
    from === 'rust' &&
    to === 'python' &&
    (options.mode ?? 'context-dependent') === 'context-dependent' &&
    !options.commonLibrary &&
    !options.commentLanguage &&
    !options.identifierLanguage &&
    !options.functionNaming &&
    !options.variableNaming
  );
}

export function supportsModule(source, from, to, options) {
  return enabled(from, to, options) && Boolean(moduleText(source));
}

// Preserve module context if this recovers more than isolated fragments.
export function recoverModule(source, from, to, options, fragments) {
  if (!enabled(from, to, options) || fragments.complete) {
    return fragments;
  }
  const output = moduleText(source, true);
  const boundary = output.indexOf('\n');
  if (boundary <= 0) {
    return fragments;
  }
  const lines = source.split(/\r?\n/u);
  const rejected = new Set();
  const errors = output
    .slice(0, boundary)
    .trim()
    .split(' ')
    .map((range) => {
      const [line, endLine] = range.split(',').map(Number);
      for (let n = line; n <= endLine; n++) {
        if (lines[n - 1].trim()) {
          rejected.add(n);
        }
      }
      return {
        line,
        endLine,
        message: 'unsupported Rust declaration',
        source: `${lines.slice(line - 1, endLine).join('\n')}\n`,
      };
    });
  const readLines = fragments.lines - rejected.size;
  if (readLines <= fragments.readLines) {
    return fragments;
  }
  return {
    text: output.slice(boundary + 1),
    complete: false,
    errors,
    lines: fragments.lines,
    readLines,
    coverage: readLines / fragments.lines,
    prose: [],
  };
}

export function withModuleFallback(portable) {
  return (source, from, to, options = {}) => {
    if (!enabled(from, to, options)) {
      return portable(source, from, to, options);
    }
    // A portable reading can silently discard imports. Give the module
    // reader first refusal when the file declares dependencies.
    const imports = /\b(?:(?:use|mod)\s|(?:crate|self)::)/u.test(source);
    if (imports) {
      return moduleText(source) || portable(source, from, to, options);
    }
    try {
      return portable(source, from, to, options);
    } catch (error) {
      const text = moduleText(source);
      if (text) {
        return text;
      }
      throw error;
    }
  };
}
