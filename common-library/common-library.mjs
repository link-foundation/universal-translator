// Input, output and collection operations of the common library for JavaScript.
import { Buffer } from 'node:buffer';
import fs, {
  appendFileSync,
  readFileSync,
  readSync,
  writeFileSync,
} from 'node:fs';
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

// Line reads may fetch part of the next character, so both operations
// consume the same buffer. A character read never needs another line.
function inputReader(fd) {
  let pending = Buffer.alloc(0);
  const buffer = Buffer.alloc(4096);
  function byte() {
    if (pending.length) {
      const value = pending[0];
      pending = pending.subarray(1);
      return value;
    }
    return readSync(fd, buffer, 0, 1, null) ? buffer[0] : -1;
  }
  function character() {
    const bytes = Buffer.alloc(4);
    let width = 1;
    for (let i = 0; i < width; i++) {
      const next = byte();
      if (next < 0) {
        if (!i) {
          return '';
        }
        throw new Error('Truncated UTF-8 character');
      }
      bytes[i] = next;
      if (!i) {
        width =
          bytes[0] < 128 ? 1 : bytes[0] < 224 ? 2 : bytes[0] < 240 ? 3 : 4;
      }
    }
    return bytes.toString('utf8', 0, width);
  }
  function line() {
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
  }
  return { byte, character, line };
}

const stdin = inputReader(0);

export function readByte() {
  return stdin.byte();
}

export function readCharacter() {
  return stdin.character();
}

export function readLine() {
  return stdin.line();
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

export function appendFile(path, contents) {
  appendFileSync(path, contents, 'utf8');
}

export function isFile(path) {
  return fs.statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
}

export function isDirectory(path) {
  return fs.statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;
}

export function isSymlink(path) {
  return (
    fs.lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() ?? false
  );
}

function pathText(bytes) {
  const name = bytes.toString('utf8');
  if (!Buffer.from(name).equals(bytes)) {
    throw new Error('Expected a UTF-8 path');
  }
  return name;
}

export function listDirectory(path) {
  // Valid UTF-8 sorts in scalar order. JS string comparison uses UTF-16.
  return fs
    .readdirSync(path, { encoding: 'buffer' })
    .sort(Buffer.compare)
    .map(pathText);
}

export function realPath(path) {
  return pathText(fs.realpathSync.native(path, { encoding: 'buffer' }));
}

export function fileSize(path) {
  return fs.statSync(path).size;
}

export function makeDirectory(path) {
  try {
    fs.mkdirSync(path);
  } catch (error) {
    if (error.code !== 'EEXIST' || !isDirectory(path)) {
      throw error;
    }
  }
}

export function removeFile(path) {
  fs.unlinkSync(path);
}

export function removeDirectory(path) {
  fs.rmdirSync(path);
}

export function renamePath(path, destination) {
  fs.renameSync(path, destination);
}

export function tryTruncateFile(path, size) {
  if (!Number.isSafeInteger(size) || size < 0) {
    return false;
  }
  try {
    const fd = fs.openSync(path, fs.constants.O_WRONLY);
    try {
      const info = fs.fstatSync(fd);
      if (!info.isFile() || size >= info.size) {
        return false;
      }
      fs.ftruncateSync(fd, size);
      return true;
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return false;
  }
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

import { createRequire } from 'node:module';
const loadSystem = createRequire(import.meta.url);
export function threadStart(work) {
  return loadSystem('./system.cjs').threadStart(work);
}
export function threadJoin(handle) {
  return loadSystem('./system.cjs').threadJoin(handle);
}
export function tcpListen(host, port) {
  return loadSystem('./system.cjs').tcpListen(host, port);
}
export function tcpConnect(host, port) {
  return loadSystem('./system.cjs').tcpConnect(host, port);
}
export function tcpLocalPort(listener) {
  return loadSystem('./system.cjs').tcpLocalPort(listener);
}
export function tcpAccept(listener) {
  return loadSystem('./system.cjs').tcpAccept(listener);
}
export function tcpSend(stream, text) {
  return loadSystem('./system.cjs').tcpSend(stream, text);
}
export function tcpReceive(stream, count) {
  return loadSystem('./system.cjs').tcpReceive(stream, count);
}
export function tcpClose(socket) {
  return loadSystem('./system.cjs').tcpClose(socket);
}
