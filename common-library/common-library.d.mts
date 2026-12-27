export function printLine(text: string): void;
export function writeText(text: string): void;
export function writeInteger(integer: number): void;
export function endLine(): void;

export function mapCreate<T = any>(): Map<string, T>;
export function mapSet<T>(map: Map<string, T>, key: string, value: T): void;
export function mapGet<T>(map: Map<string, T>, key: string): T;
export function mapHas<T>(map: Map<string, T>, key: string): boolean;
export function mapKeys<T>(map: Map<string, T>): string[];
export function mapSize<T>(map: Map<string, T>): number;

export function stackCreate<T = any>(): T[];
export function stackPush<T>(stack: T[], value: T): void;
export function stackPop<T>(stack: T[]): T;
export function stackPeek<T>(stack: T[]): T;
export function stackSize<T>(stack: T[]): number;

export function queueCreate<T = any>(): T[];
export function queueEnqueue<T>(queue: T[], value: T): void;
export function queueDequeue<T>(queue: T[]): T;
export function queuePeek<T>(queue: T[]): T;
export function queueSize<T>(queue: T[]): number;

/** Reads one unsigned byte from standard input, or -1 at EOF. */
export function readByte(): number;
export function readCharacter(): string;
export function readLine(): string;
export function readFile(path: string): string;
export function readFileLines(path: string): string[];
export function writeFile(path: string, contents: string): void;
export function appendFile(path: string, contents: string): void;
export function isFile(path: string): boolean;
export function isDirectory(path: string): boolean;
export function isSymlink(path: string): boolean;
export function listDirectory(path: string): string[];
export function realPath(path: string): string;
export function fileSize(path: string): number;
export function makeDirectory(path: string): void;
export function removeFile(path: string): void;
export function removeDirectory(path: string): void;
export function renamePath(path: string, destination: string): void;
export function tryTruncateFile(path: string, size: number): boolean;
export function readFileBytes(path: string): number[];
export function writeFileBytes(path: string, contents: number[]): void;
export function processArguments(includeProgram: boolean): string[];

export function threadStart(work: () => number): number;
export function threadJoin(handle: number): number;
export function tcpListen(host: string, port: number): number;
export function tcpConnect(host: string, port: number): number;
export function tcpLocalPort(listener: number): number;
export function tcpAccept(listener: number): number;
export function tcpSend(stream: number, text: string): void;
export function tcpReceive(stream: number, count: number): string;
export function tcpClose(socket: number): void;
