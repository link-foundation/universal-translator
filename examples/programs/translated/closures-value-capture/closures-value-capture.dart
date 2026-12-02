int Function(int) makeAdder(int offset) {
    final scale = 2;
    final add = (int value) => value + offset * scale;
    return add;
}

void main() {
    final addSix = makeAdder(3);
    final addTen = makeAdder(5);
    print(addSix(10));
    print(addTen(10));
    print(addSix(20));
}
