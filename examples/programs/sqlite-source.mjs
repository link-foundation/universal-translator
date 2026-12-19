import { readFileSync } from 'node:fs';
import { devNull } from 'node:os';
import { dirname, join } from 'node:path';

// Keep native execution available for SQLite syntax outside the translator
// grammar. Each match consumes a whole quoted token or comment.
const sqliteToken =
  /--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|'(?:''|[^'])*(?:'|$)|"(?:""|[^"])*(?:"|$)|`(?:``|[^`])*(?:`|$)|\[[^\]]*(?:\]|$)|[\p{L}\p{N}\p{M}_$]+|\S/gu;
const randomDrawName =
  /^(?:ut_random_below|"ut_random_below"|`ut_random_below`|\[ut_random_below\])$/iu;

const ioName =
  /^(?:["`[])?ut_(?:read_line|emit|compare|scalar_at|scalar_length|utf16_length)(?:["`\]])?$/iu;

function usesOperation(source, operation) {
  if (!/\but_/iu.test(source)) {
    return false;
  }
  let afterName = false;
  for (const [token] of source.matchAll(sqliteToken)) {
    if (token.startsWith('--') || token.startsWith('/*')) {
      continue;
    }
    if (afterName && token === '(') {
      return true;
    }
    afterName = operation.test(token);
  }
  return false;
}

export function createSqliteRunner({
  run,
  executeNativeReplay,
  source,
  replayArgs,
}) {
  return {
    tool: 'sqlite3',
    extension: '.sql',
    run(file, _library, execution) {
      const input = readFileSync(file, 'utf8');
      const streams = usesOperation(input, ioName);
      if ((execution?.input && !streams) || execution?.args.length) {
        throw new Error('SQL scripts do not accept process input or arguments');
      }
      const args = ['-batch', '-bail', '-init', devNull, '-noheader', '-list'];
      if (usesOperation(input, randomDrawName)) {
        const extension = join(dirname(file), 'ut_random.so');
        run('gcc', [
          '-std=c11',
          '-shared',
          '-fPIC',
          '-o',
          extension,
          source,
          ...replayArgs(execution),
        ]);
        args.push(
          '-cmd',
          `.load ${JSON.stringify(extension)} sqlite3_ut_random_init`
        );
      }
      if (streams) {
        const extension = join(dirname(file), 'ut_io.so');
        run('gcc', [
          '-std=c11',
          '-shared',
          '-fPIC',
          '-o',
          extension,
          join(dirname(source), 'sqlite_io.c'),
        ]);
        args.push(
          '-cmd',
          `.load ${JSON.stringify(extension)} sqlite3_ut_io_init`,
          ':memory:',
          `.read ${JSON.stringify(file)}`
        );
        return executeNativeReplay(file, 'sqlite3', args, execution);
      }
      args.push(':memory:');
      return executeNativeReplay(file, 'sqlite3', args, {
        ...execution,
        args: [],
        input,
      });
    },
  };
}
