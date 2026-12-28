import { translationOnly } from './translation-only.js';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { itUnless } from './helpers/skip.js';
import { expect, it } from 'test-anywhere';
import { createTranslator, checkEquivalence } from '../src/index.js';
import { readNullableProjection } from '../src/meta/nullable-selection.js';

const translator = createTranslator();
const cases = [
  ['sql', 'SELECT title FROM record_books;'],
  ['csharp', 'from entry in books select entry.title;'],
];
for (const to of ['fortran', 'lean']) {
  for (const [from, source] of cases) {
    it(`${to} preserves the ${from} table, nullable key and evaluation mode`, () => {
      const options = { source, from, to };
      const { translation, equivalent } = checkEquivalence(translator, options);
      expect(equivalent).toBe(true);
      expect(readNullableProjection(translation, to).eager).toBe(
        from === 'sql'
      );
      expect(
        checkEquivalence(translator, {
          ...options,
          translation: translation.replace('title', 'author'),
        }).equivalent
      ).toBe(false);
      expect(
        readNullableProjection(translation.replace('record_', 'unbound_'), to)
      ).toBe(undefined);
    });
  }
}
const host = `
module data_source
  use ut_projection
  implicit none
  integer :: reads = 0, values(3) = [1,2,3]
contains
  subroutine field(index, key, item)
    integer, intent(in) :: index
    character(*), intent(in) :: key
    type(cell), intent(out) :: item
    reads = reads + 1
    if (key /= 'title') error stop 1
    if (index /= 2) allocate(item%value, source=values(index))
  end subroutine

  subroutine check(item, expected)
    type(cell), intent(in) :: item
    integer, intent(in) :: expected
    if (.not. allocated(item%value)) error stop 2
    select type (n => item%value)
    type is (integer)
      if (n /= expected) error stop 3
    class default
      error stop 4
    end select
  end subroutine
end module
program test
  use data_source
  implicit none
`;
const snapshot = `
  type(cell) :: items(3)
  items = project(field, 3)
  if (reads /= 3) error stop 5
  values(1) = 42
  call check(items(1), 1)
  if (allocated(items(2)%value)) error stop 6
  call check(items(3), 3)
`;
const deferred = `
  type(cursor) :: view
  type(cell) :: item
  view = project(field, 3)
  if (reads /= 0) error stop 7
  values(1) = 42
  if (.not. next(view,item)) error stop 8
  call check(item, 42)
  if (reads /= 1) error stop 9
  if (.not. next(view,item)) error stop 10
  if (allocated(item%value)) error stop 11
  values(3) = 99
  if (.not. next(view,item)) error stop 12
  call check(item, 99)
  if (next(view,item)) error stop 13
  if (reads /= 3) error stop 14
`;

const native = itUnless(
  (translationOnly && 'translation only') ||
    (spawnSync('gfortran', ['--version']).status !== 0 && 'requires gfortran')
);
for (const [from, source] of cases) {
  native(`Fortran runs the ${from} projection across null cells`, () => {
    const cwd = mkdtempSync(join(tmpdir(), 'ut-fortran-query-'));
    try {
      const program = join(cwd, 'projection');
      const code = translator.translate(source, from, 'fortran');
      const input = `${code}${host}${from === 'sql' ? snapshot : deferred}end program\n`;
      execFileSync(
        'gfortran',
        [
          '-std=f2018',
          '-Wall',
          '-Werror',
          '-ffree-form',
          '-fcheck=all',
          '-x',
          'f95',
          '-',
          '-o',
          program,
        ],
        { cwd, input }
      );
      execFileSync(program, [], { cwd });
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });
}
