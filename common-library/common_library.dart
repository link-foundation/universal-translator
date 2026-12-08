// Standard-output and binary file operations of the common library for Dart.
import 'dart:io';

void printLine(String text) => stdout.write('$text\n');

void writeText(String text) => stdout.write(text);

void writeInteger(int integer) => stdout.write(integer);

void endLine() => stdout.write('\n');

List<int> readFileBytes(String path) =>
    List<int>.of(File(path).readAsBytesSync());

void writeFileBytes(String path, List<int> contents) {
  for (final value in contents) {
    if (value < 0 || value > 255) {
      throw RangeError.range(value, 0, 255, 'byte');
    }
  }
  File(path).writeAsBytesSync(contents);
}
