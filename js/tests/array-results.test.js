import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { sameMeaning } from '../src/meta/tree.js';
import {
  checkEquivalence,
  createTranslator,
  formatMeta,
  translate,
} from '../src/index.js';
import { machineTargetIds } from '../src/formal/machine.js';
const translator = createTranslator();

it('lowers bounded append loops to verified fixed integer storage', () => {
  const source =
    'function build() { const a = [1, 1]; for (let i = 1; i < 5; i++) { a.push(a[i - 1] + a[i]); a.push(a[i]); } return a.length; } console.log(build());';
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'c',
  });
  for (const to of [
    'java',
    'csharp',
    'csharp@5',
    'kotlin',
    'scala',
    'scala@2.9',
    'd',
    'dart',
    'groovy',
    ...machineTargetIds,
  ]) {
    const checked = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    assert.ok(checked.equivalent, to);
    const dynamic = source.replace('a[i - 1]', 'a.length');
    if (to === 'd') {
      const slice = checkEquivalence(translator, {
        source: dynamic,
        from: 'javascript',
        to,
      });
      assert.match(
        slice.translation,
        /a ~= \[cast\(long\) a\.length \+ a\[i\]\]/u
      );
      assert.ok(slice.equivalent);
    } else if (to === 'dart') {
      const list = checkEquivalence(translator, {
        source: dynamic,
        from: 'javascript',
        to,
      });
      assert.ok(list.translation.includes('a.add(a.length + a[i])'));
      assert.ok(list.equivalent);
    } else if (machineTargetIds.includes(to)) {
      const buffer = checkEquivalence(translator, {
        source: dynamic,
        from: 'javascript',
        to,
      });
      assert.ok(buffer.equivalent, to);
    } else {
      assert.throws(
        () => translator.translate(dynamic, 'javascript', to),
        /array-growth/u
      );
    }
  }
  assert.match(result.translation, /long long a\[10LL\]/u);
  assert.ok(result.equivalent);
  for (const edit of [
    result.translation.replace('a[10LL]', 'a[11LL]'),
    result.translation.replace('ut_used_a = 2', 'ut_used_a = 3'),
    result.translation.replace('return ', 'ut_used_a = 2; return '),
  ]) {
    assert.notEqual(edit, result.translation);
    assert.ok(
      !formatMeta(translator.toMeta(edit, 'c')).includes('array-append')
    );
    assert.ok(
      !checkEquivalence(translator, {
        source,
        from: 'javascript',
        to: 'c',
        translation: edit,
      }).equivalent
    );
  }
  for (const unsafe of [
    source.replace('i < 5', 'i < 500000'),
    source.replace('a[i - 1]', 'a[i + 1]'),
    source.replace('a[i - 1]', 'a.length'),
    source.replace('const a', 'let ut_used_a = 3; const a'),
  ]) {
    assert.throws(
      () => translator.translate(unsafe, 'javascript', 'c'),
      /array-growth/u
    );
  }
});

it('allocates returned integer arrays in the consuming C caller', () => {
  const source =
    'function bins(a) { const result = new Array(a.length + 1).fill(0); for (let i = 0; i < a.length; i++) { result[i + 1] = a[i] + 1; } return result; } function last(a) { return a[a.length - 1]; } function run(data) { return last(bins(data)); } console.log(run([1, 2])); console.log(run([]));';
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'c',
  });
  assert.match(result.translation, /void bins\(int a\[\].*int result\[\]/u);
  assert.match(result.translation, /ut_heap_i32\(ut_out_bins,/u);
  assert.ok(result.equivalent);
  const changed = result.translation.replace(
    'return last(ut_out_bins',
    'return last(data'
  );
  assert.notEqual(changed, result.translation);
  assert.throws(() => translator.toMeta(changed, 'c'), /array length/u);
  for (const unsafe of [
    source.replace(
      'return result;',
      'if (a.length > 2) {return a;} return result;'
    ),
    source.replace('last(bins(data))', 'last(bins([1]))'),
  ]) {
    assert.throws(
      () => translator.translate(unsafe, 'javascript', 'c'),
      /array length|array result/u
    );
  }
});

