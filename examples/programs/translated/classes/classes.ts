class Counter {
    value: any;
    constructor(value: any) {
        this.value = value;
    }
    increase(amount: any) {
        this.value = this.value + amount;
    }
    read() {
        return this.value;
    }
}

const first = new Counter(3);
const second = new Counter(7);
first.increase(2);
console.log(first.read());
console.log(second.read());
