// Verify function-body statements separately from the program's exit status.
import { createTranslator } from '../../js/src/index.js';
import { profileIds } from '../../scripts/parity/profiles.mjs';
const translator = createTranslator();
const requested = process.argv.slice(2);
const targets = requested.length
  ? requested
  : profileIds(translator.languages());
for (const to of targets) {
  for (const input of ['return 42;', 'if (x < 2) { return x; }', 'return;']) {
    let output;
    try {
      output = translator.translateFragment(input, 'javascript', to);
      const back = translator.translateFragment(output, to, 'javascript');
      if (
        back !== translator.translateFragment(input, 'javascript', 'javascript')
      ) {
        throw new Error(`read back as ${back.trim()}`);
      }
      console.log('ok', to, input, JSON.stringify(output.trim()));
    } catch (error) {
      process.exitCode = 1;
      console.error(
        'failed',
        to,
        input,
        JSON.stringify(output?.trim()),
        error.message.split('\n')[0]
      );
    }
  }
}
