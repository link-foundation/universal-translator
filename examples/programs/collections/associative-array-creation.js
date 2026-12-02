import {
  mapCreate,
  mapGet,
  mapSet,
  mapSize,
} from '../../../common-library/common-library.mjs';

const colors = mapCreate();
mapSet(colors, 'blue', 2);
mapSet(colors, 'red', 1);
mapSet(colors, 'blue', 3);
console.log(mapSize(colors));
console.log(mapGet(colors, 'blue'));
