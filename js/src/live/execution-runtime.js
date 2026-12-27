/* global WebAssembly, TextDecoder, TextEncoder */
import {
  wasmArray,
  wasmOutput,
  wasmValueOperations,
  drawBelow,
} from '../formal/wasm-host.js';
import { createGrammarTranslator } from '../translator.js';
import { demoImports } from './demo-input.js';
import { runJavaScript } from './execution-javascript.js';

const outputLimit = 256 * 1024;

// The demo already runs in an isolated worker. Evaluate closed callbacks
// eagerly there so joining never requires cross-origin shared memory.
function wasmJobs(dispatch) {
  const jobs = new Map();
  let next = 0n;
  return {
    thread_start(tag) {
      if (jobs.size >= outputLimit) {
        throw new Error('Worker storage limit exceeded');
      }
      jobs.set(++next, dispatch(tag));
      return next;
    },
    thread_join(handle) {
      if (!jobs.has(handle)) {
        throw new Error('Invalid worker handle');
      }
      const value = jobs.get(handle);
      jobs.delete(handle);
      return value;
    },
  };
}

// Mirror the console and text subset of examples/programs/run-wasm.mjs.
// Demo files and input are private to this run. The host remains inaccessible.
async function runWasm(code, sink, fixture, written) {
  const { write, writeByte, flush } = wasmOutput(sink);
  const { default: loadWabt } = await import('wabt');
  const wabt = await loadWabt();
  const module = wabt.parseWat('program.wat', code);
  let bytes;
  try {
    bytes = module.toBinary({}).buffer;
  } finally {
    module.destroy();
  }
  const values = [];
  const handles = new Map();
  let total = 0;
  function intern(value) {
    if (!handles.has(value)) {
      total += value.length;
      if (total > outputLimit * 4) {
        throw new Error('Text storage limit exceeded');
      }
      handles.set(value, BigInt(values.push(value) - 1));
    }
    return handles.get(value);
  }
  function text(handle) {
    const value = values[Number(handle)];
    if (value === undefined) {
      throw new Error('Invalid text handle');
    }
    return value;
  }
  const decoder = new TextDecoder('utf-8', { ignoreBOM: true });
  const read = (offset, length) =>
    decoder.decode(
      new Uint8Array(instance.exports.memory.buffer, offset, length)
    );
  const print = (offset, length) => write(read(offset, length));
  const array = (items) => wasmArray(instance.exports, items, intern);
  const { instance } = await WebAssembly.instantiate(bytes, {
    env: {
      write_byte: writeByte,
      print_integer: (value) => write(String(value)),
      print_real: (value) => write(Object.is(value, -0) ? '-0' : String(value)),
      print_text: print,
      print_error_text: print,
      print_newline: () => write('\n'),
      print_text_value: (handle) => write(text(handle)),
      text_value: (offset, length) => intern(read(offset, length)),
      join_text: (left, right) => intern(text(left) + text(right)),
      show_integer: (value) => intern(String(value)),
      text_utf16_length: (handle) => BigInt(text(handle).length),
      text_utf8_length: (handle) =>
        BigInt(new TextEncoder().encode(text(handle)).length),
      ...wasmValueOperations(text, intern, array, outputLimit),
      ...wasmJobs((tag) => instance.exports.ut_worker_dispatch(tag)),
      ...demoImports(fixture, { text, intern, array, written }),
      random_below: drawBelow,
    },
  });
  instance.exports.main();
  flush();
}

// SVG stays in image context. Never insert console output into the DOM.
function svgImage(output) {
  if (/^\s*<svg[\s>]/iu.test(output)) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(output)}`;
  }
  return undefined;
}

function compile({ program, source, language }, backend) {
  if (program) {
    return createGrammarTranslator().fromMeta(
      program,
      backend === 'wasm' ? 'wat' : backend,
      { from: language }
    );
  }
  // Browser drawing calls are outside the portable grammar.
  if (language === 'javascript' && backend === language && source) {
    return source;
  }
  throw new Error('No executable meta program');
}

export async function execute(request, progress = () => {}, createCanvas) {
  const { mode = 'meta' } = request;
  const attempts = mode === 'meta' ? ['wasm', 'javascript'] : [mode];
  const errors = [];
  let result;
  for (const backend of attempts) {
    result = { backend, output: '', code: '' };
    const write = (value) => {
      if (result.output.length + value.length > outputLimit) {
        throw new Error('Output limit exceeded');
      }
      result.output += value;
    };
    try {
      result.code = compile(request, backend);
      progress(result);
      const written = new Map();
      const image =
        backend === 'wasm'
          ? await runWasm(result.code, write, request.demoInput, written)
          : await runJavaScript(result.code, write, createCanvas);
      if (written.size) {
        result.files = Object.fromEntries(written);
      }
      return { ...result, image: image ?? svgImage(result.output) };
    } catch (error) {
      errors.push(
        `${backend}: ${String(error.message ?? error).slice(0, 300)}`
      );
    }
  }
  return { ...result, error: errors.join('\n') };
}
