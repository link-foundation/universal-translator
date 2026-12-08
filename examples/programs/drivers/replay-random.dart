import 'dart:io';

int Function(int) loadRandomReplay() {
  final bound = int.parse(Platform.environment['UT_NATIVE_RANDOM_BOUND']!);
  final values = Platform.environment['UT_NATIVE_RANDOM_VALUES']!
      .split(',')
      .map(int.parse)
      .toList();
  final progress = File(Platform.environment['UT_NATIVE_RANDOM_PROGRESS']!);
  var cursor = 0;
  void record(String event) {
    progress.writeAsStringSync(event, mode: FileMode.append, flush: true);
  }

  return (int limit) {
    if (limit != bound) {
      record('B');
      throw StateError('random draw bound differs from fixture');
    }
    if (cursor >= values.length) {
      record('E');
      throw StateError('random draw after fixture exhaustion');
    }
    record('+');
    return values[cursor++];
  };
}
