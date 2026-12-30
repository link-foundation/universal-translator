import 'common_library.dart';

void main() {
    final queue = queueCreate();
    queueEnqueue(queue, 1);
    queueEnqueue(queue, 2);
    print(queuePeek(queue));
    print(queueDequeue(queue));
    print(queueDequeue(queue));
    print(queueSize(queue));
}
