import { Buffer } from 'node:buffer';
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
  /^(?:["`[])?ut_(?:read_line|read_character|copy_stdin|token|integer|emit|write|compare|join|integer_divide|floor_divide|scalar_at|scalar_slice|scalar_length|utf16_length)(?:["`\]])?$/iu;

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

const systemName = /^(?:["`[])?ut_(?:parallel|exchange)(?:["`\]])?$/iu;
const argumentScript =
  "SELECT value FROM json_each(coalesce(:ut_arguments, '[]')) ORDER BY key;";
function runArguments(executeNativeReplay, file, args, input, execution) {
  // A bound parameter is data. Hex keeps the JSON out of shell tokenization.
  const launch = (current) => {
    const hex = Buffer.from(JSON.stringify(current?.args ?? [])).toString(
      'hex'
    );
    const bind = `.parameter set :ut_arguments "CAST(X'${hex}' AS TEXT)"`;
    return executeNativeReplay(
      file,
      'sqlite3',
      [...args, '-cmd', bind, ':memory:'],
      { ...current, args: [], input, onCompiled: undefined }
    );
  };
  execution?.onCompiled?.(launch);
  return launch(execution);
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
      const nativeArguments = input.startsWith('WITH ut_argv(args) AS (');
      const argumentsOnly = input.trim() === argumentScript || nativeArguments;
      if (
        (execution?.input && !streams) ||
        (execution?.args.length && !argumentsOnly)
      ) {
        throw new Error('SQL scripts do not accept process input or arguments');
      }
      const args = ['-batch', '-bail', '-init', devNull, '-noheader', '-list'];
      if (input.trim() === argumentScript) {
        return runArguments(executeNativeReplay, file, args, input, execution);
      }
      if (usesOperation(input, systemName)) {
        const extension = join(dirname(file), 'ut_system.so');
        run('gcc', [
          '-std=c11',
          '-pthread',
          '-shared',
          '-fPIC',
          '-o',
          extension,
          join(dirname(source), 'sqlite_system.c'),
        ]);
        args.push(
          '-cmd',
          `.load ${JSON.stringify(extension)} sqlite3_utsystem_init`
        );
      }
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
          ...(nativeArguments ? ['-DUT_SQLITE_PROCESS'] : []),
          join(dirname(source), 'sqlite_io.c'),
        ]);
        args.push(
          '-cmd',
          `.load ${JSON.stringify(extension)} sqlite3_ut_io_init`
        );
        if (nativeArguments) {
          return runArguments(
            executeNativeReplay,
            file,
            args,
            input,
            execution
          );
        }
        args.push(':memory:', `.read ${JSON.stringify(file)}`);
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
