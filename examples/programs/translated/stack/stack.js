import { stackCreate, stackPush, stackPeek, stackPop, stackSize } from './common-library.mjs';

const stack = stackCreate();
stackPush(stack, 1);
stackPush(stack, 2);
console.log(stackPeek(stack));
console.log(stackPop(stack));
console.log(stackPop(stack));
console.log(stackSize(stack));
