import std.stdio;
import common_library;

void main() {
    auto queue = queueCreate();
    queueEnqueue(queue, 1);
    queueEnqueue(queue, 2);
    writeln(queuePeek(queue));
    writeln(queueDequeue(queue));
    writeln(queueDequeue(queue));
    writeln(queueSize(queue));
}
