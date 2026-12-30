import std.stdio;
import common_library;

long count() {
    return 6 * 7;
}

long double_() {
    return 2 * 11;
}

UtThreadHandle startCount() {
    return threadStart(delegate () { return .count(); });
}

long collect(UtThreadHandle worker) {
    return threadJoin(worker);
}

void main() {
    UtThreadHandle first = startCount();
    UtThreadHandle second = threadStart(delegate () { return .double_(); });
    writeln(collect(first));
    writeln(threadJoin(second));
}
