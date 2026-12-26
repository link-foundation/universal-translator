import std.stdio;
import common_library;

void main() {
    auto stack = stackCreate();
    stackPush(stack, 1);
    stackPush(stack, 2);
    writeln(stackPeek(stack));
    writeln(stackPop(stack));
    writeln(stackPop(stack));
    writeln(stackSize(stack));
}
