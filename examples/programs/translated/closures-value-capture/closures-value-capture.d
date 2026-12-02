import std.stdio;

long delegate(long) makeAdder(long offset) {
    long scale = 2;
    long delegate(long) add = delegate (long value) {
        return value + offset * scale;
    };
    return add;
}

void main() {
    long delegate(long) addSix = makeAdder(3);
    long delegate(long) addTen = makeAdder(5);
    writeln(addSix(10));
    writeln(addTen(10));
    writeln(addSix(20));
}
