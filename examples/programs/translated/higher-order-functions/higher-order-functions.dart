int double(int value) {
    return value * 2;
}

int applyTwice(int Function(int) callback, int value) {
    return callback(callback(value));
}

void main() {
    final operation = double;
    print(applyTwice(operation, 7));
    print(applyTwice((int value) => value + 3, 7));
}
