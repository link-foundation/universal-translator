// Build the optional POSIX extension beside the generated program with
// the same Lua API as the selected interpreter. Never pass paths to a shell.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pathFunctions } from '../../js/src/formal/io.js';

const source = fileURLToPath(
  new URL('../../common-library/ut_filesystem.c', import.meta.url)
);
const nativeCall = new RegExp(
  `\\bcommon_library\\.(?:${pathFunctions.join('|')}|thread_start|thread_join|tcp_listen|tcp_local_port|tcp_accept|tcp_connect|tcp_send|tcp_receive|tcp_close)\\s*\\(`,
  'u'
);

export function luaEnvironment(tool, file) {
  const folder = dirname(file);
  const env = { ...process.env, LUA_PATH: `${folder}/?.lua;;` };
  if (nativeCall.test(readFileSync(file, 'utf8'))) {
    const version = execFileSync(tool, ['-e', 'io.write(_VERSION)'], {
      encoding: 'utf8',
    }).match(/^Lua (5\.\d+)$/u)?.[1];
    if (!version) {
      throw new Error(`Cannot determine the Lua API version of ${tool}`);
    }
    const include =
      process.env[`LUA${version.replace('.', '')}_INCLUDE_DIR`] ??
      `/usr/include/lua${version}`;
    execFileSync(process.env.CC || 'cc', [
      '-std=c11',
      '-shared',
      '-fPIC',
      '-pthread',
      '-I',
      include,
      source,
      '-o',
      join(folder, 'ut_filesystem.so'),
    ]);
    env.LUA_CPATH = `${folder}/?.so;;`;
  }
  return env;
}
