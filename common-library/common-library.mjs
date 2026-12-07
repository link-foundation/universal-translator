// Input, output and collection operations of the common library for JavaScript.
import { Buffer } from 'node:buffer';
import { readFileSync, readSync, writeFileSync } from 'node:fs';
import process from 'node:process';

export function printLine(text) {
  process.stdout.write(`${text}\n`);
}

export function writeText(text) {
  process.stdout.write(text);
}

export function writeInteger(integer) {
  process.stdout.write(String(integer));
}

export function endLine() {
  process.stdout.write('\n');
}

export function mapCreate() {
  return new Map();
}

export function mapSet(map, key, value) {
  map.set(key, value);
}

export function mapGet(map, key) {
  if (!map.has(key)) {
    throw new RangeError('Map key is absent');
  }
  return map.get(key);
}

export const mapHas = (map, key) => map.has(key);
export const mapSize = (map) => map.size;

// Compare Unicode scalar values, including those outside the BMP.
function compareKeys(left, right) {
  const a = Array.from(left);
  const b = Array.from(right);
  for (let index = 0; index < Math.min(a.length, b.length); index += 1) {
    const difference = a[index].codePointAt(0) - b[index].codePointAt(0);
    if (difference) {
      return difference;
    }
  }
  return a.length - b.length;
}

export const mapKeys = (map) => Array.from(map.keys()).sort(compareKeys);

function requireItem(items) {
  if (items.length === 0) {
    throw new RangeError('Collection is empty');
  }
}

export const stackCreate = () => [];
export function stackPush(stack, value) {
  stack.push(value);
}
export function stackPop(stack) {
  requireItem(stack);
  return stack.pop();
}
export function stackPeek(stack) {
  requireItem(stack);
  return stack[stack.length - 1];
}
export const stackSize = (stack) => stack.length;

export const queueCreate = () => [];
export const queueEnqueue = stackPush;
export function queueDequeue(queue) {
  requireItem(queue);
  return queue.shift();
}
export function queuePeek(queue) {
  requireItem(queue);
  return queue[0];
}
export const queueSize = stackSize;

// Retain the unread bytes so each call consumes exactly one line from stdin.
function lineReader(fd) {
  let pending = Buffer.alloc(0);
  const buffer = Buffer.alloc(4096);
  return () => {
    const parts = [];
    for (;;) {
      const end = pending.indexOf(10);
      if (end !== -1) {
        parts.push(pending.subarray(0, end));
        pending = pending.subarray(end + 1);
        const line = Buffer.concat(parts);
        return (line.at(-1) === 13 ? line.subarray(0, -1) : line).toString(
          'utf8'
        );
      }
      if (pending.length) {
        parts.push(pending);
      }
      const size = readSync(fd, buffer, 0, buffer.length, null);
      if (!size) {
        pending = Buffer.alloc(0);
        return Buffer.concat(parts).toString('utf8');
      }
      pending = Buffer.from(buffer.subarray(0, size));
    }
  };
}

const readStdin = lineReader(0);

export function readLine() {
  return readStdin();
}

export function readFile(path) {
  return readFileSync(path, 'utf8');
}

export function readFileLines(path) {
  const lines = readFile(path).split(/\r?\n/u);
  if (lines.at(-1) === '') {
    lines.pop();
  }
  return lines;
}

export function writeFile(path, contents) {
  writeFileSync(path, contents, 'utf8');
}

export function readFileBytes(path) {
  return Array.from(readFileSync(path));
}

export function writeFileBytes(path, contents) {
  for (const byte of contents) {
    if (!Number.isInteger(byte) || byte < 0 || byte > 255) {
      throw new RangeError('File byte values must be integers from 0 to 255');
    }
  }
  writeFileSync(path, Buffer.from(contents));
}

export function processArguments(includeProgram) {
  return process.argv.slice(includeProgram ? 1 : 2);
}
