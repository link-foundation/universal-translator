import 'common_library.dart';

void main() {
    final stack = stackCreate();
    stackPush(stack, 1);
    stackPush(stack, 2);
    print(stackPeek(stack));
    print(stackPop(stack));
    print(stackPop(stack));
    print(stackSize(stack));
}
