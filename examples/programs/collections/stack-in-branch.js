import {
  stackCreate,
  stackPop,
  stackPush,
  stackSize,
} from '../../../common-library/common-library.mjs';

const stack = stackCreate();
if (stackSize(stack) === 0) {
  stackPush(stack, 'one');
}
console.log(stackPop(stack));
