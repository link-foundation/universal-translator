import { createTranslator } from '../../js/src/index.js';
const t = createTranslator();
const def = 'function reset(items) { items[0] = 0; }';
for (const suffix of [
  'function relay(batch) { reset(batch); } function forward(values) { relay(values); }',
  'const numbers = [5, 6]; reset(numbers); reset([8]); console.log(numbers[0]);',
  'const numbers = [5, 6]; const alias = numbers; reset(alias); console.log(numbers[0]);',
]) {
  const source = `${def} ${suffix}`;
  console.log(source);
  for (const mode of ['same-effect', 'context-dependent']) {
    const meta = t.toMeta(source, 'javascript');
    console.log(
      mode,
      JSON.stringify(
        meta.functions.map((f) => [
          f.name,
          f.parameters.map((p) => [p.type, p.passing]),
        ])
      )
    );
    const rust = t.translateFragment(source, 'javascript', 'rust', { mode });
    console.log(rust);
    console.log('readback', t.translateFragment(rust, 'rust', 'javascript'));
  }
}
