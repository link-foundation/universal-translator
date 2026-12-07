import 'dart:io';

void main() {
  for (int length = 1; length <= 5; length++) {
    for (int position = 1; position <= length; position++) {
      stdout.write('*');
    }
    stdout.writeln('');
  }
}
