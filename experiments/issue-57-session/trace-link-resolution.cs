// Run with dotnet run --file experiments/issue-57-session/trace-link-resolution.cs (.NET 10).
using System;
using System.IO;
var directory = Directory.CreateTempSubdirectory();
try
{
    var parent = Directory.CreateDirectory(Path.Combine(directory.FullName, "tree"));
    File.WriteAllText(Path.Combine(parent.FullName, "file"), "café");
    File.CreateSymbolicLink(Path.Combine(directory.FullName, "alias"), "tree/file");
    File.CreateSymbolicLink(Path.Combine(directory.FullName, "dangling"), "missing");
    Directory.CreateSymbolicLink(Path.Combine(directory.FullName, "folder"), "tree");
    Directory.SetCurrentDirectory(directory.FullName);
    foreach (string path in new[] {"alias", "dangling", "folder", "tree/file"})
    {
        var info = new FileInfo(path);
        Console.WriteLine($"{path}: file={File.Exists(path)} directory={Directory.Exists(path)} link={info.LinkTarget}");
        foreach (var name in new[] {path, info.FullName})
        {
            var target = File.ResolveLinkTarget(name, true);
            Console.WriteLine($" rooted={Path.IsPathRooted(name)} target={target?.FullName} exists={File.Exists(target?.FullName)}");
        }
    }
}
finally
{
    directory.Delete(true);
}
