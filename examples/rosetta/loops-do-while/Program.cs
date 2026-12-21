using System;

class Program {
    public static void Main() {
        int current = 0;
        do {
            current = current + 1;
            Console.WriteLine(current);
        } while (current % 6 != 0);
    }
}
