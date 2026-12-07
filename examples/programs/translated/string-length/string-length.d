// Count the scalar values in a text

import std.stdio;

// Universal Translator Unicode scalar operation: ut_scalar_length
long ut_scalar_length(string text) {
    import std.utf;
    return cast(long) std.utf.count(text);
}

void main() {
    string input = "a😀é";
    writeln(ut_scalar_length(input));
    writeln(ut_scalar_length(""));
}
