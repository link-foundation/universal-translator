"""Build independent FizzBuzz programs with the multiple-of-five branch first."""

import json
from pathlib import Path
from textwrap import dedent, indent


PROGRAMS = {}


def add(targets, source):
    source = dedent(source).lstrip()
    for target in targets.split(","):
        PROGRAMS[target] = source


def braces(targets, header, loop, printer, trailer, padding=0, step="value += 1",
           condition="(value % {divisor} == 0)", terminator=""):
    def block(lines):
        return indent("\n".join(lines), "    ")

    def test(divisor):
        return "if " + condition.format(divisor=divisor) + " {"

    def report(value):
        return printer(value) + terminator

    output = block([
        test(5),
        block([
            test(3),
            block([report('"FizzBuzz"')]),
            "} else {",
            block([report('"Buzz"')]),
            "}",
        ]),
        "} else " + test(3),
        block([report('"Fizz"')]),
        "} else {",
        block([report("value")]),
        "}",
        step + terminator,
    ])
    add(targets, header + indent(f"{loop} {{\n{output}\n}}\n", " " * padding) + trailer)


braces(
    "csharp,csharp@5",
    "using System;\n\npublic static class Program {\n    public static void Main(string[] args) {\n        int value = 1;\n",
    "while (value <= 100)", lambda value: f"Console.WriteLine({value})",
    "    }\n}\n", 8, terminator=";",
)
braces(
    "java@1.4", "public final class Main {\n    public static void main(String[] args) {\n        int value = 1;\n",
    "while (value <= 100)", lambda value: f"System.out.println({value})",
    "    }\n}\n", 8, terminator=";",
)
braces(
    "kotlin", "fun main() {\n    var value = 1\n",
    "while (value <= 100)", lambda value: f"println({value})", "}\n", 4,
)
braces(
    "swift", "var value = 1\n", "while value <= 100",
    lambda value: f"print({value})", "", condition="value % {divisor} == 0",
)
braces(
    "dart", "void main() {\n    int value = 1;\n",
    "while (value <= 100)", lambda value: f"print({value})", "}\n", 4, terminator=";",
)
braces(
    "scala,scala@2.9", "object Main {\n    def main(args: Array[String]): Unit = {\n        var value = 1\n",
    "while (value <= 100)", lambda value: f"println({value})", "    }\n}\n", 8,
)
braces(
    "groovy", "int value = 1\n", "while (value <= 100)",
    lambda value: f"println({value})", "",
)
braces(
    "d", "import std.stdio;\n\nvoid main() {\n    int value = 1;\n",
    "while (value <= 100)", lambda value: f"writeln({value})", "}\n", 4, terminator=";",
)
braces(
    "objc", "#include <stdio.h>\n\nint main(void) {\n    int value = 1;\n",
    "while (value <= 100)",
    lambda value: 'printf("%d\\n", value)' if value == "value" else f'printf({value[:-1]}\\n")',
    "    return 0;\n}\n", 4, terminator=";",
)
braces(
    "gml", "var value = 1;\n", "while (value <= 100)",
    lambda value: f"show_debug_message({value})", "", terminator=";",
)
braces(
    "zig",
    """const std = @import("std");

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    const out = &writer.interface;
    defer out.flush() catch {};

    var value: i64 = 1;
""",
    "while (value <= 100)",
    lambda value: 'out.print("{d}\\n", .{value}) catch {}' if value == "value"
    else f'out.print({value[:-1]}\\n", .{{}}) catch {{}}',
    "}\n", 4, condition="(@rem(value, {divisor}) == 0)", terminator=";",
)

add("julia", """
    function report_values()
        value = 1
        while value <= 100
            if value % 5 == 0
                if value % 3 == 0
                    println("FizzBuzz")
                else
                    println("Buzz")
                end
            elseif value % 3 == 0
                println("Fizz")
            else
                println(value)
            end
            value += 1
        end
    end

    report_values()
""")

add("nim", """
    var value = 1
    while value <= 100:
      if value mod 5 == 0:
        if value mod 3 == 0:
          echo "FizzBuzz"
        else:
          echo "Buzz"
      elif value mod 3 == 0:
        echo "Fizz"
      else:
        echo value
      value += 1
""")

add("pascal", """
    program Main;
    var
      Value: Int64;
    begin
      Value := 1;
      while Value <= 100 do
      begin
        if Value mod 5 = 0 then
        begin
          if Value mod 3 = 0 then
          begin
            WriteLn('FizzBuzz');
          end
          else
          begin
            WriteLn('Buzz');
          end;
        end
        else
        begin
          if Value mod 3 = 0 then
          begin
            WriteLn('Fizz');
          end
          else
          begin
            WriteLn(Value);
          end;
        end;
        Value := Value + 1;
      end;
    end.
""")

add("ada", """
    with Ada.Text_IO; use Ada.Text_IO;

    procedure Main is
       package Number_IO is new Integer_IO (Long_Long_Integer);
       use Number_IO;
       Value : Long_Long_Integer := 1;
    begin
       while Value <= 100 loop
          if Value rem 5 = 0 then
             if Value rem 3 = 0 then
                Put_Line ("FizzBuzz");
             else
                Put_Line ("Buzz");
             end if;
          elsif Value rem 3 = 0 then
             Put_Line ("Fizz");
          else
             Put (Value, 0);
             New_Line;
          end if;
          Value := Value + 1;
       end loop;
    end Main;
""")

add("vb", """
    Module Program
        Sub Main()
            Dim value As Long = 1
            While value <= 100
                If value Mod 5 = 0 Then
                    If value Mod 3 = 0 Then
                        Console.WriteLine("FizzBuzz")
                    Else
                        Console.WriteLine("Buzz")
                    End If
                ElseIf value Mod 3 = 0 Then
                    Console.WriteLine("Fizz")
                Else
                    Console.WriteLine(value)
                End If
                value += 1
            End While
        End Sub
    End Module
""")

add("matlab", r"""
    value = 1;
    while value <= 100
        if rem(value, 5) == 0
            if rem(value, 3) == 0
                fprintf('FizzBuzz\n');
            else
                fprintf('Buzz\n');
            end
        elseif rem(value, 3) == 0
            fprintf('Fizz\n');
        else
            fprintf('%d\n', value);
        end
        value = value + 1;
    end
""")

add("lean", """
    def main : IO Unit := do
      let mut value : Int := 1
      while value <= 100 do
        if value % 5 == 0 then
          if value % 3 == 0 then
            IO.println "FizzBuzz"
          else
            IO.println "Buzz"
        else
          if value % 3 == 0 then
            IO.println "Fizz"
          else
            IO.println value
        value := value + 1
""")

rosetta_examples = Path(__file__).resolve().parents[3] / "examples" / "rosetta"
runtime = json.loads((rosetta_examples / "564.json").read_text())["sources"]["rocq"]
runtime = runtime[:runtime.index("Definition main : Action unit unit")]
add("rocq", runtime + dedent("""
    Definition main : Action unit unit := (
      for_range 1 101 (fun value _ =>
        (if Z.rem value 5 =? 0 then
          (if Z.rem value 3 =? 0 then
            print_line "FizzBuzz" ;;
            pure tt
          else
            print_line "Buzz" ;;
            pure tt) ;;
          pure tt
        else if Z.rem value 3 =? 0 then
          print_line "Fizz" ;;
          pure tt
        else
          print_line (show value) ;;
          pure tt) ;;
        pure tt) tt ;;
      pure tt).
    Eval vm_compute in run main.
"""))

if __name__ == "__main__":
    print(json.dumps(PROGRAMS, ensure_ascii=False, indent=2))
