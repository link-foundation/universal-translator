using System;
using System.Globalization;
#if UT_REPLAY_SOURCE_RANDOM
using System.Reflection;
using System.Text.RegularExpressions;
#endif

// The native .NET host calls this hook before the program's entry point.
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
#if UT_REPLAY_SOURCE_RANDOM
        InstallSource();
#endif
        AppDomain.CurrentDomain.ProcessExit += (_, _) =>
        {
            if (Position == Values.Length) return;
            Console.Error.WriteLine("program stopped with unused random draws");
            Environment.ExitCode = 1;
        };
    }

#if UT_REPLAY_SOURCE_RANDOM
    private static void InstallSource()
    {
        Type? container = Assembly.GetEntryAssembly()?.EntryPoint?.DeclaringType;
        if (container == null) return;
        foreach (FieldInfo field in container.GetFields(BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic))
        {
            if (field.FieldType == typeof(Random) && Regex.IsMatch(field.Name, @"\Aut_random_below[0-9]*_source\z"))
                field.SetValue(null, new ReplaySourceRandom());
        }
    }

    private sealed class ReplaySourceRandom : Random
    {
        public override int Next(int limit) => Draw(limit);
    }
#endif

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
