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
