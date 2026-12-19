// Read the JVM StackMapTable and validate verification types.
import { className } from './machine-reader-jvm-pool.js';
import { stringClass } from './machine-reader-jvm-text.js';

export const argumentsClass = 'class:[Ljava/lang/String;';
export const stringBuilder = 'java/lang/StringBuilder';

const verificationKinds = [
  'top',
  'int',
  'float',
  'double',
  'long',
  'null',
  'uninitialized-this',
];

function verificationType(body, pool, code) {
  const tag = body.u1();
  if (tag < verificationKinds.length) {
    return verificationKinds[tag];
  }
  if (tag === 7) {
    return `class:${className(body, pool, body.u2())}`;
  }
  if (tag === 8) {
    const offset = code.offset + body.u2();
    if (offset >= code.end || code.source[offset] !== 0xbb) {
      throw body.error(
        'uninitialized verification type must name a new instruction'
      );
    }
    return `uninitialized:${offset}`;
  }
  throw body.error(`invalid verification type tag ${tag}`);
}

export const verificationWidth = (type) =>
  type === 'double' || type === 'long' || type === 'text-handle' ? 2 : 1;
export const verificationSlots = (types) =>
  types.reduce((width, type) => width + verificationWidth(type), 0);

export function verificationKind(value) {
  switch (value?.type) {
    case 'arguments':
      return argumentsClass;
    case 'print-stream':
      return 'class:java/io/PrintStream';
    case 'text':
      return `class:${stringClass}`;
    case 'text-handle':
      return 'long';
    case 'utf8-bytes':
      return 'class:[B';
    case 'array':
      return `class:${value.array.descriptor}`;
    case 'file-reference':
      return `class:${value.descriptor}`;
    case 'builder':
      return value.initialized
        ? `class:${stringBuilder}`
        : `uninitialized:${value.offset}`;
    default:
      return value?.type ?? 'top';
  }
}

function verificationTypes(body, pool, code, count, limit) {
  if (count > limit) {
    throw body.error('too many stack map verification types');
  }
  return Array.from({ length: count }, () =>
    verificationType(body, pool, code)
  );
}

function readFrameTypes(body, pool, code, tag, locals, limits) {
  if ((tag >= 64 && tag <= 127) || tag === 247) {
    return { locals, stack: [verificationType(body, pool, code)] };
  }
  if (tag >= 248 && tag <= 250) {
    const remaining = locals.length - (251 - tag);
    if (remaining < 0) {
      throw body.error('stack map chop frame removes too many locals');
    }
    return { locals: locals.slice(0, remaining), stack: [] };
  }
  if (tag >= 252 && tag <= 254) {
    const appended = verificationTypes(
      body,
      pool,
      code,
      tag - 251,
      limits.locals
    );
    return { locals: [...locals, ...appended], stack: [] };
  }
  if (tag === 255) {
    return {
      locals: verificationTypes(body, pool, code, body.u2(), limits.locals),
      stack: verificationTypes(body, pool, code, body.u2(), limits.stack),
    };
  }
  return { locals, stack: [] };
}

export function stackMapTable(body, pool, code, initial, limits) {
  const count = body.u2();
  if (count > limits.frames || count > code.end - code.offset) {
    throw body.error('too many stack map frames');
  }
  let offset = code.offset - 1;
  let locals = initial;
  const frames = [];
  for (let index = 0; index < count; index += 1) {
    const tag = body.u1();
    if (tag >= 128 && tag <= 246) {
      throw body.error(`reserved stack map frame tag ${tag}`);
    }
    const delta = tag < 128 ? tag % 64 : body.u2();
    offset += delta + 1;
    if (offset >= code.end) {
      throw body.error('stack map frame offset is outside the code');
    }
    const frame = readFrameTypes(body, pool, code, tag, locals, limits);
    locals = frame.locals;
    if (
      verificationSlots(locals) > limits.locals ||
      verificationSlots(frame.stack) > limits.stack
    ) {
      throw body.error('stack map frame exceeds max_locals or max_stack');
    }
    frames.push({ offset, ...frame });
  }
  return frames;
}

export class StackMaps {
  constructor(frames) {
    this.frames = frames;
    this.index = 0;
  }

  atInstruction(code) {
    const frame = this.frames[this.index];
    if (frame && frame.offset < code.offset) {
      throw code.error('stack map frame is not at an instruction boundary');
    }
    if (frame?.offset === code.offset) {
      this.index += 1;
      return frame;
    }
    return undefined;
  }

  frameAt(offset) {
    return this.frames.find((frame) => frame.offset === offset);
  }

  finish(code) {
    if (this.index !== this.frames.length) {
      throw code.error('stack map frame is not at an instruction boundary');
    }
  }
}

export function validateTypes(code, expected, actual, location) {
  if (
    expected.length !== actual.length ||
    expected.some((type, index) => type !== actual[index])
  ) {
    throw code.error(`stack map ${location} does not match the incoming frame`);
  }
}
