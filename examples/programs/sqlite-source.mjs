import { readFileSync } from 'node:fs';
import { devNull } from 'node:os';
import { dirname, join } from 'node:path';

// Keep native execution available for SQLite syntax outside the translator
// grammar. Each match consumes a whole quoted token or comment.
const sqliteToken =
  /--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|'(?:''|[^'])*(?:'|$)|"(?:""|[^"])*(?:"|$)|`(?:``|[^`])*(?:`|$)|\[[^\]]*(?:\]|$)|[\p{L}\p{N}\p{M}_$]+|\S/gu;
const randomDrawName =
  /^(?:ut_random_below|"ut_random_below"|`ut_random_below`|\[ut_random_below\])$/iu;

function usesRandomDraw(source) {
  if (!/\but_random_below\b/iu.test(source)) {
    return false;
  }
  let afterDrawName = false;
  for (const [token] of source.matchAll(sqliteToken)) {
    if (token.startsWith('--') || token.startsWith('/*')) {
      continue;
    }
    if (afterDrawName && token === '(') {
      return true;
    }
    afterDrawName = randomDrawName.test(token);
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
      if (execution?.input || execution?.args.length) {
        throw new Error('SQL scripts do not accept process input or arguments');
      }
      const input = readFileSync(file, 'utf8');
      const args = ['-batch', '-bail', '-init', devNull, '-noheader', '-list'];
      if (usesRandomDraw(input)) {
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
      args.push(':memory:');
      return executeNativeReplay(file, 'sqlite3', args, {
        ...execution,
        args: [],
        input,
      });
    },
  };
}
