using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text;

/// Host bindings for programs emitted as CIL.
public static class MachineHostIO
{
    private static readonly List<string> Texts = new();
    private static readonly Dictionary<string, long> Handles = new(StringComparer.Ordinal);
    private static readonly Encoding Utf8 = new UTF8Encoding(false);
    private static readonly StreamReader Input = new(Console.OpenStandardInput(), Utf8, false);
    private static string[] Arguments = Array.Empty<string>();

    public static void start(string[] args)
    {
        Arguments = args;
    }

    public static long text_value(string value)
    {
        if (!Handles.TryGetValue(value, out long handle))
        {
            handle = Texts.Count;
            Texts.Add(value);
            Handles.Add(value, handle);
        }
        return handle;
    }

    private static string Text(long handle) => Texts[checked((int)handle)];

    public static long join_text(long left, long right) => text_value(Text(left) + Text(right));
    public static long show_integer(long value) => text_value(value.ToString(CultureInfo.InvariantCulture));
    public static void print_text_value(long value) => Console.Write(Text(value));

    public static long random_below(long limit)
    {
        if (limit <= 0 || limit > int.MaxValue)
        {
            throw new ArgumentOutOfRangeException(nameof(limit), "Invalid CIL random draw bound");
        }
#if UT_REPLAY_RANDOM
        return StartupHook.Draw((int)limit);
#else
        return Random.Shared.Next((int)limit);
#endif
    }

    public static long text_utf8_length(long handle) => Utf8.GetByteCount(Text(handle));
    public static long text_utf16_length(long handle) => Text(handle).Length;

    public static long text_scalar_length(long handle)
    {
        long count = 0;
        foreach (Rune _ in Text(handle).EnumerateRunes()) count++;
        return count;
    }

    public static long[] text_scalar_characters(long handle)
    {
        var items = new List<long>();
        foreach (Rune scalar in Text(handle).EnumerateRunes())
            items.Add(text_value(scalar.ToString()));
        return items.ToArray();
    }

    public static long text_scalar_at(long handle, long index)
    {
        if (index < 0) return text_value("");
        foreach (Rune scalar in Text(handle).EnumerateRunes())
        {
            if (index == 0) return text_value(scalar.ToString());
            index--;
        }
        return text_value("");
    }

    public static long text_scalar_slice(long handle, long start, long end)
    {
        string input = Text(handle);
        start = Math.Max(0, start);
        if (end <= start) return text_value("");
        int first = 0, last = 0;
        long position = 0;
        foreach (Rune scalar in input.EnumerateRunes())
        {
            if (position >= end) break;
            last += scalar.Utf16SequenceLength;
            if (position < start) first = last;
            position++;
        }
        return text_value(input.Substring(first, last - first));
    }

    public static long text_scalar_compare(long left, long right)
    {
        var a = Text(left).EnumerateRunes();
        var b = Text(right).EnumerateRunes();
        while (a.MoveNext())
        {
            if (!b.MoveNext()) return 1;
            int order = a.Current.Value.CompareTo(b.Current.Value);
            if (order != 0) return order;
        }
        return b.MoveNext() ? -1 : 0;
    }

    public static long read_character()
    {
        Console.Out.Flush();
        int next = Input.Read();
        if (next == -1) return text_value("");
        char lead = (char)next;
        if (!char.IsHighSurrogate(lead)) return text_value(lead.ToString());
        int low = Input.Read();
        if (low == -1 || !char.IsLowSurrogate((char)low))
            throw new InvalidDataException("Truncated surrogate pair");
        return text_value(new string(new[] { lead, (char)low }));
    }

    public static long read_line()
    {
        Console.Out.Flush();
        StringBuilder line = new();
        for (int next; (next = Input.Read()) != -1;)
        {
            if (next == '\n')
            {
                if (line.Length > 0 && line[^1] == '\r') line.Length--;
                break;
            }
            line.Append((char)next);
        }
        return text_value(line.ToString());
    }

    public static long read_file(long path) => text_value(Utf8.GetString(File.ReadAllBytes(Text(path))));

    public static long[] read_file_bytes(long path)
    {
        byte[] bytes = File.ReadAllBytes(Text(path));
        return Array.ConvertAll(bytes, value => (long)value);
    }

    public static long write_file_bytes(long path, long[] items)
    {
        byte[] bytes = Array.ConvertAll(items, value => checked((byte)value));
        File.WriteAllBytes(Text(path), bytes);
        return 0;
    }

    public static long[] read_file_lines(long path)
    {
        string contents = Text(read_file(path));
        if (contents.Length == 0) return Array.Empty<long>();
        string[] parts = contents.Split('\n');
        long[] lines = new long[parts.Length - (contents[^1] == '\n' ? 1 : 0)];
        for (int index = 0; index < lines.Length; index++)
        {
            string line = parts[index];
            if (index + 1 < parts.Length && line.Length > 0 && line[^1] == '\r')
            {
                line = line[..^1];
            }
            lines[index] = text_value(line);
        }
        return lines;
    }

    public static long write_file(long path, long contents)
    {
        File.WriteAllBytes(Text(path), Utf8.GetBytes(Text(contents)));
        return 0;
    }

    public static long[] process_arguments(long includeProgram)
    {
        int first = includeProgram == 0 ? 0 : 1;
        long[] values = new long[Arguments.Length + first];
        if (first == 1) values[0] = text_value(Environment.GetCommandLineArgs()[0]);
        for (int index = 0; index < Arguments.Length; index++)
        {
            values[index + first] = text_value(Arguments[index]);
        }
        return values;
    }
}
