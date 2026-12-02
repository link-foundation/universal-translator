class Program {
    static void ApplyToEach(System.Func<int, int> callback) {
        int[] values = {1, 2, 3};
        foreach (int value in values) {
            System.Console.WriteLine(callback(value));
        }
    }

    static void Main() {
        ApplyToEach((int value) => value * 3);
    }
}
