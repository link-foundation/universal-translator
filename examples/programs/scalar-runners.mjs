import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { compileRattle } from './rattle-source.mjs';
import { compileAgda } from './agda-source.mjs';
import { run } from './native-process.mjs';

export function scalarRunners(execute) {
  // Keep the source outside the fixture directory. Kova formats it in place,
  // and the program may enumerate every entry in its working directory.
  function standaloneRunner(tool) {
    return {
      tool,
      extension: `.${tool}`,
      run: (file, _library, execution) =>
        execute(tool, ['run', file, '--'], execution, { cwd: dirname(file) }),
    };
  }

  return {
    crystal: {
      tool: 'crystal',
      extension: '.cr',
      run: (file, _library, execution) => {
        const cwd = dirname(file);
        const binary = join(cwd, 'crystal');
        run('crystal', ['build', file, '-o', binary], { cwd });
        return execute(binary, [], execution);
      },
    },
    elixir: {
      tool: 'elixir',
      extension: '.exs',
      run: (file, _library, execution) => execute('elixir', [file], execution),
    },
    rattle: {
      tool: 'rattle',
      extension: '.rs',
      run: (file, _library, execution) => {
        const [tool, args] = compileRattle(
          dirname(file),
          readFileSync(file, 'utf8')
        );
        return execute(tool, args, execution);
      },
    },
    blood: standaloneRunner('blood'),
    kova: standaloneRunner('kova'),
    agda: {
      tool: 'agda',
      extension: '.agda',
      run: (file, _library, execution) => {
        const cwd = dirname(file);
        compileAgda(cwd, readFileSync(file, 'utf8'));
        return execute(join(cwd, 'agda'), [], execution);
      },
    },
  };
}
