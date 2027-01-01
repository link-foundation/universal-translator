import { createTranslator, formatMeta } from '../../js/src/index.js';
const t = createTranslator();
for (const [from, source] of [
  [
    'javascript',
    'function inc(a) {\n  if (a > 0) {\n    // condition\n    return a + 1;\n  }\n  return a;\n}\nconsole.log(inc(3));',
  ],
  [
    'javascript',
    'function inc(a) {\n  return a + a + a  + a;\n}\nconsole.log(inc(3));',
  ],
  [
    'python',
    'def inc(a):\n    if a > 0:\n        # condition\n        return a + 1\n    return a\nprint(inc(3))',
  ],
  [
    'c',
    '#include <stdio.h>\nint main() {\n    // inside\n    printf("%d\\n", 1);\n    return 0;\n}\n',
  ],
  ['javascript', 'const v = 1;\n// next\nconsole.log(v);\n'],
]) {
  const meta = t.toMeta(source, from);
  console.log(from);
  console.log(formatMeta(meta, { layout: true }));
}
