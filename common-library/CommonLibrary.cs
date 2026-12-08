// Standard-output operations of the common library for C#.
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
