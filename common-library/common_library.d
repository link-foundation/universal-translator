// Standard streams, arguments and files for D.
module common_library;

static import std.file;
import std.stdio;
import std.utf : validate;

void printLine(string text) { writeln(text); }

void writeText(string text) { write(text); }

void writeInteger(long integer) { write(integer); }

void endLine() { writeln(); }

string[] processArguments(bool includeProgram) {
    import core.runtime : Runtime;
    auto args = Runtime.args;
    return args[includeProgram || !args.length ? 0 : 1 .. $].dup;
}

string readCharacter() {
    // Both operations use stdin's FILE buffer, including after a line read.
    ubyte[4] bytes;
    if (!stdin.rawRead(bytes[0 .. 1]).length) return "";
    size_t width = bytes[0] < 128 ? 1 : bytes[0] < 224 ? 2 : bytes[0] < 240 ? 3 : 4;
    if (width > 1 && stdin.rawRead(bytes[1 .. width]).length != width - 1) {
        throw new Exception("Truncated UTF-8 character");
    }
    auto value = cast(string) bytes[0 .. width].idup;
    validate(value);
    return value;
}

string readLine() {
    auto line = stdin.readln();
    if (line.length && line[$ - 1] == '\n') {
        line = line[0 .. $ - 1];
        if (line.length && line[$ - 1] == '\r') {
            line = line[0 .. $ - 1];
        }
    }
    return line;
}

string readFile(string path) {
    auto text = cast(string) std.file.read(path);
    validate(text);
    return text;
}

string[] readFileLines(string path) {
    auto text = readFile(path);
    string[] lines;
    size_t start;
    foreach (i, char unit; text) {
        if (unit == '\n') {
            auto end = i > start && text[i - 1] == '\r' ? i - 1 : i;
            lines ~= text[start .. end];
            start = i + 1;
        }
    }
    if (start < text.length) lines ~= text[start .. $];
    return lines;
}

void writeFile(string path, string contents) { std.file.write(path, contents); }

void appendFile(string path, string contents) { std.file.append(path, contents); }

bool isFile(string path) { return std.file.exists(path) && std.file.isFile(path); }

bool isDirectory(string path) { return std.file.exists(path) && std.file.isDir(path); }

bool isSymlink(string path) {
    // A dangling link is itself present even when its destination is absent.
    try {
        return std.file.isSymlink(path);
    } catch (std.file.FileException e) {
        if (std.file.exists(path)) throw e;
        return false;
    }
}

string[] listDirectory(string path) {
    import std.algorithm.sorting : sort;
    import std.path : baseName;
    string[] names;
    foreach (entry; std.file.dirEntries(path, std.file.SpanMode.shallow)) {
        auto name = baseName(entry.name);
        validate(name);
        names ~= name;
    }
    sort(names);
    return names;
}

long fileSize(string path) { return std.file.getSize(path); }

void makeDirectory(string path) {
    if (!isDirectory(path)) std.file.mkdir(path);
}

void removeFile(string path) { std.file.remove(path); }

void removeDirectory(string path) { std.file.rmdir(path); }

void renamePath(string path, string destination) { std.file.rename(path, destination); }

version (Posix) {
    import std.string : toStringz;
    string realPath(string path) {
        import core.stdc.stdlib : free;
        import core.sys.posix.stdlib : realpath;
        import std.string : fromStringz;
        auto result = realpath(path.toStringz, null);
        if (result is null) throw new std.file.FileException(path);
        scope(exit) free(result);
        auto resolved = result.fromStringz.idup;
        validate(resolved);
        return resolved;
    }

    bool tryTruncateFile(string path, long size) {
        import core.sys.posix.fcntl : open, O_WRONLY, O_NONBLOCK;
        import core.sys.posix.sys.stat : stat_t, fstat, S_ISREG;
        import core.sys.posix.unistd : close, ftruncate;
        if (size < 0 || size > 9007199254740991L) return false;
        int fd = open(path.toStringz, O_WRONLY | O_NONBLOCK);
        if (fd < 0) return false;
        scope(exit) close(fd);
        stat_t info;
        return fstat(fd, &info) == 0 && S_ISREG(info.st_mode)
            && size < info.st_size && ftruncate(fd, size) == 0;
    }
}

long[] readFileBytes(string path) {
    auto contents = cast(ubyte[]) std.file.read(path);
    auto bytes = new long[contents.length];
    foreach (index, value; contents) {
        bytes[index] = value;
    }
    return bytes;
}

void writeFileBytes(string path, const long[] contents) {
    auto bytes = new ubyte[contents.length];
    foreach (index, value; contents) {
        if (value < 0 || value > 255) {
            throw new Exception("File bytes must be integers from 0 to 255");
        }
        bytes[index] = cast(ubyte) value;
    }
    std.file.write(path, bytes);
}

// Reference handles preserve aliasing across function calls.
import std.variant : Variant;

private Variant scalar(T)(T item) {
    static if (is(T == int)) return Variant(cast(long) item);
    else return Variant(item);
}

