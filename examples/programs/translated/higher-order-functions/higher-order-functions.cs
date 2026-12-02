class Program {
    static int Double_(int value) {
        return value * 2;
    }

    static int ApplyTwice(System.Func<int, int> callback, int value) {
        return callback(callback(value));
    }

    static void Main() {
        System.Func<int, int> operation = Double_;
        System.Console.WriteLine(ApplyTwice(operation, 7));
        System.Console.WriteLine(ApplyTwice((int value) => value + 3, 7));
    }
}
