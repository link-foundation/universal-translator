// Standard streams, arguments and files for Dart.
import 'dart:async';
import 'dart:isolate';
import 'dart:convert';
import 'dart:io';

void printLine(String text) => stdout.write('$text\n');

void writeText(String text) => stdout.write(text);

void writeInteger(int integer) => stdout.write(integer);

void endLine() => stdout.write('\n');

// UTF-8 decoders drop an initial BOM. Here it is an ordinary input scalar.
String _text(List<int> bytes) {
  final bom = bytes.length >= 3 &&
      bytes[0] == 0xef &&
      bytes[1] == 0xbb &&
      bytes[2] == 0xbf;
  return (bom ? '\ufeff' : '') + utf8.decode(bytes);
}

String readCharacter() {
  final first = stdin.readByteSync();
  if (first < 0) return '';
  if (first < 0x80) return String.fromCharCode(first);
  if (first < 0xc2 || first > 0xf4) {
    throw const FormatException('Invalid UTF-8 lead byte');
  }
  final width = first < 0xe0
      ? 2
      : first < 0xf0
          ? 3
          : 4;
  final bytes = [first];
  while (bytes.length < width) {
    final byte = stdin.readByteSync();
    if (byte < 0x80 || byte > 0xbf) {
      throw const FormatException('Expected UTF-8 continuation byte');
    }
    bytes.add(byte);
  }
  return _text(bytes);
}

late final List<String> _arguments;
void utSetProcessArguments(List<String> values) {
  _arguments = List.unmodifiable(values);
}

List<String> processArguments(bool includeProgram) =>
    [if (includeProgram) Platform.script.toFilePath(), ..._arguments];

String readFile(String path) => _text(File(path).readAsBytesSync());

List<String> readFileLines(String path) {
  final lines = readFile(path).split(RegExp(r'\r?\n'));
  if (lines.last.isEmpty) lines.removeLast();
  return lines;
}

void writeFile(String path, String contents) {
  File(path).writeAsStringSync(contents);
}

void appendFile(String path, String contents) {
  File(path).writeAsStringSync(contents, mode: FileMode.append);
}

bool isFile(String path) => FileSystemEntity.isFileSync(path);
bool isDirectory(String path) => FileSystemEntity.isDirectorySync(path);
bool isSymlink(String path) => FileSystemEntity.isLinkSync(path);
String realPath(String path) => File(path).resolveSymbolicLinksSync();
int fileSize(String path) {
  final info = FileStat.statSync(path);
  if (info.type == FileSystemEntityType.notFound) {
    throw FileSystemException('Cannot stat path', path);
  }
  return info.size;
}

// String.compareTo uses UTF-16 code units, not scalar order.
int _compareNames(String left, String right) {
  final a = left.runes.iterator;
  final b = right.runes.iterator;
  while (a.moveNext()) {
    if (!b.moveNext()) return 1;
    if (a.current != b.current) return a.current.compareTo(b.current);
  }
  return b.moveNext() ? -1 : 0;
}

List<String> listDirectory(String path) => Directory(path)
    .listSync(followLinks: false)
    .map((entry) => entry.path.split(Platform.pathSeparator).last)
    .toList()
  ..sort(_compareNames);

void makeDirectory(String path) {
  Directory(path).createSync();
}

void removeFile(String path) {
  if (isSymlink(path)) {
    Link(path).deleteSync();
  } else {
    File(path).deleteSync();
  }
}

void removeDirectory(String path) {
  if (isSymlink(path)) throw FileSystemException('Expected directory', path);
  Directory(path).deleteSync();
}

void renamePath(String path, String destination) {
  if (isSymlink(path)) {
    Link(path).renameSync(destination);
  } else if (isDirectory(path)) {
    Directory(path).renameSync(destination);
  } else {
    File(path).renameSync(destination);
  }
}

bool tryTruncateFile(String path, int size) {
  if (size < 0 || size > 9007199254740991) return false;
  try {
    if (!isFile(path)) return false;
    final file = File(path).openSync(mode: FileMode.writeOnlyAppend);
    try {
      if (size >= file.lengthSync()) return false;
      file.truncateSync(size);
      return true;
    } finally {
      file.closeSync();
    }
  } on FileSystemException {
    return false;
  }
}

