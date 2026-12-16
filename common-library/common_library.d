// Standard-output and binary file operations of the common library for D.
module common_library;

static import std.file;
import std.stdio;

void printLine(string text) { writeln(text); }

void writeText(string text) { write(text); }

void writeInteger(long integer) { write(integer); }

void endLine() { writeln(); }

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
