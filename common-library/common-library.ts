// Standard-output operations of the common library for TypeScript.
import process from 'node:process';

export function printLine(text: string): void {
  process.stdout.write(`${text}\n`);
}

export function writeText(text: string): void {
  process.stdout.write(text);
}

export function writeInteger(integer: number): void {
  process.stdout.write(String(integer));
}

export function endLine(): void {
  process.stdout.write('\n');
}

export {
  threadStart,
  threadJoin,
  tcpListen,
  tcpConnect,
  tcpLocalPort,
  tcpAccept,
  tcpSend,
  tcpReceive,
  tcpClose,
  mapCreate,
  mapSet,
  mapGet,
  mapHas,
  mapKeys,
  mapSize,
  stackCreate,
  stackPush,
  stackPop,
  stackPeek,
  stackSize,
  queueCreate,
  queueEnqueue,
  queueDequeue,
  queuePeek,
  queueSize,
  readCharacter,
  readLine,
  readFile,
  readFileLines,
  writeFile,
  appendFile,
  isFile,
  isDirectory,
  isSymlink,
  listDirectory,
  realPath,
  fileSize,
  makeDirectory,
  removeFile,
  removeDirectory,
  renamePath,
  tryTruncateFile,
  readFileBytes,
  writeFileBytes,
  processArguments,
} from './common-library.mjs';
