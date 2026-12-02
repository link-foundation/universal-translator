import {
  mapCreate,
  mapGet,
  mapKeys,
  mapSet,
} from '../../../common-library/common-library.mjs';

const colors = mapCreate();
mapSet(colors, 'red', 3);
mapSet(colors, 'blue', 2);
mapSet(colors, 'amber', 1);
const keys = mapKeys(colors);
for (const key of keys) {
  console.log(key, mapGet(colors, key));
}
