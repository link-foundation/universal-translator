import {
  queueCreate,
  queueDequeue,
  queueEnqueue,
  queuePeek,
  queueSize,
} from '../../../common-library/common-library.mjs';

const queue = queueCreate();
queueEnqueue(queue, 1);
queueEnqueue(queue, 2);
console.log(queuePeek(queue));
console.log(queueDequeue(queue));
console.log(queueDequeue(queue));
console.log(queueSize(queue));
