// Print each line of a UTF-8 file.

import std.stdio;
import common_library;

void main() {
    string[] lines = readFileLines("input.txt");
    foreach (line; lines) {
        writeln(line);
    }
}
