// Read reviewed examples as JSON. Parse only, without loading or running them.
using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.VisualBasic;

var failed = false;
var options = new CSharpParseOptions(Microsoft.CodeAnalysis.CSharp.LanguageVersion.Preview);
void Check(string feature, string source, bool expected) {
    var tree = args[1] == "vb"
        ? VisualBasicSyntaxTree.ParseText(source)
        : CSharpSyntaxTree.ParseText(source, options);
    var errors = tree.GetDiagnostics().Where(d => d.Severity == DiagnosticSeverity.Error)
        .Select(d => d.Id).ToArray();
    var ok = errors.Length == 0 && tree.GetRoot().ToFullString() == source;
    Console.WriteLine(JsonSerializer.Serialize(new {feature, expected, ok, errors}));
    failed |= expected != ok;
}
using var samples = JsonDocument.Parse(File.ReadAllText(args[0]));
foreach (var sample in samples.RootElement.EnumerateArray()) {
    var feature = sample.GetProperty("feature").GetString();
    var source = sample.GetProperty("source").GetString();
    var expected = sample.GetProperty("ok").GetBoolean();
    Check(feature, source, expected);
}
if (args[1] == "vb") {
    foreach (var path in Directory.GetFiles("examples/rosetta", "*.json").OrderBy(p => p)) {
        if (!int.TryParse(Path.GetFileNameWithoutExtension(path), out _)) continue;
        using var task = JsonDocument.Parse(File.ReadAllText(path));
        if (task.RootElement.TryGetProperty("sources", out var sources) &&
                sources.TryGetProperty("vb", out var source)) {
            Check(Path.GetFileName(path), source.GetString(), true);
        }
    }
}
return failed ? 1 : 0;
