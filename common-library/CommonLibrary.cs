// Stream and file operations of the common library for C#.
static class CommonLibrary
{
    public static void PrintLine(string text)
    {
        System.Console.Write(text + "\n");
    }

    public static void WriteText(string text)
    {
        System.Console.Write(text);
    }

    public static void WriteInteger(long integer)
    {
        System.Console.Write(integer);
    }

    public static void EndLine()
    {
        System.Console.Write("\n");
    }
}

namespace UniversalTranslator.CommonLibrary
{
    using System;
    using System.IO;
    static class Arrays
    {
        public static T[] AppendValue<T>(T[] values, T item)
        {
            Array.Resize(ref values, values.Length + 1);
            values[values.Length - 1] = item;
            return values;
        }
    }

    static class CommandLine
    {
        public static string[] ProcessArguments(bool includeProgram)
        {
            string[] args = System.Environment.GetCommandLineArgs();
            if (includeProgram) return args;
            string[] values = new string[args.Length - 1];
            System.Array.Copy(args, 1, values, 0, values.Length);
            return values;
        }
    }

    static class StandardInput
    {
        public static string ReadCharacter()
        {
            int value = System.Console.In.Read();
            if (value == -1) return "";
            char first = (char)value;
            if (!char.IsHighSurrogate(first)) return first.ToString();
            int next = System.Console.In.Read();
            if (next == -1 || !char.IsLowSurrogate((char)next))
                throw new System.IO.InvalidDataException("Incomplete Unicode scalar");
            return new string(new[] { first, (char)next });
        }

        public static string ReadLine()
        {
            var line = new System.Text.StringBuilder();
            int value;
            while ((value = System.Console.In.Read()) != -1 && value != '\n')
            {
                line.Append((char)value);
            }
            if (value == '\n' && line.Length > 0 && line[line.Length - 1] == '\r')
            {
                line.Length--;
            }
            return line.ToString();
        }
    }

    static class FileText
    {
        // A leading U+FEFF is part of the text. Do not detect or add a BOM.
        static readonly System.Text.Encoding Utf8 = new System.Text.UTF8Encoding(false);

        public static string ReadFile(string path)
        {
            return Utf8.GetString(System.IO.File.ReadAllBytes(path));
        }

        public static string[] ReadFileLines(string path)
        {
            string[] lines = System.Text.RegularExpressions.Regex.Split(ReadFile(path), @"\r?\n");
            if (lines[lines.Length - 1] == "") System.Array.Resize(ref lines, lines.Length - 1);
            return lines;
        }

        public static void WriteFile(string path, string contents)
        {
            System.IO.File.WriteAllText(path, contents, Utf8);
        }

        public static void AppendFile(string path, string contents)
        {
            System.IO.File.AppendAllText(path, contents, Utf8);
        }
    }

    static class FileBytes
    {
        public static int[] ReadFileBytes(string path)
        {
            return System.Array.ConvertAll(System.IO.File.ReadAllBytes(path), value => (int)value);
        }

        public static void WriteFileBytes(string path, int[] contents)
        {
            var bytes = new byte[contents.Length];
            for (int index = 0; index < contents.Length; index++)
            {
                int value = contents[index];
                if (value < 0 || value > 255)
                {
                    throw new System.ArgumentOutOfRangeException(
                        "contents", value, "File bytes must be integers from 0 to 255");
                }
                bytes[index] = (byte)value;
            }
            System.IO.File.WriteAllBytes(path, bytes);
        }
    }
    static class FileSystem
    {
        public static bool IsFile(string path)
        {
            if (!File.Exists(path)) return false;
            var target = File.ResolveLinkTarget(Path.GetFullPath(path), true);
            return target == null || File.Exists(target.FullName);
        }

        public static bool IsDirectory(string path) { return Directory.Exists(path); }
        public static bool IsSymlink(string path) { return new FileInfo(path).LinkTarget != null; }

        static int CompareNames(string a, string b)
        {
            for (int i = 0; i < a.Length && i < b.Length;)
            {
                int x = char.ConvertToUtf32(a, i);
                int y = char.ConvertToUtf32(b, i);
                if (x != y) return x - y;
                i += x > 65535 ? 2 : 1;
            }
            return a.Length - b.Length;
        }

        public static string[] ListDirectory(string path)
        {
            string[] names = Array.ConvertAll(Directory.GetFileSystemEntries(path), name => Path.GetFileName(name));
            Array.Sort(names, CompareNames);
            return names;
        }

        public static string RealPath(string path)
        {
            // Resolve parent links before descending into the next component.
            string root = Path.GetPathRoot(path);
            string current = string.IsNullOrEmpty(root) ? Directory.GetCurrentDirectory() : root;
            foreach (string part in path.Substring(root.Length).Split(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar))
            {
                if (part.Length == 0) continue;
                string next = Path.GetFullPath(Path.Combine(current, part));
                FileSystemInfo entry;
                if (Directory.Exists(next)) entry = new DirectoryInfo(next);
                else entry = new FileInfo(next);
                if (!entry.Exists) throw new FileNotFoundException(next);
                current = (entry.ResolveLinkTarget(true) ?? entry).FullName;
            }
            if (!Directory.Exists(current) && !IsFile(current)) throw new FileNotFoundException(current);
            return current;
        }

        public static int FileSize(string path)
        {
            return checked((int)new FileInfo(RealPath(path)).Length);
        }

        public static void MakeDirectory(string path)
        {
            if (Directory.Exists(path)) return;
            if (!Directory.Exists(Path.GetDirectoryName(Path.GetFullPath(path)))) throw new DirectoryNotFoundException(path);
            Directory.CreateDirectory(path);
        }

        public static void RemoveDirectory(string path)
        {
            if (IsSymlink(path)) throw new IOException(path);
            Directory.Delete(path);
        }

        public static void RemoveFile(string path)
        {
            if (!File.Exists(path) && !IsSymlink(path)) throw new FileNotFoundException(path);
            File.Delete(path);
        }

        public static void RenamePath(string path, string destination)
        {
            if (Directory.Exists(path)) Directory.Move(path, destination);
            else File.Move(path, destination);
        }

        public static bool TryTruncateFile(string path, int size)
        {
            try
            {
                if (size < 0 || !IsFile(path)) return false;
                using (var stream = File.Open(path, FileMode.Open, FileAccess.Write))
                {
                    if (size >= stream.Length) return false;
                    stream.SetLength(size);
                }
                return true;
            }
            catch (IOException) { return false; }
            catch (System.UnauthorizedAccessException) { return false; }
        }
    }
}
