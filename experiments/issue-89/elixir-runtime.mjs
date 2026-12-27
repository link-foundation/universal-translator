// Exercise the registered helpers in a private directory, including actual
// Unicode input, relative symbolic links and file descriptor operations.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import runtime from '../../data/runtime/runtime-operations.json' with { type: 'json' };

const operations = [
  'ReadCharacter',
  'AppendFile',
  'IsFile',
  'IsDirectory',
  'IsSymlink',
  'ListDirectory',
  'RealPath',
  'FileSize',
  'MakeDirectory',
  'RemoveDirectory',
  'RemoveFile',
  'RenamePath',
  'TryTruncateFile',
  'ParseIntegerRadix',
  'FormatIntegerRadix',
  'RealRemainder',
];
const helpers = operations
  .map((operation) =>
    runtime.elixir[operation].replaceAll('@NAME@', operation.toLowerCase())
  )
  .join('\n');
const program = `
defmodule Checks do
  ${helpers}
  def run do
    "é" = readcharacter()
    "🙂" = readcharacter()
    "" = readcharacter()
    -255 = parseintegerradix("-0xff", 0)
    4 = parseintegerradix("0b100", 0)
    63 = parseintegerradix("0o77", 0)
    35 = parseintegerradix("+Z", 36)
    for bad <- ["-0x+FF", "+-1", "12a", "9007199254740992"] do
      0 = parseintegerradix(bad, 0)
    end
    "-ff" = formatintegerradix(-255, 16)
    "" = formatintegerradix(1, 37)
    -1.5 = realremainder(-5.5, 2.0)
    :ok = makedirectory("dir")
    :ok = makedirectory("dir")
    true = isdirectory("dir")
    :ok = appendfile("dir/text", "é")
    :ok = appendfile("dir/text", "🙂")
    6 = filesize("dir/text")
    true = isfile("dir/text")
    :ok = File.ln_s("dir", "link")
    :ok = File.ln_s("../link/text", "dir/alias")
    true = issymlink("dir/alias")
    ["alias", "text"] = listdirectory("dir")
    true = realpath("link/alias") == Path.expand("dir/text")
    false = trytruncatefile("dir/text", 6)
    false = trytruncatefile("dir/text", 7)
    false = trytruncatefile("missing", 0)
    false = File.exists?("missing")
    true = trytruncatefile("dir/text", 2)
    "é" = File.read!("dir/alias")
    :ok = removefile("dir/alias")
    :ok = renamepath("dir/text", "dir/new")
    :ok = removefile("dir/new")
    :ok = removefile("link")
    :ok = removedirectory("dir")
    IO.puts("ok")
  end
end
Checks.run()
`;
const cwd = mkdtempSync(join(tmpdir(), 'ut-elixir-'));
try {
  assert.equal(
    execFileSync('elixir', ['-e', program], {
      cwd,
      input: 'é🙂',
      encoding: 'utf8',
    }),
    'ok\n'
  );
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
