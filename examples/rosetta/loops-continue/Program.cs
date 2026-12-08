using System;

class Program {
    public static void Main() {
        for (int index = 1; index <= 10; index++) {
            if (index % 5 == 0) {
                Console.WriteLine(index);
                continue;
            }
            Console.Write(index);
            Console.Write(", ");
        }
    }
}
