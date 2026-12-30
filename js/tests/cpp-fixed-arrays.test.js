import { readFileSync } from 'node:fs';
import { expect, it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();
const source = `#include <array>
#include <iostream>
#include <string>
int main() {
    std::array<std::array<int, 4>, 3> cells = {{{8, 2}, {4}}};
    const std::array<std::string, 2> names {"one"};
    std::cout << cells.size() << " " << cells.at(0)[1] << " " << cells.at(2).at(3) << std::endl;
    std::cout << names[0] << "[" << names.at(1) << "]" << std::endl;
}`;

it('retains extents and default initialization for nested array projections', () => {
  for (const to of ['javascript', 'python', 'rust', 'wat']) {
    const result = checkEquivalence(translator, { source, from: 'cpp', to });
    expect(result.differences).toEqual([]);
    if (to === 'python') {
      expect(result.translation).toContain('one[]');
      const wrong = result.translation.replace('one[]', 'two[]');
      expect(
        checkEquivalence(translator, {
          source,
          from: 'cpp',
          to,
          translation: wrong,
        }).equivalent
      ).toBe(false);
    }
  }
  expect(translator.translate(source, 'cpp', 'cpp')).toContain(
    'cells.at(0)[1]'
  );
});

it('retains C++ arrays when a projection could discard effects or a bounds check', () => {
  for (const changed of [
    source.replace('8, 2', 'side_effect(), 2'),
    source.replace('at(0)', 'at(3)'),
    source.replace('cells.at(2)', 'cells[i]'),
    source.replace('int, 4', 'int, 1'),
    source.replace('std::cout', 'cells[0][0] = 4; std::cout'),
    source.replace('std::cout', 'update(cells); std::cout'),
    source.replace('int, 4', 'unsigned, 4'),
    source.replace('"one"', '"one\\0hidden"'),
  ]) {
    expect(() => translator.translate(changed, 'cpp', 'python')).toThrow();
  }
});

it('preserves one line assembled by successive stream insertions', () => {
  const split = readFileSync(
    'examples/programs/library/cpp-fixed-array.cpp',
    'utf8'
  );
  for (const to of ['bash', 'gml', 'wat', 'llvm', 'nasm']) {
    const result = checkEquivalence(translator, {
      source: split,
      from: 'cpp',
      to,
    });
    expect(result.differences).toEqual([]);
    if (to === 'bash') {
      expect(result.translation).toContain(
        '$((3)) apple[] $((2)) $((3)) $((0))'
      );
    }
  }
});
