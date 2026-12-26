import { createTranslator, checkEquivalence } from '../../js/src/index.js';
const t = createTranslator();
const profiles = [...t.languages(), ...t.naturalLanguages()].flatMap(
  ({ id, versions = [] }) => [
    id,
    ...versions.map(({ version }) => `${id}@${version}`),
  ]
);
for (const source of [
  'let Δ = 1; Δ++; console.log(Δ);',
  'let Δ = 1; let δ = 7; Δ++; console.log(Δ); console.log(δ);',
  'let Δ = 1; let δ = 7; console.log(Δ); console.log(δ);',
]) {
  console.log(source);
  for (const to of profiles) {
    try {
      const r = checkEquivalence(t, { source, from: 'javascript', to });
      if (!r.equivalent) {
        console.log(to, JSON.stringify(r.differences[0]).slice(0, 120));
      }
    } catch (e) {
      console.log(to, e.message.slice(0, 100));
    }
  }
}
