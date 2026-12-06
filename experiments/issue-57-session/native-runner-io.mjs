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
