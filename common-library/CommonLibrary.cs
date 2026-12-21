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
}
