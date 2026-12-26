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
  let input = fixture?.input;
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
    read_line() {
      requireInput();
      const end = input.indexOf('\n');
      const line = end < 0 ? input : input.slice(0, end).replace(/\r$/u, '');
      input = end < 0 ? '' : input.slice(end + 1);
      return intern(line);
    },
    read_character() {
      requireInput();
      const scalar = input ? String.fromCodePoint(input.codePointAt(0)) : '';
      input = input.slice(scalar.length);
      return intern(scalar);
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
