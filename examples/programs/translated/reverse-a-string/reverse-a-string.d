// Reverse the scalar values in a text

import std.stdio;
import std.conv;

// Universal Translator Unicode scalar operation: ut_scalar_characters
string[] ut_scalar_characters(string text) {
    import std.utf : toUTF8;
    string[] result;
    foreach (dchar scalar; text) {
        result ~= toUTF8([scalar]);
    }
    return result;
}

void main() {
    string input = "a😀é";
    string reversed = "";
    string[] characters = ut_scalar_characters(input);
    foreach (scalar; characters) {
        reversed = text(scalar, reversed);
    }
    writeln(reversed);
}
