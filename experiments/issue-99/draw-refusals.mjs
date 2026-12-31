import { createTranslator } from '../../js/src/index.js';
const t = createTranslator();
const source = 'if (Math.floor(Math.random() * 2) === 1) { console.log(1); }';
const llvm = t.translate(source, 'javascript', 'llvm');
console.log(llvm);
const branch = llvm.split('\n').find((line) => line.includes('br i1 '));
for (const extra of [branch, '  call i64 @ut_host_random_below(i64 2)']) {
  try {
    t.toMeta(llvm.replace(branch, `${extra}\n${branch}`), 'llvm');
  } catch (error) {
    console.log(error.message);
  }
}
