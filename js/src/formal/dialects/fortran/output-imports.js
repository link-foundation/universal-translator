import { walk } from '../../../meta/tree.js';
import { controlCharacters } from './declarations.js';

export function emitOutputImports(emitter, program) {
  emitter.boxTextArrays = program.boxTextArrays;
  let prints = false;
  let printsCall = false;
  walk(program.functions, (item) => {
    prints ||= item.kind === 'Print';
  });
  if (prints) {
    walk(program, (item) => {
      printsCall ||=
        item.kind === 'Print' &&
        item.value.kind === 'Call' &&
        ['text', 'integer'].includes(item.value.type);
    });
  }
  emitter.separateOutput = printsCall;
  if (
    (emitter.runtimeOperations.has('TextCharacters') ||
      emitter.boxTextArrays ||
      printsCall) &&
    !program.libraryImports?.includes('use common_library')
  ) {
    emitter.line('use common_library');
  }

  emitter.controlAliases = new Map();
  for (const [character, base, constant] of controlCharacters) {
    const alias = outputAlias(
      program,
      base,
      (item) => item.kind === 'Text' && item.value.includes(character)
    );
    if (alias) {
      emitter.controlAliases.set(character, alias);
      emitter.line(
        `use, intrinsic :: iso_c_binding, only: ${alias} => ${constant}`
      );
    }
  }
  emitter.errorAlias = outputAlias(
    program,
    'ut_error_unit',
    (item) => item.kind === 'PrintError'
  );
  if (emitter.errorAlias) {
    emitter.line(
      `use, intrinsic :: iso_fortran_env, only: ${emitter.errorAlias} => error_unit`
    );
  }
}

function outputAlias(program, base, isNeeded) {
  const names = new Set();
  let needed = false;
  walk(program, (item) => {
    needed ||= isNeeded(item);
    for (const binding of [item.name, item.callee, item.variable]) {
      if (typeof binding === 'string') {
        names.add(binding.toLowerCase());
      }
    }
  });
  if (!needed) {
    return undefined;
  }
  let alias = base;
  for (let index = 2; names.has(alias); index += 1) {
    alias = base + index;
  }
  return alias;
}