it('finishes reading a fresh local array before replacing its contents in C', () => {
  const source =
    'function flip(a) { const n = a.length; const out = new Array(n).fill(0); for(let j=0;j<n;j++){out[j]=a[n-1-j];} return out; } function run(n) { let data = new Array(n).fill(0); data[0] = 4; let i=0; while(i<3){data=flip(data);i++;} return data[n-1]; } console.log(run(2));';
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'c',
  });
  assert.match(result.translation, /void flip\(int a\[\]/u);
  assert.match(result.translation, /a\[ut_copy_flip\] = out\[ut_copy_flip\]/u);
  assert.ok(result.equivalent);
  const tampered = result.translation.replace(
    '= out[ut_copy_flip]',
    '= out[0]'
  );
  assert.notEqual(result.translation, tampered);
  assert.equal(
    checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'c',
      translation: tampered,
    }).equivalent,
    false
  );
  for (const unsafe of [
    source.replace('new Array(n)', 'new Array(n + 1)'),
    source
      .replace('data[0] = 4;', 'const saved = data; data[0] = 4;')
      .replace('return data[n-1];', 'return saved[0];'),
    source.replace('return out;', 'if(n>5){return a;}return out;'),
  ]) {
    assert.throws(
      () => translator.translate(unsafe, 'javascript', 'c'),
      /array length|array result|array type/u
    );
  }
});

