"""Build independent programs that advance two Fibonacci terms per iteration."""

import json
from pathlib import Path
import sys


INDICES = (0, 1, 2, 7, 12, 20, 40)
sources = {}


def program(targets, head, print_term, end=""):
    calls = "".join(print_term.format(index) + "\n" for index in INDICES)
    for target in targets.split(","):
        sources[target] = head.lstrip() + calls + end


program(
    "php,php@5",
    """
<?php
function term($remaining) {
    $older = 0;
    $newer = 1;
    while ($remaining > 1) {
        $older = $older + $newer;
        $newer = $newer + $older;
        $remaining = $remaining - 2;
    }
    if ($remaining == 1) {
        return $newer;
    }
    return $older;
}

""",
    r'echo term({}) . "\n";',
)

program(
    "csharp,csharp@5",
    """
using System;

public static class Program
{
    static int Term(int index)
    {
        int remaining = index;
        int older = 0;
        int newer = 1;
        while (remaining > 1)
        {
            older = older + newer;
            newer = newer + older;
            remaining = remaining - 2;
        }
        if (remaining == 1)
        {
            return newer;
        }
        return older;
    }

    public static void Main(string[] args)
    {
""",
    "        Console.WriteLine(Term({}));",
    "    }\n}\n",
)

program(
    "kotlin",
    """
fun term(index: Int): Int {
    var remaining = index
    var older = 0
    var newer = 1
    while (remaining > 1) {
        older = older + newer
        newer = newer + older
        remaining = remaining - 2
    }
    if (remaining == 1) {
        return newer
    }
    return older
}

fun main() {
""",
    "    println(term({}))",
    "}\n",
)

program(
    "swift",
    """
func term(_ index: Int) -> Int {
    var remaining = index
    var older = 0
    var newer = 1
    while remaining > 1 {
        older = older + newer
        newer = newer + older
        remaining = remaining - 2
    }
    if remaining == 1 {
        return newer
    }
    return older
}

""",
    "print(term({}))",
)

program(
    "dart",
    """
int term(int index) {
  int remaining = index;
  int older = 0;
  int newer = 1;
  while (remaining > 1) {
    older = older + newer;
    newer = newer + older;
    remaining = remaining - 2;
  }
  if (remaining == 1) {
    return newer;
  }
  return older;
}

void main() {
""",
    "  print(term({}));",
    "}\n",
)

program(
    "perl",
    """
use strict;
use warnings;

sub term {
    my ($remaining) = @_;
    my $older = 0;
    my $newer = 1;
    while ($remaining > 1) {
        $older = $older + $newer;
        $newer = $newer + $older;
        $remaining = $remaining - 2;
    }
    if ($remaining == 1) {
        return $newer;
    }
    return $older;
}

""",
    r'print term({}), "\n";',
)

program(
    "scala,scala@2.9",
    """
object Main {
    def term(index: Int): Int = {
        var remaining = index
        var older = 0
        var newer = 1
        while (remaining > 1) {
            older = older + newer
            newer = newer + older
            remaining = remaining - 2
        }
        if (remaining == 1) {
            return newer
        }
        return older
    }

    def main(args: Array[String]): Unit = {
""",
    "        println(term({}))",
    "    }\n}\n",
)

program(
    "julia",
    """
function term(index)
    remaining = index
    older = 0
    newer = 1
    while remaining > 1
        older = older + newer
        newer = newer + older
        remaining = remaining - 2
    end
    if remaining == 1
        return newer
    end
    return older
end

""",
    "println(term({}))",
)

program(
    "r",
    """
term <- function(index) {
    remaining <- index
    older <- 0
    newer <- 1
    while (remaining > 1) {
        older <- older + newer
        newer <- newer + older
        remaining <- remaining - 2
    }
    if (remaining == 1) {
        return(newer)
    }
    return(older)
}

""",
    r'cat(term({}), "\n", sep = "")',
)

def braced_term(target, prelude, signature, declaration, output, main="", end=""):
    body = """{
    DECL remaining = index;
    DECL older = 0;
    DECL newer = 1;
    while (remaining > 1) {
        older = older + newer;
        newer = newer + older;
        remaining = remaining - 2;
    }
    if (remaining == 1) {
        return newer;
    }
    return older;
}

""".replace("DECL", declaration)
    program(target, prelude + signature + " " + body + main, output, end)


braced_term(
    "d",
    "import std.stdio;\n\n",
    "int term(int index)",
    "int",
    "    writeln(term({}));",
    "void main() {\n",
    "}\n",
)
braced_term("groovy", "", "int term(int index)", "int", "println(term({}))")
braced_term("gml", "", "function term(index)", "var", "show_debug_message(term({}));")
braced_term(
    "objc",
    "#include <stdio.h>\n\n",
    "static int term(int index)",
    "int",
    r'    printf("%d\n", term({}));',
    "int main(void) {\n",
    "    return 0;\n}\n",
)

