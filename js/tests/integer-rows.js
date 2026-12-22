import { tasks } from '../../examples/rosetta/integer-search/tasks.mjs';
export function exampleRows(id) {
  return tasks.find(({ pageid }) => pageid === id).expected;
}
