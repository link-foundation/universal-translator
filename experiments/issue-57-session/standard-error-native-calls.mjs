import { createTranslator, formatMeta } from '../../js/src/index.js';

const programs = {
  c: '#include <stdio.h>\nint main(void) { fputs("error\\n", stderr); }',
  objc: '#import <stdio.h>\nint main(void) { fputs("error\\n", stderr); return 0; }',
  cpp: '#include <iostream>\nint main() { std::cerr << "error\\n"; }',
  go: 'package main\nimport "fmt"\nimport "os"\nfunc main() { fmt.Fprintln(os.Stderr, "error") }',
  julia: 'println(stderr, "error")',
  lua: 'io.stderr.write(io.stderr, "error\\n")',
  php: '<?php\nfwrite(STDERR, "error\\n");',
  ruby: 'STDERR.write("error\\n")',
};

const translator = createTranslator();
for (const [language, program] of Object.entries(programs)) {
  console.log(`[${language}]`);
  try {
    console.log(formatMeta(translator.toMeta(`${program}\n`, language)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