String readLine() {
  final bytes = <int>[];
  while (true) {
    final value = stdin.readByteSync();
    if (value == -1) break;
    if (value == 10) {
      if (bytes.isNotEmpty && bytes.last == 13) bytes.removeLast();
      break;
    }
    bytes.add(value);
  }
  return _text(bytes);
}

List<int> readFileBytes(String path) =>
    List<int>.of(File(path).readAsBytesSync());

void writeFileBytes(String path, List<int> contents) {
  for (final value in contents) {
    if (value < 0 || value > 255) {
      throw RangeError.range(value, 0, 255, 'byte');
    }
  }
  File(path).writeAsBytesSync(contents);
}

Map<String, dynamic> mapCreate() => <String, dynamic>{};
void mapSet(Map<String, dynamic> map, String key, dynamic value) {
  map[key] = value;
}

bool mapHas(Map<String, dynamic> map, String key) => map.containsKey(key);
dynamic mapGet(Map<String, dynamic> map, String key) {
  if (!mapHas(map, key)) throw StateError('Missing map key');
  return map[key];
}

int mapSize(Map<String, dynamic> map) => map.length;

// String.compareTo uses UTF-16 code units, so compare scalar values explicitly.
int _compareKeys(String a, String b) {
  final left = a.runes.iterator;
  final right = b.runes.iterator;
  while (left.moveNext()) {
    if (!right.moveNext()) return 1;
    if (left.current != right.current) return left.current - right.current;
  }
  return right.moveNext() ? -1 : 0;
}

List<String> mapKeys(Map<String, dynamic> map) =>
    map.keys.toList()..sort(_compareKeys);

List<dynamic> stackCreate() => <dynamic>[];
void stackPush(List<dynamic> stack, dynamic value) => stack.add(value);
dynamic stackPop(List<dynamic> stack) => stack.removeLast();
dynamic stackPeek(List<dynamic> stack) => stack.last;
int stackSize(List<dynamic> stack) => stack.length;

List<dynamic> queueCreate() => <dynamic>[];
void queueEnqueue(List<dynamic> queue, dynamic value) => queue.add(value);
dynamic queueDequeue(List<dynamic> queue) => queue.removeAt(0);
dynamic queuePeek(List<dynamic> queue) => queue.first;
int queueSize(List<dynamic> queue) => queue.length;

class UtThreadHandle {
  final Future<int> result;
  UtThreadHandle(this.result);
}

UtThreadHandle threadStart(int Function() work) =>
    UtThreadHandle(Isolate.run(work));

Future<int> threadJoin(UtThreadHandle worker) => worker.result;

abstract class _Endpoint {
  Future<void> close();
}

class UtTcpListener implements _Endpoint {
  final ServerSocket socket;
  late final pending = StreamIterator<Socket>(socket);
  UtTcpListener(this.socket);

  @override
  Future<void> close() async {
    await pending.cancel();
    await socket.close();
  }
}

class UtTcpStream implements _Endpoint {
  final Socket socket;
  late final incoming = StreamIterator<List<int>>(socket);
  final buffer = <int>[];
  UtTcpStream(this.socket);

  @override
  Future<void> close() async {
    await socket.close();
    await incoming.cancel();
    socket.destroy();
  }
}

Future<UtTcpListener> tcpListen(String host, int port) async =>
    UtTcpListener(await ServerSocket.bind(host, port));

int tcpLocalPort(UtTcpListener listener) => listener.socket.port;

Future<UtTcpStream> tcpConnect(String host, int port) async =>
    UtTcpStream(await Socket.connect(host, port));

Future<UtTcpStream> tcpAccept(UtTcpListener listener) async {
  if (!await listener.pending.moveNext()) {
    throw StateError('TCP listener closed');
  }
  return UtTcpStream(listener.pending.current);
}

Future<void> tcpSend(UtTcpStream stream, String text) async {
  stream.socket.add(utf8.encode(text));
  await stream.socket.flush();
}

Future<String> tcpReceive(UtTcpStream stream, int count) async {
  RangeError.checkNotNegative(count);
  while (stream.buffer.length < count) {
    if (!await stream.incoming.moveNext()) {
      throw StateError('Unexpected end of TCP stream');
    }
    stream.buffer.addAll(stream.incoming.current);
  }
  final result = _text(stream.buffer.sublist(0, count));
  stream.buffer.removeRange(0, count);
  return result;
}

Future<void> tcpClose(_Endpoint endpoint) => endpoint.close();
