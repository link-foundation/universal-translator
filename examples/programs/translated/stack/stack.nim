import common_library

let stack = stackCreate()
stackPush(stack, 1)
stackPush(stack, 2)
echo stackPeek(stack)
echo stackPop(stack)
echo stackPop(stack)
echo stackSize(stack)