final class UtMap {
    Variant[string] values;
}
UtMap mapCreate() { return new UtMap(); }
void mapSet(T)(UtMap items, string key, T item) { items.values[key] = scalar(item); }
bool mapHas(UtMap items, string key) { return (key in items.values) !is null; }
long mapSize(UtMap items) { return cast(long) items.values.length; }
string[] mapKeys(UtMap items) {
    import std.algorithm.sorting : sort;
    auto keys = items.values.keys;
    sort(keys);
    return keys;
}

final class UtSequence {
    Variant[] values;
    Variant peek(bool first) {
        if (!values.length) throw new Exception("Empty sequence");
        return values[first ? 0 : values.length - 1];
    }
    Variant take(bool first) {
        auto value = peek(first);
        values = first ? values[1 .. $] : values[0 .. $ - 1];
        return value;
    }
}
UtSequence stackCreate() { return new UtSequence(); }
void stackPush(T)(UtSequence items, T value) { items.values ~= scalar(value); }
long stackSize(UtSequence items) { return cast(long) items.values.length; }
UtSequence queueCreate() { return new UtSequence(); }
void queueEnqueue(T)(UtSequence items, T value) { items.values ~= scalar(value); }
long queueSize(UtSequence items) { return cast(long) items.values.length; }

long mapGet(UtMap items, string key) {
    if (!mapHas(items, key)) throw new Exception("Missing map key");
    return items.values[key].get!long;
}
string mapGetText(UtMap items, string key) {
    if (!mapHas(items, key)) throw new Exception("Missing map key");
    return items.values[key].get!string;
}
double mapGetReal(UtMap items, string key) {
    if (!mapHas(items, key)) throw new Exception("Missing map key");
    return items.values[key].get!double;
}
bool mapGetBoolean(UtMap items, string key) {
    if (!mapHas(items, key)) throw new Exception("Missing map key");
    return items.values[key].get!bool;
}

long stackPeek(UtSequence items) {
    return items.peek(false).get!long;
}
string stackPeekText(UtSequence items) {
    return items.peek(false).get!string;
}
double stackPeekReal(UtSequence items) {
    return items.peek(false).get!double;
}
bool stackPeekBoolean(UtSequence items) {
    return items.peek(false).get!bool;
}

long stackPop(UtSequence items) {
    return items.take(false).get!long;
}
string stackPopText(UtSequence items) {
    return items.take(false).get!string;
}
double stackPopReal(UtSequence items) {
    return items.take(false).get!double;
}
bool stackPopBoolean(UtSequence items) {
    return items.take(false).get!bool;
}

long queuePeek(UtSequence items) {
    return items.peek(true).get!long;
}
string queuePeekText(UtSequence items) {
    return items.peek(true).get!string;
}
double queuePeekReal(UtSequence items) {
    return items.peek(true).get!double;
}
bool queuePeekBoolean(UtSequence items) {
    return items.peek(true).get!bool;
}

long queueDequeue(UtSequence items) {
    return items.take(true).get!long;
}
string queueDequeueText(UtSequence items) {
    return items.take(true).get!string;
}
double queueDequeueReal(UtSequence items) {
    return items.take(true).get!double;
}
bool queueDequeueBoolean(UtSequence items) {
    return items.take(true).get!bool;
}

import core.thread : Thread;
import std.socket : Socket, TcpSocket, InternetAddress;
import std.exception : enforce;
import std.conv : to;

final class UtThreadHandle {
    private Thread worker;
    private long value;
    this(long delegate() work) {
        worker = new Thread({ value = work(); });
        worker.start();
    }
    long collect() {
        enforce(worker !is null, "Worker already joined");
        worker.join();
        worker = null;
        return value;
    }
}

UtThreadHandle threadStart(long delegate() work) { return new UtThreadHandle(work); }
long threadJoin(UtThreadHandle worker) { return worker.collect(); }

class UtSocket {
    private Socket connection;
    this(Socket socket) { connection = socket; }
}

final class UtTcpListener : UtSocket {
    this(Socket socket) { super(socket); }
}

final class UtTcpStream : UtSocket {
    this(Socket socket) { super(socket); }
}

UtTcpListener tcpListen(string host, long port) {
    auto listener = new TcpSocket();
    listener.bind(new InternetAddress(host, to!ushort(port)));
    listener.listen(16);
    return new UtTcpListener(listener);
}

long tcpLocalPort(UtTcpListener listener) {
    return (cast(InternetAddress) listener.connection.localAddress).port;
}

UtTcpStream tcpConnect(string host, long port) {
    auto client = new TcpSocket();
    client.connect(new InternetAddress(host, to!ushort(port)));
    return new UtTcpStream(client);
}

UtTcpStream tcpAccept(UtTcpListener listener) {
    return new UtTcpStream(listener.connection.accept());
}

void tcpSend(UtTcpStream stream, string message) {
    while (message.length) {
        auto sent = stream.connection.send(message);
        enforce(sent > 0, "TCP send failed");
        message = message[sent .. $];
    }
}

string tcpReceive(UtTcpStream stream, long count) {
    auto bytes = new char[to!size_t(count)];
    size_t offset;
    while (offset < bytes.length) {
        auto received = stream.connection.receive(bytes[offset .. $]);
        enforce(received > 0, "Unexpected end of TCP stream");
        offset += received;
    }
    validate(bytes);
    return bytes.idup;
}

void tcpClose(UtSocket socket) { socket.connection.close(); }
