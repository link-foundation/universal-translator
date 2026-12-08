"""Assemble independent factorial candidates with the same four inputs."""

import json
from pathlib import Path


CASES = (0, 1, 5, 10)
PROGRAMS = {}


def program(targets, body, output, ending=''):
    source = body.lstrip() + ''.join(output.format(value) + '\n' for value in CASES) + ending
    for target in targets.split(','):
        PROGRAMS[target] = source


program('bash', '''
#!/usr/bin/env bash

product_to() {
    local remaining=$1
    local product=1
    while (( remaining > 1 )); do
        product=$((product * remaining))
        remaining=$((remaining - 1))
    done
    echo "$product"
}

''', 'product_to {}')

program('csharp,csharp@5', '''
using System;

public static class Program
{
    static int ProductTo(int limit)
    {
        int product = 1;
        int factor = 2;
        while (factor <= limit)
        {
            product = product * factor;
            factor = factor + 1;
        }
        return product;
    }

    public static void Main(string[] args)
    {
''', '        Console.WriteLine(ProductTo({}));', '    }\n}\n')

program('d', '''
import std.stdio;

int productTo(int limit) {
    int product = 1;
    int factor = 2;
    while (factor <= limit) {
        product = product * factor;
        factor = factor + 1;
    }
    return product;
}

void main() {
''', '    writeln(productTo({}));', '}\n')

program('dart', '''
int productTo(int limit) {
  int product = 1;
  int factor = 2;
  while (factor <= limit) {
    product = product * factor;
    factor = factor + 1;
  }
  return product;
}

void main() {
''', '  print(productTo({}));', '}\n')

program('fortran', '''
program products
    implicit none
''', "    print '(i0)', product_to({})", '''contains
    integer function product_to(limit)
        integer :: limit, factor, total
        total = 1
        do factor = 2, limit
            total = total * factor
        end do
        product_to = total
    end function product_to
end program products
''')

program('gml', '''
function product_to(limit) {
    var product = 1;
    var factor = 2;
    while (factor <= limit) {
        product = product * factor;
        factor = factor + 1;
    }
    return product;
}

''', 'show_debug_message(product_to({}));')

program('groovy', '''
int productTo(int limit) {
    int product = 1
    int factor = 2
    while (factor <= limit) {
        product = product * factor
        factor = factor + 1
    }
    return product
}

''', 'println(productTo({}))')

program('javascript@es5', '''
function productTo(limit) {
  var product = 1;
  var factor = 2;
  while (factor <= limit) {
    product = product * factor;
    factor = factor + 1;
  }
  return product;
}

''', 'console.log(productTo({}));')

program('julia', '''
function product_to(limit)
    product = 1
    factor = 2
    while factor <= limit
        product = product * factor
        factor = factor + 1
    end
    return product
end

''', 'println(product_to({}))')

program('kotlin', '''
fun productTo(limit: Int): Int {
    var product = 1
    var factor = 2
    while (factor <= limit) {
        product = product * factor
        factor = factor + 1
    }
    return product
}

fun main() {
''', '    println(productTo({}))', '}\n')

program('matlab', r'''
1;

function report(limit)
    product = 1;
    factor = 2;
    while factor <= limit
        product = product * factor;
        factor = factor + 1;
    end
    fprintf('%d\n', product);
end

''', 'report({});')

program('nim', '''
proc productTo(limit: int): int =
  var product = 1
  var factor = 2
  while factor <= limit:
    product = product * factor
    factor = factor + 1
  return product

''', 'echo productTo({})')

program('pascal', '''
program Main;

function ProductTo(Limit: Int64): Int64;
var
  Factor, Product: Int64;
begin
  Product := 1;
  for Factor := 2 to Limit do
  begin
    Product := Product * Factor;
  end;
  ProductTo := Product;
end;

begin
''', '  WriteLn(ProductTo({}));', 'end.\n')

