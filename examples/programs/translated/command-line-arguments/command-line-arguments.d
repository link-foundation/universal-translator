// Print each command-line argument in order.

import std.stdio;
import common_library;

void main() {
    string[] argumentsList = processArguments(false);
    foreach (argument; argumentsList) {
        writeln(argument);
    }
}
