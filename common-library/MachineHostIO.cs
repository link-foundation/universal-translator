using Network = global::UniversalTranslator.CommonLibrary.Network;
using FileSystem = global::UniversalTranslator.CommonLibrary.FileSystem;
using FileText = global::UniversalTranslator.CommonLibrary.FileText;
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
    private static readonly Stream Bytes = Console.OpenStandardInput();
    private static readonly Stream Output = Console.OpenStandardOutput();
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

    public static long read_byte()
    {
        Console.Out.Flush();
        return Bytes.ReadByte();
    }

    public static long write_byte(long value)
    {
        Console.Out.Flush();
        Output.WriteByte((byte)(value & 255));
        return 0;
    }

    // Keep one input cursor for scalar, line and binary reads.
    public static long read_character()
    {
        int lead = (int)read_byte();
        if (lead == -1) return text_value("");
        int width = lead < 128 ? 1 : lead < 224 ? 2 : lead < 240 ? 3 : 4;
        byte[] bytes = new byte[width];
        bytes[0] = (byte)lead;
        for (int i = 1; i < width; i++)
        {
            int next = Bytes.ReadByte();
            if (next == -1) throw new InvalidDataException("Truncated UTF-8 character");
            bytes[i] = (byte)next;
        }
        return text_value(Utf8.GetString(bytes));
    }

    public static long read_line()
    {
        Console.Out.Flush();
        using MemoryStream line = new();
        int next;
        while ((next = Bytes.ReadByte()) != -1 && next != '\n') line.WriteByte((byte)next);
        byte[] bytes = line.GetBuffer();
        int length = checked((int)line.Length);
        if (next == '\n' && length > 0 && bytes[length - 1] == '\r') length--;
        return text_value(Utf8.GetString(bytes, 0, length));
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

    public static long append_file(long path, long contents)
    {
        FileText.AppendFile(Text(path), Text(contents));
        return 0;
    }

    public static long is_file(long path) => FileSystem.IsFile(Text(path)) ? 1 : 0;
    public static long is_directory(long path) => FileSystem.IsDirectory(Text(path)) ? 1 : 0;
    public static long is_symlink(long path) => FileSystem.IsSymlink(Text(path)) ? 1 : 0;
    public static long[] list_directory(long path) =>
        Array.ConvertAll(FileSystem.ListDirectory(Text(path)), text_value);
    public static long real_path(long path) => text_value(FileSystem.RealPath(Text(path)));

    // The CIL ABI uses 64-bit file sizes. The common C# size helpers use int.
    public static long file_size(long path) => new FileInfo(FileSystem.RealPath(Text(path))).Length;

    public static long try_truncate_file(long path, long size)
    {
        try
        {
            if (size < 0 || !FileSystem.IsFile(Text(path))) return 0;
            using var stream = File.Open(Text(path), FileMode.Open, FileAccess.Write);
            if (size >= stream.Length) return 0;
            stream.SetLength(size);
            return 1;
        }
        catch (IOException) { return 0; }
        catch (UnauthorizedAccessException) { return 0; }
    }

    public static long make_directory(long path)
    {
        FileSystem.MakeDirectory(Text(path));
        return 0;
    }

    public static long remove_file(long path)
    {
        FileSystem.RemoveFile(Text(path));
        return 0;
    }

    public static long remove_directory(long path)
    {
        FileSystem.RemoveDirectory(Text(path));
        return 0;
    }

    public static long rename_path(long path, long destination)
    {
        FileSystem.RenamePath(Text(path), Text(destination));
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

    public static long show_boolean(long x) => text_value(x == 0 ? "false" : "true");
    public static long absolute_integer(long x) => x == long.MinValue ? x : Math.Abs(x);
    public static double power_integer_real_f64(long x, double y) => Math.Pow(x, y);
    public static double power_real_f64(double x, double y) => Math.Pow(x, y);
    public static double absolute_real_f64(double x) => Math.Abs(x);

    private static readonly List<SortedDictionary<long, long>> Maps = new();
    private static readonly List<Stack<long>> Stacks = new();
    private static readonly List<Queue<long>> Queues = new();

    private static SortedDictionary<long, long> Map(long h) => Maps[checked((int)h)];
    private static Stack<long> GetStack(long h) => Stacks[checked((int)h)];
    private static Queue<long> GetQueue(long h) => Queues[checked((int)h)];

    public static long map_create()
    {
        Maps.Add(new(Comparer<long>.Create((a, b) => (int)text_scalar_compare(a, b))));
        return Maps.Count - 1;
    }

    public static long map_set(long h, long key, long item)
    {
        Map(h)[key] = item;
        return 0;
    }

    public static long map_get(long h, long key) => Map(h)[key];
    public static long map_has(long h, long key) => Map(h).ContainsKey(key) ? 1 : 0;
    public static long map_size(long h) => Map(h).Count;
    public static long[] map_keys(long h)
    {
        var keys = new long[Map(h).Count];
        Map(h).Keys.CopyTo(keys, 0);
        return keys;
    }

    public static long stack_create()
    {
        Stacks.Add(new());
        return Stacks.Count - 1;
    }
    public static long stack_peek(long h) => GetStack(h).Peek();
    public static long stack_pop(long h) => GetStack(h).Pop();
    public static long stack_size(long h) => GetStack(h).Count;
    public static long stack_push(long h, long item)
    {
        GetStack(h).Push(item);
        return 0;
    }

    public static long queue_create()
    {
        Queues.Add(new());
        return Queues.Count - 1;
    }
    public static long queue_peek(long h) => GetQueue(h).Peek();
    public static long queue_dequeue(long h) => GetQueue(h).Dequeue();
    public static long queue_size(long h) => GetQueue(h).Count;
    public static long queue_enqueue(long h, long item)
    {
        GetQueue(h).Enqueue(item);
        return 0;
    }

    public static long map_set_f64(long h, long key, double x) => map_set(h, key, BitConverter.DoubleToInt64Bits(x));
    public static double map_get_f64(long h, long key) => BitConverter.Int64BitsToDouble(map_get(h, key));
    public static long stack_push_f64(long h, double x) => stack_push(h, BitConverter.DoubleToInt64Bits(x));
    public static double stack_pop_f64(long h) => BitConverter.Int64BitsToDouble(stack_pop(h));
    public static double stack_peek_f64(long h) => BitConverter.Int64BitsToDouble(stack_peek(h));
    public static long queue_enqueue_f64(long h, double x) => queue_enqueue(h, BitConverter.DoubleToInt64Bits(x));
    public static double queue_dequeue_f64(long h) => BitConverter.Int64BitsToDouble(queue_dequeue(h));
    public static double queue_peek_f64(long h) => BitConverter.Int64BitsToDouble(queue_peek(h));

    private static readonly Dictionary<long, object> Sockets = new();
    private static long NextSocket;

    private static long RegisterSocket(object socket)
    {
        Sockets.Add(++NextSocket, socket);
        return NextSocket;
    }

    public static long tcp_listen(long host, long port) =>
        RegisterSocket(Network.TcpListen(Text(host), checked((int)port)));
    public static long tcp_local_port(long listener) =>
        Network.TcpLocalPort((UtTcpListener)Sockets[listener]);
    public static long tcp_connect(long host, long port) =>
        RegisterSocket(Network.TcpConnect(Text(host), checked((int)port)));
    public static long tcp_accept(long listener) =>
        RegisterSocket(Network.TcpAccept((UtTcpListener)Sockets[listener]));
    public static long tcp_receive(long stream, long count) =>
        text_value(Network.TcpReceive((UtTcpStream)Sockets[stream], checked((int)count)));

    public static long tcp_send(long stream, long message)
    {
        Network.TcpSend((UtTcpStream)Sockets[stream], Text(message));
        return 0;
    }

    public static long tcp_close(long handle)
    {
        object socket = Sockets[handle];
        Sockets.Remove(handle);
        if (socket is UtTcpListener listener) Network.TcpClose(listener);
        else Network.TcpClose((UtTcpStream)socket);
        return 0;
    }

    private static readonly Dictionary<long, System.Threading.Tasks.Task<long>> Workers = new();
    private static long NextWorker;

    public static long thread_start(long tag)
    {
        var method = System.Reflection.Assembly.GetEntryAssembly().GetType("Program")
            .GetMethod("ut_worker_dispatch", new Type[] { typeof(long) });
        var dispatch = (Func<long, long>)method.CreateDelegate(typeof(Func<long, long>));
        Workers.Add(++NextWorker, System.Threading.Tasks.Task.Run(() => dispatch(tag)));
        return NextWorker;
    }

    public static long thread_join(long handle)
    {
        var worker = Workers[handle];
        Workers.Remove(handle);
        return worker.GetAwaiter().GetResult();
    }
}
