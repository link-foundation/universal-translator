import { className } from './machine-reader-jvm-pool.js';

const pathType = 'java/nio/file/Path';
const bytesType = '[B';
const stringArray = '[Ljava/lang/String;';
const optionArray = '[Ljava/nio/file/OpenOption;';
const pathsGet = '(Ljava/lang/String;[Ljava/lang/String;)Ljava/nio/file/Path;';
const readAllBytes = '(Ljava/nio/file/Path;)[B';
const filesWrite =
  '(Ljava/nio/file/Path;[B[Ljava/nio/file/OpenOption;)Ljava/nio/file/Path;';

function straightLine(body) {
  if (body.branchDepth) {
    throw body.reader.error('file operations require straight-line JVM code');
  }
}

function reference(descriptor, slot) {
  return { type: 'file-reference', descriptor, slot, width: 1 };
}

function popReference(body, expected) {
  const value = body.pop('file-reference');
  if (value.descriptor !== expected) {
    throw body.reader.error(`expected JVM file reference ${expected}`);
  }
  return value;
}

function capture(body, descriptor, type) {
  const slot = body.slotNames.length;
  body.slotNames.push(`jvm_file${slot}`);
  body.slotTypes[slot] = type;
  body.code.push(['store', slot]);
  body.push(reference(descriptor, slot));
}

export function jvmFileLocal(body, slot, previous, write) {
  if (write) {
    const value = body.pop('file-reference');
    if (
      body.branchDepth ||
      (previous && value.descriptor !== previous.descriptor)
    ) {
      throw body.reader.error('invalid JVM file reference assignment');
    }
    body.locals[slot] = value;
  } else {
    body.push(previous);
  }
}

export function newJvmFileArguments(body) {
  straightLine(body);
  const { reader, pool } = body;
  const type = `[L${className(reader, pool, reader.u2())};`;
  if (
    ![stringArray, optionArray].includes(type) ||
    body.pop('int').value !== 0n
  ) {
    throw reader.error('expected an empty JVM file varargs array');
  }
  const [opcode, value] = body.code.at(-1);
  if (opcode === 'push' && value === 0) {
    body.code.pop();
  } else {
    body.code.push(['pop']);
  }
  body.push(reference(type));
}

export function invokeJvmFileMethod(body, owner, name, descriptor) {
  if (
    owner === 'java/nio/file/Paths' &&
    name === 'get' &&
    descriptor === pathsGet
  ) {
    straightLine(body);
    popReference(body, stringArray);
    const { value } = body.pop('text');
    // Keep the host path equivalent to the default Java filesystem path.
    if (
      !value ||
      value.includes('\\') ||
      value.includes('\0') ||
      value.includes('//') ||
      value.endsWith('/')
    ) {
      throw body.reader.error('expected a portable literal JVM file path');
    }
    capture(body, pathType, 'text');
  } else if (
    owner === 'java/nio/file/Files' &&
    name === 'readAllBytes' &&
    descriptor === readAllBytes
  ) {
    straightLine(body);
    const path = popReference(body, pathType);
    body.code.push(['load', path.slot], ['host-io', 'read_file_bytes']);
    capture(body, bytesType, 'array');
  } else if (
    owner === 'java/nio/file/Files' &&
    name === 'write' &&
    descriptor === filesWrite
  ) {
    straightLine(body);
    popReference(body, optionArray);
    const bytes = popReference(body, bytesType);
    const path = popReference(body, pathType);
    body.code.push(
      ['load', path.slot],
      ['load', bytes.slot],
      ['host-io', 'write_file_bytes'],
      ['pop']
    );
    body.push(path);
  } else {
    return false;
  }
  return true;
}
