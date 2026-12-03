import { absoluteValueSpelling } from '../meta/library-members.js';
import { declaredNames } from './names.js';

export function prepareLibraryWriter(emitter, program) {
  if (emitter.id === 'python') {
    emitter.pythonNames = declaredNames(program);
  }
}

export function writeAbsoluteValue(emitter, value) {
  const shadowed = emitter.pythonNames?.has('abs');
  const callee = absoluteValueSpelling(emitter.id, value.type, shadowed);
  if (shadowed) {
    return `(${emitter.expression(value.arguments[0])})${callee}()`;
  }
  return emitter.call({
    callee,
    arguments: value.arguments,
  });
}
