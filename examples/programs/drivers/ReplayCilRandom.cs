using System;
using System.Globalization;

// The native .NET host calls this hook before the CIL entry point.
internal static class StartupHook
{
    private static int Bound;
    private static int[] Values = Array.Empty<int>();
    private static int Position;

    public static void Initialize()
    {
        Bound = int.Parse(Environment.GetEnvironmentVariable("UT_NATIVE_RANDOM_BOUND")!, CultureInfo.InvariantCulture);
        string tape = Environment.GetEnvironmentVariable("UT_NATIVE_RANDOM_VALUES")!;
        Values = Array.ConvertAll(tape.Split(','), value => int.Parse(value, CultureInfo.InvariantCulture));
        AppDomain.CurrentDomain.ProcessExit += (_, _) =>
        {
            if (Position == Values.Length) return;
            Console.Error.WriteLine("program stopped with unused random draws");
            Environment.ExitCode = 1;
        };
    }

    internal static int Draw(int limit)
    {
        if (limit != Bound) Fail("random draw bound differs from fixture");
        if (Position == Values.Length) Fail("random draw after fixture exhaustion");
        return Values[Position++];
    }

    private static void Fail(string message)
    {
        Console.Error.WriteLine(message);
        Environment.Exit(1);
    }
}
