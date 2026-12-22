// The same module reader as rust/src/rust_python.rs. Compile on the first
// unsupported module only. A fresh instance isolates each translation.
import first from './rust-python-0.json' with { type: 'json' };
import second from './rust-python-1.json' with { type: 'json' };

const { WebAssembly, atob, TextEncoder, TextDecoder } = globalThis;
let compiled;
function moduleText(source) {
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
  const output = translate();
  return new TextDecoder().decode(
    new Uint8Array(memory.buffer, output, length())
  );
}

export function withModuleFallback(portable) {
  return (source, from, to, options = {}) => {
    if (
      from !== 'rust' ||
      to !== 'python' ||
      (options.mode ?? 'context-dependent') !== 'context-dependent' ||
      options.commonLibrary ||
      options.commentLanguage ||
      options.identifierLanguage
    ) {
      return portable(source, from, to, options);
    }
    // A portable reading can silently discard imports. Give the module
    // reader first refusal when the file declares dependencies.
    const imports = /\b(?:use|mod)\s/u.test(source);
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