program(
    "nim",
    """
proc term(index: int): int =
  var remaining = index
  var older = 0
  var newer = 1
  while remaining > 1:
    older = older + newer
    newer = newer + older
    remaining = remaining - 2
  if remaining == 1:
    return newer
  return older

""",
    "echo term({})",
)

program(
    "pascal",
    """
program Main;

function Term(Index: Int64): Int64;
var
  Remaining, Older, Newer: Int64;
begin
  Remaining := Index;
  Older := 0;
  Newer := 1;
  while Remaining > 1 do
  begin
    Older := Older + Newer;
    Newer := Newer + Older;
    Remaining := Remaining - 2;
  end;
  if Remaining = 1 then
    Term := Newer
  else
    Term := Older;
end;

begin
""",
    "  WriteLn(Term({}));",
    "end.\n",
)

program(
    "fortran",
    """
program terms
    implicit none
""",
    "    print '(i0)', term({})",
    """contains
    integer function term(index)
        integer :: index, remaining, older, newer
        remaining = index
        older = 0
        newer = 1
        do while (remaining > 1)
            older = older + newer
            newer = newer + older
            remaining = remaining - 2
        end do
        if (remaining == 1) then
            older = newer
        end if
        term = older
    end function term
end program terms
""",
)

program(
    "ada",
    """
with Ada.Text_IO; use Ada.Text_IO;

procedure Main is
   package Number_IO is new Integer_IO (Long_Long_Integer);
   use Number_IO;

   function Term (Index : Long_Long_Integer) return Long_Long_Integer is
      Remaining : Long_Long_Integer := Index;
      Older : Long_Long_Integer := 0;
      Newer : Long_Long_Integer := 1;
   begin
      while Remaining > 1 loop
         Older := Older + Newer;
         Newer := Newer + Older;
         Remaining := Remaining - 2;
      end loop;
      if Remaining = 1 then
         return Newer;
      end if;
      return Older;
   end Term;
begin
""",
    "   Put (Term ({}), 0); New_Line;",
    "end Main;\n",
)

program(
    "vb",
    """
Module Program
    Function Term(index As Long) As Long
        Dim remaining As Long = index
        Dim older As Long = 0
        Dim newer As Long = 1
        While remaining > 1
            older = older + newer
            newer = newer + older
            remaining = remaining - 2
        End While
        If remaining = 1 Then
            Return newer
        End If
        Return older
    End Function

    Sub Main()
""",
    "        Console.WriteLine(Term({}))",
    "    End Sub\nEnd Module\n",
)

program(
    "matlab",
    r"""
1;

function report(index)
    remaining = index;
    older = 0;
    newer = 1;
    while remaining > 1
        older = older + newer;
        newer = newer + older;
        remaining = remaining - 2;
    end
    if remaining == 1
        older = newer;
    end
    fprintf('%d\n', older);
end

""",
    "report({});",
)

program(
    "zig",
    r"""
const std = @import("std");

var out: *std.Io.Writer = undefined;

fn term(index: i64) i64 {
    var remaining = index;
    var older: i64 = 0;
    var newer: i64 = 1;
    while (remaining > 1) {
        older = older + newer;
        newer = newer + older;
        remaining = remaining - 2;
    }
    if (remaining == 1) {
        return newer;
    }
    return older;
}

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};
""",
    r'    out.print("{{d}}\n", .{{term({})}}) catch {{}};',
    "}\n",
)

program(
    "lean",
    """
def term (index : Int) : Int := Id.run do
  let mut remaining : Int := index
  let mut older : Int := 0
  let mut newer : Int := 1
  while remaining > 1 do
    older := older + newer
    newer := newer + older
    remaining := remaining - 2
  if remaining == 1 then
    older := newer
  return older

def main : IO Unit := do
""",
    "  IO.println (term ({}))",
)

program(
    "rocq",
    """
From Stdlib Require Import ZArith.
Open Scope Z_scope.

#[bypass_check(guard)]
Fixpoint advance (remaining : Z) (older : Z) (newer : Z) {struct remaining} : Z :=
  if 1 <? remaining then advance (remaining - 2) (older + newer) (newer + (older + newer))
  else if remaining =? 1 then newer else older.

""",
    "Eval vm_compute in (advance {} 0 1 : Z).",
)

if sys.argv[1:] == ["--check"]:
    fixture_path = Path(__file__).resolve().parents[2] / "examples/rosetta/1022.json"
    with fixture_path.open(encoding="utf-8") as fixture:
        pinned = json.load(fixture)["sources"]
    for language, source in sources.items():
        if pinned.get(language) != source:
            sys.exit(f"Pinned Fibonacci {language} source differs from the fixture builder")
else:
    print(json.dumps(sources, indent=2, ensure_ascii=False))
