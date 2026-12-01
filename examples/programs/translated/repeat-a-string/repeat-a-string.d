import std.stdio;
import std.conv;

// Repeat a text a given number of times
string repeat(string text_, long count) {
    string result = "";
    for (long index = 0; index < count; index++) {
        result = text(result, text_);
    }
    return result;
}

void main() {
    writeln(repeat("ha", 5));
    writeln(repeat("*", 3));
}
