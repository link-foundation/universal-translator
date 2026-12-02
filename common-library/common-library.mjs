// Standard-output operations of the common library for JavaScript.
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
