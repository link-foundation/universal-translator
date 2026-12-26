import std.stdio;
import std.math;

// Universal Translator UTF-16 operation: ut_utf16_length
long ut_utf16_length(string text) {
    long units;
    foreach (dchar point; text) {
        units += point > 65535 ? 2 : 1;
    }
    return units;
}

void main() {
    // Find an absolute value and count the elements of an array and a string.
    long signedValue = -4;
    long[] items = [1, 2, 3];
    string text_ = "a😀";
    writeln(std.math.abs(signedValue));
    writeln(cast(long) items.length);
    writeln(ut_utf16_length(text_));
}
