// Shared with native verification. Live runs use only the selected example's
// input and a fresh, private copy of its files.
const lines = 'first\r\n\r\ncafé\nlast line';
const contents = '\uFEFFfirst\r\n\r\ncafé\nlast line\0';

export const ioFixtures = new Map([
  ['user-input-text', { input: 'café au lait\r\nunused\n' }],
  ['read-a-file-line-by-line', { files: { 'input.txt': lines } }],
  [
    'write-entire-file',
    {
      files: { 'input.txt': contents, 'output.txt': 'stale output' },
      written: ['output.txt'],
    },
  ],
  ['command-line-arguments', { args: ['one two', '', 'café', '-flag'] }],
]);

export function demoInputForTask(task) {
  return ioFixtures.get(task?.replace(/\.js$/u, ''));
}

// Names are literal Map keys. No path is resolved against the host.
export function demoImports(fixture, { text, intern, array, written }) {
  const files = new Map(Object.entries(fixture?.files ?? {}));
  const allowed = new Set(fixture?.written);
  const input =
    typeof fixture?.input === 'string'
      ? new globalThis.TextEncoder().encode(fixture.input)
      : fixture?.input;
  const decoder = new globalThis.TextDecoder('utf-8', { ignoreBOM: true });
  let offset = 0;
  function read(path) {
    const name = text(path);
    if (!files.has(name)) {
      throw new Error(`No demo file supplied for ${name}`);
    }
    return files.get(name);
  }
  function requireInput() {
    if (input === undefined) {
      throw new Error('No demo standard input supplied');
    }
  }
  return {
    process_arguments(includeProgram) {
      if (!fixture?.args) {
        throw new Error('No demo arguments supplied');
      }
      return array(
        includeProgram ? ['program', ...fixture.args] : fixture.args
      );
    },
    read_byte() {
      requireInput();
      return offset < input.length ? BigInt(input[offset++]) : -1n;
    },
    read_line() {
      requireInput();
      const start = offset;
      const end = input.indexOf(10, start);
      offset = end < 0 ? input.length : end + 1;
      const stop = end < 0 ? offset : end - Number(input[end - 1] === 13);
      return intern(decoder.decode(input.subarray(start, stop)));
    },
    read_character() {
      requireInput();
      if (offset === input.length) {
        return intern('');
      }
      const start = offset;
      const lead = input[offset++];
      const width = lead < 128 ? 1 : lead < 224 ? 2 : lead < 240 ? 3 : 4;
      offset = Math.min(input.length, start + width);
      return intern(decoder.decode(input.subarray(start, offset)));
    },
    read_file: (path) => intern(read(path)),
    read_file_lines(path) {
      const lines = read(path).split(/\r?\n/u);
      if (lines.at(-1) === '') {
        lines.pop();
      }
      return array(lines);
    },
    write_file(path, contents) {
      const name = text(path);
      if (!allowed.has(name)) {
        throw new Error(`No demo output file declared for ${name}`);
      }
      files.set(name, text(contents));
      written.set(name, text(contents));
      return 0n;
    },
  };
}
