void applyToEach(int Function(int) callback) {
    final values = [1, 2, 3];
    for (final value in values) {
        print(callback(value));
    }
}

void main() {
    applyToEach((int value) => value * 3);
}
