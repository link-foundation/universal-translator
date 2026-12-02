import std.stdio;

void applyToEach(long delegate(long) callback) {
    long[] values = [1, 2, 3];
    foreach (value; values) {
        writeln(callback(value));
    }
}

void main() {
    applyToEach(delegate (long value) {
        return value * 3;
    });
}
