import {
  mapCreate,
  mapHas,
  mapSize,
  queueCreate,
  queueSize,
  stackCreate,
  stackSize,
} from '../../../common-library/common-library.mjs';

const colors = mapCreate();
const queue = queueCreate();
const stack = stackCreate();
if (!mapHas(colors, 'blue')) {
  console.log(mapSize(colors), queueSize(queue), stackSize(stack));
}
