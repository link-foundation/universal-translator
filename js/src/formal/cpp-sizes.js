import { node, rewrite } from '../meta/tree.js';

// std::string stores char elements. Their size is one on every C++ ABI.
export function lowerCppSizes(program, to) {
  if (to === 'cpp' || !program.imports?.includes('#include <string>')) {
    return program;
  }
  const imported = program.imports.includes('using std::string');
  return rewrite(program, (item) => {
    if (item.kind === 'SizeOf' && item.operand.kind === 'Name') {
      const { name } = item.operand;
      if (
        name === 'std::string::value_type' ||
        (imported && name === 'string::value_type')
      ) {
        return node('Number', { type: 'integer', value: 1 });
      }
    }
    return item;
  });
}
