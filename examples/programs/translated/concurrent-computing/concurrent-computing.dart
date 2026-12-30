import 'common_library.dart';

int count() {
    return 6 * 7;
}

int double() {
    return 2 * 11;
}

UtThreadHandle startCount() {
    return threadStart(count);
}

Future<int> collect(UtThreadHandle worker) async {
    return await threadJoin(worker);
}

Future<void> main() async {
    final first = startCount();
    final second = threadStart(double);
    print(await collect(first));
    print(await threadJoin(second));
}
