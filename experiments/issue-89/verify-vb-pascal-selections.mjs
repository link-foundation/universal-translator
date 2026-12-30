// Validate the generated modules against nullable rows and a later mutation.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTranslator } from '../../js/src/index.js';

const translator = createTranslator();
const env = {
  ...process.env,
  DOTNET_PROCESSOR_COUNT: '1',
  DOTNET_CLI_TELEMETRY_OPTOUT: '1',
  DOTNET_GCHeapHardLimit: '10000000',
};
function run(cwd, command, args = []) {
  return execFileSync(command, args, { cwd, env, encoding: 'utf8' }).trim();
}
function checkVb(cwd, code, expected) {
  const framework = `net${run(cwd, 'dotnet', ['--version']).split('.')[0]}.0`;
  writeFileSync(
    join(cwd, 'Test.vbproj'),
    `<Project Sdk="Microsoft.NET.Sdk">
<PropertyGroup><TargetFramework>${framework}</TargetFramework>
<OutputType>Exe</OutputType><OptionStrict>On</OptionStrict>
<UseSharedCompilation>false</UseSharedCompilation></PropertyGroup>
</Project>`
  );
  writeFileSync(join(cwd, 'Selection.vb'), code);
  writeFileSync(
    join(cwd, 'Driver.vb'),
    `Imports System.Collections.Generic
Imports System.Linq
Module Driver
    Sub Main()
        Dim rows As New List(Of IDictionary(Of String, Object)) From {
            New Dictionary(Of String, Object) From {{"age", 19}},
            New Dictionary(Of String, Object) From {{"age", Nothing}}
        }
        Dim projection = Selection.Project(rows)
        rows(0)("age") = 41
        Dim cells = projection.ToArray()
        If cells.Length <> 2 OrElse CInt(cells(0)) <> ${expected} OrElse cells(1) IsNot Nothing Then Throw New Exception()
    End Sub
End Module`
  );
  run(cwd, 'dotnet', [
    'build',
    '-o',
    'out',
    '--disable-build-servers',
    '-warnaserror',
    '-v',
    'quiet',
  ]);
  run(cwd, 'dotnet', ['out/Test.dll']);
}
function checkPascal(cwd, code, expected) {
  const eager = expected === 19;
  writeFileSync(join(cwd, 'selection.pas'), code);
  writeFileSync(
    join(cwd, 'test.pas'),
    `program Test;
{$mode objfpc}{$H+}
uses Variants, Selection;
type
  TItem = class(TRow)
    Cell: Variant;
    function Lookup(const Key: string): Variant; override;
  end;
  TItems = class(TTable)
    Items: array[0..1] of TItem;
    function Count: SizeInt; override;
    function RowAt(Index: SizeInt): TRow; override;
  end;
function TItem.Lookup(const Key: string): Variant;
begin
  if Key <> 'age' then Halt(2);
  Result := Cell;
end;
function TItems.Count: SizeInt;
begin
  Result := 2;
end;
function TItems.RowAt(Index: SizeInt): TRow;
begin
  Result := Items[Index];
end;
var
  Rows: TItems;
  Projection: TProjection;
begin
  Rows := TItems.Create;
  Rows.Items[0] := TItem.Create;
  Rows.Items[1] := TItem.Create;
  Rows.Items[0].Cell := 19;
  Rows.Items[1].Cell := Null;
  Projection := Project(Rows);
  Rows.Items[0].Cell := 41;
  if ${eager ? 'Length(Projection)' : 'Projection.Rows.Count'} <> 2 then Halt(3);
  if ${eager ? 'Projection[0]' : 'ValueAt(Projection, 0)'} <> ${expected} then Halt(4);
  if not VarIsNull(${eager ? 'Projection[1]' : 'ValueAt(Projection, 1)'}) then Halt(5);
  Rows.Items[0].Free;
  Rows.Items[1].Free;
  Rows.Free;
end.`
  );
  run(cwd, process.env.FPC ?? 'fpc', [
    '-Sew',
    '-Co',
    '-Cr',
    ...(process.env.FPC_UNITS ? [`-Fu${process.env.FPC_UNITS}/*`] : []),
    'test.pas',
  ]);
  run(cwd, join(cwd, 'test'));
}

for (const [id, check] of [
  ['pascal', checkPascal],
  ['vb', checkVb],
]) {
  for (const [source, from, expected] of [
    ['SELECT age FROM people;', 'sql', 19],
    ['from item in people select item.age;', 'csharp', 41],
  ]) {
    const cwd = mkdtempSync(join(tmpdir(), 'ut-selection-'));
    try {
      check(cwd, translator.translate(source, from, id), expected);
      console.log(id, from, 'passed');
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  }
}
