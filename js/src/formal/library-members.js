import { absoluteValueSpelling } from '../meta/library-members.js';
import { writeRuntimeOperation } from './runtime-operations.js';
import { wideArgument } from './wide-accumulators.js';
import { declaredNames } from './names.js';

export function prepareLibraryWriter(emitter, program) {
  if (emitter.id === 'python') {
    emitter.pythonNames = declaredNames(program);
  }
}

export function writeAbsoluteValue(emitter, value) {
  const shadowed = emitter.pythonNames?.has('abs');
  const language = emitter.syntax.id;
  const callee = wideArgument(emitter.syntax, value)
    ? 'llabs'
    : absoluteValueSpelling(language, value.type, shadowed);
  if (emitter.id === 'c') {
    emitter.uses.add(callee === 'fabs' ? 'math.h' : 'stdlib.h');
  }
  if (language === 'cpp') {
    emitter.uses.add('cmath');
  }
  if (language === 'd') {
    emitter.uses.add('std.math');
  }
  if (
    emitter.runtimeOperations?.has(
      value.type === 'real' ? 'RealAbs' : 'IntegerAbs'
    )
  ) {
    return writeRuntimeOperation(emitter, value);
  }
  if (language === 'go') {
    emitter.uses.add('math');
  }
  if (language === 'zig') {
    const call = `${callee}(${emitter.expression(value.arguments[0])})`;
    return value.type === 'real' ? call : `@as(i64, @intCast(${call}))`;
  }
  if (language === 'crystal') {
    return `((${emitter.expression(value.arguments[0])})${callee}())`;
  }
  if (shadowed) {
    return `(${emitter.expression(value.arguments[0])})${callee}()`;
  }
  return emitter.call({
    callee,
    arguments: value.arguments,
  });
}
