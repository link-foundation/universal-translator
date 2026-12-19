using System;

class Program {
    // Universal Translator bounded random operation: ut_random_below2
    private static System.Random ut_random_below2_source = new System.Random();
    private static int ut_random_below2(int limit) {
        if (limit <= 0) throw new System.ArgumentOutOfRangeException("limit");
        return ut_random_below2_source.Next(limit);
    }

    public static void Main() {
        while (true) {
            int chosen = ut_random_below2(20);
            Console.WriteLine(chosen);
            if (chosen == 10) {
                break;
            }
            int second = ut_random_below2(20);
            Console.WriteLine(second);
        }
    }
}
