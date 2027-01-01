import {
  checkEquivalence,
  createTranslator,
  formatMeta,
} from '../../js/src/index.js';
const translator = createTranslator();
const source =
  'function build() { const a = [1, 1]; for (let i = 1; i < 5; i++) { a.push(a[i - 1] + a[i]); a.push(a[i]); } return a.length; } console.log(build());';
for (const to of ['java', 'java@1.4', 'java@5', 'kotlin']) {
  const { equivalent, differences, translation } = checkEquivalence(
    translator,
    { source, from: 'javascript', to }
  );
  console.log(to, equivalent, JSON.stringify(differences.slice(0, 4)));
  if (!equivalent) {
    console.log(translation);
    console.log(formatMeta(translator.toMeta(translation, to)));
    process.exitCode = 1;
  }
}
