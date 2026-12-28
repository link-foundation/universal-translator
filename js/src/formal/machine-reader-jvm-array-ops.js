import { jvmArrayIndex, jvmArrayLength } from './machine-reader-jvm-arrays.js';

const arrayElementOpcodes = new Map([
  [0x2e, ['[I', false]],
  [0x2f, ['[J', false]],
  [0x31, ['[D', false]],
  [0x33, ['[Z', false]],
  [0x4f, ['[I', true]],
  [0x52, ['[D', true]],
  [0x54, ['[Z', true]],
]);
const arrayTypes = new Map([
  [4, '[Z'],
  [7, '[D'],
  [10, '[I'],
]);
const arrayParameterTypes = new Map([
  ['[Z', 'array'],
  ['[I', 'array'],
  ['[D', 'array<real>'],
]);
const primitiveArray = (descriptor, slot, length) => ({
  descriptor,
  length,
  slot,
  elements: new Map(),
  unknownElements: length === undefined,
});
export class JvmArrayOperations {
  pushArray(array) {
    this.push({ type: 'array', width: 1, array, load: this.code.length });
    this.code.push(['load', array.slot]);
  }

  arrayLocal(slot, previous, write) {
    if (write) {
      const value = this.pop('array');
      // Each allocation has one declared variable. A JVM reference local
      // selects it without copying the target-language array.
      this.locals[slot] = value;
      this.code.splice(value.load, 1);
    } else if (previous) {
      this.pushArray(previous.array);
    } else {
      throw this.reader.error('load before local initialization');
    }
  }

  newArray() {
    const tag = this.reader.u1();
    const descriptor = arrayTypes.get(tag);
    if (!descriptor) {
      throw this.reader.error(`unsupported primitive array type ${tag}`);
    }
    const { value: length } = this.pop('int');
    if (length === undefined) {
      this.usesArrayLength = true;
      this.code.push(['call', jvmArrayLength, 1]);
    } else if (length < 0n) {
      throw this.reader.error(
        'negative array length is outside the supported subset'
      );
    }
    const slot = this.slotNames.length;
    this.slotNames.push(`jvm_array${slot}`);
    const real = descriptor === '[D';
    this.slotTypes[slot] = arrayParameterTypes.get(descriptor);
    this.code.push(
      [real ? 'push-real' : 'push', 0],
      [real ? 'new-real-array' : 'new-array'],
      ['store', slot]
    );
    this.pushArray(primitiveArray(descriptor, slot, length));
  }

  arrayInstruction(opcode) {
    if (opcode === 0xbc) {
      this.newArray();
    } else if (opcode === 0xbe) {
      if (this.stack.at(-1)?.type === 'utf8-bytes') {
        this.pop('utf8-bytes');
        this.pushInteger(
          'int',
          undefined,
          ['host-io', 'text_utf8_length'],
          true
        );
        return;
      }
      const { array } = this.pop('array');
      this.pushInteger('int', array.length, ['array-length'], true);
    } else {
      this.arrayElement(opcode);
    }
  }

  arrayElement(opcode) {
    const [descriptor, write] = arrayElementOpcodes.get(opcode);
    const real = descriptor === '[D';
    const value = write ? this.pop(real ? 'double' : 'int').value : undefined;
    const { value: index } = this.pop('int');
    const { array } = this.pop('array');
    if (array.descriptor !== descriptor) {
      throw this.reader.error(
        'array element opcode does not match the primitive type'
      );
    }
    if (index === undefined || array.length === undefined) {
      this.checkArrayIndex(array, write, real);
    } else if (index < 0n || index >= array.length) {
      throw this.reader.error('array index is outside the supported bounds');
    }
    if (write) {
      if (real) {
        this.code.push(['store-real-element']);
      } else {
        this.storeArrayElement(array, index, descriptor === '[Z', value);
      }
    } else if (descriptor === '[J') {
      // The only supported long arrays contain MachineHostIO text handles.
      this.code.push(['load-element']);
      this.push({ type: 'text-handle', width: 2 });
      this.materialize('text');
    } else if (real) {
      this.pushDouble(['load-real-element'], true);
    } else {
      this.pushInteger(
        'int',
        this.knownElement(array, index),
        ['load-element'],
        true
      );
    }
  }

  checkArrayIndex(array, write, real) {
    this.usesArrayIndex = true;
    const temporary = this.slotNames.length;
    if (write) {
      this.slotNames.push(`jvm_array_write${temporary}`);
      if (real) {
        this.slotTypes[temporary] = 'real';
      }
      this.code.push(['store', temporary]);
    }
    if (array.length === undefined) {
      this.code.push(['load', array.slot], ['array-length']);
    } else {
      this.code.push(['push', Number(array.length)]);
    }
    this.code.push(['call', jvmArrayIndex, 2]);
    if (write) {
      this.code.push(['load', temporary]);
    }
  }

  storeArrayElement(array, index, boolean, value) {
    if (boolean && value !== 0n && value !== 1n) {
      // bastore keeps the low bit, including for a negative input.
      this.code.push(
        ['push', 2],
        ['arithmetic', 'remainder'],
        ['push', 2],
        ['arithmetic', 'add'],
        ['push', 2],
        ['arithmetic', 'remainder']
      );
    }
    const stored = value === undefined || !boolean ? value : value & 1n;
    if (index === undefined) {
      array.unknownElements = true;
    } else {
      array.elements.set(index, this.branchDepth ? undefined : stored);
    }
    this.code.push(['store-element']);
  }

  knownElement(array, index) {
    if (index === undefined || array.unknownElements) {
      return undefined;
    }
    return array.elements.has(index) ? array.elements.get(index) : 0n;
  }
}
export { arrayElementOpcodes, arrayParameterTypes, primitiveArray };
