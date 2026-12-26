class Counter {
    dynamic value;
    Counter(value) {
        this.value = value;
    }
    increase(amount) {
        this.value = this.value + amount;
    }
    read() {
        return this.value;
    }
}

void main() {
    final first = new Counter(3);
    final second = new Counter(7);
    first.increase(2);
    print(first.read());
    print(second.read());
}