program('perl', r'''
use strict;
use warnings;

sub product_to {
    my ($limit) = @_;
    my $product = 1;
    my $factor = 2;
    while ($factor <= $limit) {
        $product = $product * $factor;
        $factor = $factor + 1;
    }
    return $product;
}

''', r'print product_to({}), "\n";')

program('php,php@5', r'''
<?php
function productTo($limit) {
    $product = 1;
    $factor = 2;
    while ($factor <= $limit) {
        $product = $product * $factor;
        $factor = $factor + 1;
    }
    return $product;
}

''', r'echo productTo({}) . "\n";')

program('r', r'''
product_to <- function(limit) {
    product <- 1
    factor <- 2
    while (factor <= limit) {
        product <- product * factor
        factor <- factor + 1
    }
    return(product)
}

''', r'cat(product_to({}), "\n", sep = "")')

program('scala,scala@2.9', '''
object Main {
    def productTo(limit: Int): Int = {
        var product = 1
        var factor = 2
        while (factor <= limit) {
            product = product * factor
            factor = factor + 1
        }
        return product
    }

    def main(args: Array[String]): Unit = {
''', '        println(productTo({}))', '    }\n}\n')

program('swift', '''
func productTo(_ limit: Int) -> Int {
    var product = 1
    var factor = 2
    while factor <= limit {
        product = product * factor
        factor = factor + 1
    }
    return product
}

''', 'print(productTo({}))')

program('vb', '''
Module Program
    Function ProductTo(limit As Long) As Long
        Dim product As Long = 1
        Dim factor As Long = 2
        While factor <= limit
            product = product * factor
            factor = factor + 1
        End While
        Return product
    End Function

    Sub Main()
''', '        Console.WriteLine(ProductTo({}))', '    End Sub\nEnd Module\n')

program('zig', r'''
const std = @import("std");

var out: *std.Io.Writer = undefined;

fn productTo(limit: i64) i64 {
    var product: i64 = 1;
    var factor: i64 = 2;
    while (factor <= limit) {
        product = product * factor;
        factor = factor + 1;
    }
    return product;
}

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};
''', r'    out.print("{{d}}\n", .{{productTo({})}}) catch {{}};', '}\n')

program('ada', '''
with Ada.Text_IO; use Ada.Text_IO;

procedure Main is
   package Number_IO is new Integer_IO (Long_Long_Integer);
   use Number_IO;

   function Product_To (Limit : Long_Long_Integer) return Long_Long_Integer is
      Product : Long_Long_Integer := 1;
   begin
      for Factor in 2 .. Limit loop
         Product := Product * Factor;
      end loop;
      return Product;
   end Product_To;
begin
''', '   Put (Product_To ({}), 0); New_Line;', 'end Main;\n')

program('objc', r'''
#include <stdio.h>

static int product_to(int limit) {
    int product = 1;
    for (int factor = 2; factor <= limit; factor++) {
        product = product * factor;
    }
    return product;
}

int main(void) {
''', r'    printf("%d\n", product_to({}));', '    return 0;\n}\n')

program('lean', '''
def productTo (limit : Int) : Int := Id.run do
  let mut product : Int := 1
  let mut factor : Int := 2
  while factor <= limit do
    product := product * factor
    factor := factor + 1
  return product

def main : IO Unit := do
''', '  IO.println (productTo ({}))')

program('rocq', '''
From Stdlib Require Import ZArith.
Open Scope Z_scope.

#[bypass_check(guard)]
Fixpoint product_to (limit : Z) {struct limit} : Z :=
  if limit <=? 1 then 1 else limit * product_to (limit - 1).

''', 'Eval vm_compute in (product_to ({}) : Z).')

root = Path(__file__).resolve().parents[3]
prior = json.loads((root / 'examples/rosetta/1331.json').read_text())['sources']
PROGRAMS['java@1.4'] = prior['java']
PROGRAMS['lua@5.1'] = prior['lua']
for edition in ('python@2', 'python@3.5', 'python@3.12', 'python@3.13'):
    PROGRAMS[edition] = prior['python']

print(json.dumps(PROGRAMS, indent=2, ensure_ascii=False))
