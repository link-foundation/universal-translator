using System;

public static class Program
{
    public static void Main(string[] args)
    {
        Report("møøse");
        Report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢");
        Report("J̲o̲s̲é̲");
        Report("");
    }

    static void Report(string sample)
    {
        Console.WriteLine(System.Text.Encoding.UTF32.GetByteCount(sample) / 4);
        Console.WriteLine(System.Text.Encoding.UTF8.GetByteCount(sample));
    }
}
