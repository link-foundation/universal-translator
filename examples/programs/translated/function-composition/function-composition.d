import std.stdio;

long square(long value) {
    return value * value;
}

long addOne(long value) {
    return value + 1;
}

long delegate(long) compose(long delegate(long) outer, long delegate(long) inner) {
    return delegate (long value) {
        return outer(inner(value));
    };
}

void main() {
    long delegate(long) squareAfterAdd = compose(delegate (long arg0) { return .square(arg0); }, delegate (long arg0) { return .addOne(arg0); });
    long delegate(long) addAfterSquare = compose(delegate (long arg0) { return .addOne(arg0); }, delegate (long arg0) { return .square(arg0); });
    writeln(squareAfterAdd(4));
    writeln(addAfterSquare(4));
    writeln(compose(squareAfterAdd, addAfterSquare)(2));
}
