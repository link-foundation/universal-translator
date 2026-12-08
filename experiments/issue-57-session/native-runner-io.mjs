import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';

const programs = {
  bash: `
cat input.txt > output.txt
IFS= read -r line
printf '%s|%s\\n' "$line" "$1"
`,
  php: `<?php
copy("input.txt", "output.txt");
echo rtrim(fgets(STDIN), "\\n") . "|" . $argv[1] . "\\n";
`,
  java: `
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Scanner;
public class Main {
  public static void main(String[] args) throws Exception {
    Files.copy(Path.of("input.txt"), Path.of("output.txt"));
    System.out.println(new Scanner(System.in).nextLine() + "|" + args[0]);
  }
}
`,
  c: `
#include <stdio.h>
#include <string.h>
int main(int argc, char **argv) {
    if (argc != 2) return 1;
    FILE *source = fopen("input.txt", "r"), *target = fopen("output.txt", "w");
    if (!source || !target) return 1;
    for (int c; (c = fgetc(source)) != EOF; ) fputc(c, target);
    fclose(source);
    fclose(target);
    char line[64];
    if (!fgets(line, sizeof(line), stdin)) return 1;
    line[strcspn(line, "\\n")] = '\\0';
    printf("%s|%s\\n", line, argv[1]);
}
`,
  cpp: `
#include <fstream>
#include <iostream>
#include <string>
int main(int argc, char **argv) {
    if (argc != 2) return 1;
    std::ifstream source("input.txt");
    std::ofstream target("output.txt");
    if (!source || !target) return 1;
    target << source.rdbuf();
    std::string line;
    std::getline(std::cin, line);
    std::cout << line << "|" << argv[1] << "\\n";
}
`,
  go: `
package main
import ("bufio"; "fmt"; "os")
func main() {
    data, err := os.ReadFile("input.txt")
    if err != nil { panic(err) }
    if err := os.WriteFile("output.txt", data, 0600); err != nil { panic(err) }
    line := bufio.NewScanner(os.Stdin)
    if !line.Scan() { panic("stdin was empty") }
    fmt.Printf("%s|%s\\n", line.Text(), os.Args[1])
}
`,
  perl: `
use File::Copy qw(copy);
copy("input.txt", "output.txt") or die $!;
chomp(my $line = <STDIN>);
print "$line|$ARGV[0]\\n";
`,
  r: `
stopifnot(file.copy("input.txt", "output.txt"))
line <- readLines(file("stdin"), n = 1L)
cat(line, "|", commandArgs(trailingOnly = TRUE)[1], "\\n", sep = "")
`,
  fortran: `
program main
    character(len=64) :: argument, line
    integer :: source, output
    open(newunit=source, file="input.txt", status="old", action="read")
    open(newunit=output, file="output.txt", status="new", action="write", access="stream", form="unformatted")
    read(source, "(A)") line
    write(output) trim(line)
    close(source)
    close(output)
    read(*, "(A)") line
    call get_command_argument(1, argument)
    print "(A)", trim(line) // "|" // trim(argument)
end program main
`,
  swift: `
import Foundation
try FileManager.default.copyItem(atPath: "input.txt", toPath: "output.txt")
print((readLine() ?? "") + "|" + CommandLine.arguments[1])
`,
  kotlin: `
import java.io.File

fun main(args: Array<String>) {
    File("input.txt").copyTo(File("output.txt"))
    println(readLine() + "|" + args[0])
}
`,
};

const targets =
  process.argv.length > 2 ? process.argv.slice(2) : Object.keys(programs);
for (const target of targets) {
  assert.ok(programs[target], `Unknown target ${target}`);
  const arg = target === 'go' ? 'two words.go' : 'two words';
  const observed = observeProgram(programs[target], target, {
    input: 'stdin\n',
    args: [arg],
    files: { 'input.txt': 'fixture contents' },
    written: ['output.txt'],
  });
  assert.deepEqual(observed, {
    stdout: `stdin|${arg}\n`,
    files: [['output.txt', Buffer.from('fixture contents')]],
  });
  console.log(`Verified ${target} with stdin, arguments and fixture files`);
}
