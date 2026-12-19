import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { rocqRuntime } from '../../js/src/formal/rocq-runtime.js';

const rocq = process.env.ROCQ || 'rocq';
const ocamlfind = process.env.OCAMLFIND || 'ocamlfind';

// Evaluation results, in order, with text quotes and integer lines decoded.
function rocqOutput(printed) {
  const results = [
    ...printed.matchAll(
      /^[ \t]*=[ \t]*(?:\r?\n[ \t]*)?(?:"((?:[^"]|"")*)"[ \t]*\r?\n[ \t]*:[ \t]*(?:String\.)?string|(-?\d+)[ \t]*\r?\n[ \t]*:[ \t]*Z)[ \t]*\r?$/gm
    ),
  ];
  if (!results.length) {
    throw new Error(`Rocq printed no evaluation result:\n${printed}`);
  }
  return results
    .map(([, value, integer]) =>
      integer === undefined ? value.replace(/""/g, '"') : `${integer}\n`
    )
    .join('');
}

export function createRocqRunner({ run, execute, executeNativeReplay }) {
  return {
    tool: rocq,
    run: (file, _library, execution) => {
      const cwd = dirname(file);
      writeFileSync(join(cwd, 'rocq_runtime.v'), rocqRuntime);
      const printed = run(rocq, ['compile', file], { cwd });
      if (!existsSync(join(cwd, 'extracted.ml'))) {
        return rocqOutput(printed);
      }
      writeFileSync(
        join(cwd, 'run.ml'),
        'let () = ignore (Extracted.main () "")\n'
      );
      const program = join(cwd, 'program');
      run(
        ocamlfind,
        [
          'ocamlopt',
          '-thread',
          '-package',
          'rocq-runtime.kernel',
          '-linkpkg',
          'rocq_host_io.ml',
          'extracted.mli',
          'extracted.ml',
          'run.ml',
          '-o',
          program,
        ],
        { cwd }
      );
      return execution?.randomDraws
        ? executeNativeReplay(file, program, [], execution)
        : execute(program, [], execution, { cwd });
    },
  };
}
