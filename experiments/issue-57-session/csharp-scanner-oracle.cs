// Read reviewed examples as JSON. Parse only, without loading or running them.
using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;

var failed = false;
var options = new CSharpParseOptions(LanguageVersion.Preview);
using var samples = JsonDocument.Parse(File.ReadAllText(args.Single()));
foreach (var sample in samples.RootElement.EnumerateArray()) {
    var feature = sample.GetProperty("feature").GetString();
    var source = sample.GetProperty("source").GetString();
    var expected = sample.GetProperty("ok").GetBoolean();
    var tree = CSharpSyntaxTree.ParseText(source, options);
    var errors = tree.GetDiagnostics().Where(d => d.Severity == DiagnosticSeverity.Error)
        .Select(d => d.Id).ToArray();
    var ok = errors.Length == 0 && tree.GetRoot().ToFullString() == source;
    Console.WriteLine(JsonSerializer.Serialize(new {feature, expected, ok, errors}));
    failed |= expected != ok;
}
return failed ? 1 : 0;
