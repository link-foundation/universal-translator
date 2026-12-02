class Program {
    static System.Func<int, int> MakeAdder(int offset) {
        int scale = 2;
        System.Func<int, int> add = (int value) => value + offset * scale;
        return add;
    }

    static void Main() {
        System.Func<int, int> addSix = MakeAdder(3);
        System.Func<int, int> addTen = MakeAdder(5);
        System.Console.WriteLine(addSix(10));
        System.Console.WriteLine(addTen(10));
        System.Console.WriteLine(addSix(20));
    }
}
