class Program {
    class Counter {
        public dynamic value;
        public Counter(dynamic value) {
            this.value = value;
        }
        public void increase(dynamic amount) {
            this.value = this.value + amount;
        }
        public dynamic read() {
            return this.value;
        }
    }

    static void Main() {
        dynamic first = new Counter(3);
        dynamic second = new Counter(7);
        first.increase(2);
        System.Console.WriteLine(first.read());
        System.Console.WriteLine(second.read());
    }
}