it('carries a borrowed C array length across repeated in-place returns', () => {
  const source =
    'function shift(a, d) { for (let i=0; i<a.length; i++) { a[i]=a[i]+d; } return a; } function run(data, n) { let values = data; if(n>0){ values=shift(values,n); } values=shift(values,1); return values[0]+values.length; } console.log(run([4,5], 2));';
  for (const input of [source, source.replace('[4,5]', '[4000000000,5]')]) {
    const { translation, equivalent } = checkEquivalence(translator, {
      source: input,
      from: 'javascript',
      to: 'c',
    });
    const type = input === source ? 'int' : 'long long';
    assert.ok(translation.includes(`${type}* shift(`), translation);
    assert.ok(translation.includes(`${type}* values = data;`), translation);
    assert.match(translation, /shift\(values, ut_count\d*,/u);
    assert.ok(equivalent);
    for (const edit of [
      translation.replace('return a;', 'return values;'),
      translation.replace(/shift\(values, ut_count\d*,/u, 'shift(values, 0,'),
      translation.replace('= shift(values,', '= shift(data,'),
    ]) {
      assert.notEqual(edit, translation);
      assert.throws(() => translator.toMeta(edit, 'c'), /array length/u);
    }
  }
  assert.throws(
    () =>
      translator.translate(
        source.replace('return a;', 'if(d>4){return [0];} return a;'),
        'javascript',
        'c'
      ),
    /array length|array result/u
  );
});

it('retains empty C arguments even when no length is read', () => {
  const source =
    'function pick(items, fallback) { if (fallback > 0) { return fallback; } return items[0]; } console.log(pick([], 1)); console.log(pick([0], 0));';
  const written = translate(source, 'javascript', 'c');
  assert.ok(written.includes('pick((int[]){0}, 0, 1)'), written);
  assert.ok(written.includes('pick((int[]){0}, 1, 0)'), written);
  assert.ok(
    sameMeaning(
      translator.toMeta(source, 'javascript'),
      translator.toMeta(written, 'c')
    )
  );
});

it('reserves exactly the slots needed for consecutive integer appends', () => {
  const source =
    'const cells = [5]; const a = []; a.push(cells[0]); a.push(42); console.log(a.length);';
  for (const to of [
    'c',
    'java',
    'csharp',
    'kotlin',
    'scala',
    'd',
    'dart',
    'groovy',
    ...machineTargetIds,
  ]) {
    for (const input of [
      source,
      source.replace('[]; a.push(cells[0]);', '[cells[0]];'),
    ]) {
      const result = checkEquivalence(translator, {
        source: input,
        from: 'javascript',
        to,
      });
      assert.ok(result.equivalent, to);
    }
  }
  const output = translate(source, 'javascript', 'c');
  assert.match(output, /int a\[2\]/u);
  for (const edit of [
    output.replace('a[2]', 'a[3]'),
    output.replace('ut_used_a += 1', 'ut_used_a += 2'),
    output.replace('printf(', 'ut_used_a = 0; printf('),
  ]) {
    assert.notEqual(edit, output);
    assert.ok(
      !formatMeta(translator.toMeta(edit, 'c')).includes('array-append')
    );
    assert.ok(
      !checkEquivalence(translator, {
        source,
        from: 'javascript',
        to: 'c',
        translation: edit,
      }).equivalent
    );
  }
  for (const unsafe of ['a[0]', 'a.length', '1.5']) {
    assert.throws(
      () =>
        translator.translate(source.replace('42', unsafe), 'javascript', 'c'),
      /array-growth/u
    );
  }
});

it('owns C array results and checks the length of file arguments', () => {
  const alias =
    'function pair(n) { return [n, n + 1]; } function run(n) { let a = pair(n); const saved = a; a = pair(n + 1); return saved[1]; } console.log(run(3));';
  assert.throws(
    () => translator.translate(alias, 'javascript', 'c'),
    /array result replacement/u
  );
  for (const [source, expected, invalid] of [
    [
      'function pair(n) { return [n, n + 1]; } function run(n) { let a = pair(n); a = pair(2); a = pair(3); return a[1]; } console.log(run(3));',
      'ut_heap_replace(a, pair(2))',
      'a = pair(2)',
    ],
    [
      'function pair(n) { return [n, n + 1]; } function run(n) { let a = [n]; a = pair(a[0]); return a.length; } console.log(run(3));',
      'ut_heap_replace(a, pair(a[0]))',
      'ut_heap_replace(b, pair(a[0]))',
    ],
    [
      'function pair(n) { return [n, n + 1]; } function run(n) { let a = pair(n); a = pair(n + 1); return a[1]; } console.log(run(3));',
      'ut_heap_replace(a, pair(n + 1))',
      'ut_heap_replace(a, other(n + 1))',
    ],
    [
      'function next(data) { return [data[0] + 1]; } function run(seed) { let a = seed; a = next(a); return a[0] + a.length; } console.log(run([2, 4]));',
      'ut_heap_borrow(a, seed, ut_count2)',
      'ut_heap_borrow(a, seed, ut_count)',
    ],
    [
      'function next(data) { return [data[0] + 1]; } function run(seed) { let a = seed; a = next(a); return a[0] + a.length; } console.log(run([2, 4]));',
      'ut_heap_replace(a, next(a, ut_heap_size(a)))',
      'ut_heap_replace(a, next(a, 2))',
    ],
    [
      'function pair(n) { return [n, n + 1]; } const a = pair(3); console.log(a[0]);',
      'ut_heap_take(a, pair(3))',
      'ut_heap_take(a, other(3))',
    ],
    [
      'function make(n) { const data = new Array(n).fill(0); return data; } const a = make(3); console.log(a.length);',
      'ut_heap_from_heap(data)',
      'ut_heap_from_array(data)',
    ],
    [
      'function make(n) { const data = new Array(0).fill(0); return data; } const a = make(3); console.log(a.length);',
      'ut_heap_i32(data, 0, ut_empty_array)',
      'ut_heap_i32(data, 1, 0)',
    ],
    [
      'function make(n) { const data = new Array(3).fill(0); return data; } const a = make(3); console.log(a.length);',
      'ut_heap_from_array(data)',
      'ut_heap_from_heap(data)',
    ],
    [
      'import {readFileBytes} from "./common-library.mjs";\nfunction count(bytes) { return bytes.length; } const data = readFileBytes("in"); console.log(count(data));',
      'count(data, ut_file_length(data))',
      'count(data, ut_file_length(other))',
    ],
    [
      'import {writeFileBytes} from "./common-library.mjs";\nfunction make(n) { const data = new Array(n).fill(1); return data; } const a = make(0); writeFileBytes("out", a);',
      'ut_heap_write("out", a)',
      'ut_heap_write("out", data)',
    ],
  ]) {
    const written = translate(source, 'javascript', 'c');
    assert.ok(written.includes(expected), written);
    if (expected.startsWith('ut_heap_replace(')) {
      assert.ok(written.includes('ut_heap_element *ut_heap_adopt'));
    }
    assert.ok(
      sameMeaning(
        translator.toMeta(source, 'javascript'),
        translator.toMeta(written, 'c')
      ),
      written
    );
    assert.throws(
      () => translator.toMeta(written.replace(expected, invalid), 'c'),
      /Invalid C array/u
    );
  }
});
