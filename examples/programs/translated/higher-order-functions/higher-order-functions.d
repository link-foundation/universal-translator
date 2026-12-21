import std.stdio;

long double_(long value) {
    return value * 2;
}

long applyTwice(long delegate(long) callback, long value) {
    return callback(callback(value));
}

void main() {
    long delegate(long) operation = delegate (long arg0) { return .double_(arg0); };
    writeln(applyTwice(operation, 7));
    writeln(applyTwice(delegate (long value) {
        return value + 3;
    }, 7));
}
