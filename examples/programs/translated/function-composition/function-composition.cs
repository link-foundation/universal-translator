class Program {
    static int Square(int value) {
        return value * value;
    }

    static int AddOne(int value) {
        return value + 1;
    }

    static System.Func<int, int> Compose(System.Func<int, int> outer, System.Func<int, int> inner) {
        return (int value) => outer(inner(value));
    }

    static void Main() {
        System.Func<int, int> squareAfterAdd = Compose(Square, AddOne);
        System.Func<int, int> addAfterSquare = Compose(AddOne, Square);
        System.Console.WriteLine(squareAfterAdd(4));
        System.Console.WriteLine(addAfterSquare(4));
        System.Console.WriteLine(Compose(squareAfterAdd, addAfterSquare)(2));
    }
}
