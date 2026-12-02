int square(int value) {
    return value * value;
}

int addOne(int value) {
    return value + 1;
}

int Function(int) compose(int Function(int) outer, int Function(int) inner) {
    return (int value) => outer(inner(value));
}

void main() {
    final squareAfterAdd = compose(square, addOne);
    final addAfterSquare = compose(addOne, square);
    print(squareAfterAdd(4));
    print(addAfterSquare(4));
    print(compose(squareAfterAdd, addAfterSquare)(2));
}
