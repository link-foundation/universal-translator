using System;

public class Triangle
{
    public static void Main()
    {
        for (int length = 1; length <= 5; ++length)
        {
            for (int position = 1; position <= length; ++position)
            {
                Console.Write("*");
            }
            Console.WriteLine();
        }
    }
}
