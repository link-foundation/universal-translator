class Counter {
    def value;
    Counter(value) {
        this.value = value
    }
    def increase(amount) {
        this.value = this.value + amount
    }
    def read() {
        return this.value
    }
}

Object first = new Counter(3)
Object second = new Counter(7)
first.increase(2)
println(first.read())
println(second.read())
