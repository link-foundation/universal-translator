// Bundle just the WAT assembler to reproduce AssemblyScript/wabt.js#49.
// Run after npm ci --prefix examples/universal-app.
import { build } from '../examples/universal-app/node_modules/vite/dist/node/index.js';
import { fileURLToPath } from 'node:url';
import { browserWabt } from '../examples/universal-app/vite.config.js';

const root = fileURLToPath(
  new URL('../examples/universal-app/', import.meta.url)
);
for (const plugins of [[], [browserWabt()]]) {
  console.log(plugins.length ? 'Worker with browserWabt' : 'Unmodified WABT');
  await build({
    root,
    plugins,
    configFile: false,
    build: {
      write: false,
      minify: false,
      lib: { entry: 'node_modules/wabt/index.js', formats: ['es'] },
    },
  });
}
