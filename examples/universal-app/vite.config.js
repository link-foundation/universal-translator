import { createLogger, defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { chunkLimit, oversizedChunks } from './chunk-limits.js';
import { chunkFor } from './chunk-groups.js';

const themeReader = 'export async function readThemeFile(path) {';
const themeFiles = fileURLToPath(
  new URL('./src/theme-files.js', import.meta.url)
);

// ui-themes reads its data files with fetch, or with node:fs/promises when
// the page comes from file:// – the packaged desktop app. Vite replaces
// node:fs/promises with an empty module in a browser build, so every skin
// failed there with "readFile is not a function". The reader takes the
// files from src/theme-files.js instead, on every platform.
function bundleThemeFiles() {
  return {
    name: 'bundle-ui-theme-files',
    enforce: 'pre',
    transform(code, id) {
      if (!/ui-themes[\\/]src[\\/]mapping\.js$/.test(id.split('?')[0])) {
        return undefined;
      }
      const start = code.indexOf(themeReader);
      const end = code.indexOf('\n}\n', start);
      if (start === -1 || end === -1) {
        throw new Error(
          `${id}: readThemeFile changed; update bundleThemeFiles`
        );
      }
      return `${code.slice(0, start)}${themeReader}
  const { default: files } = await import(${JSON.stringify(themeFiles)});
  const text = files.get(path);
  if (text === undefined) {
    throw new Error(\`Cannot load theme data: \${path}\`);
  }
  return text;${code.slice(end)}`;
    },
  };
}

// A build warning used to scroll past in every CI log (the empty
// node:fs/promises above, then the chunk size). Record every warning, Vite's
// own and Rollup's, and fail the build after the bundle is written, so the
// log still shows all of them. VITE_ALLOW_WARNINGS=true keeps them warnings.
const logger = createLogger();
const warnings = [];
for (const method of ['warn', 'warnOnce']) {
  const print = logger[method].bind(logger);
  logger[method] = (message, options) => {
    warnings.push(message);
    print(message, options);
  };
}

function failOnWarnings() {
  return {
    name: 'fail-on-build-warnings',
    apply: 'build',
    buildStart() {
      warnings.length = 0;
    },
    closeBundle() {
      if (warnings.length && process.env.VITE_ALLOW_WARNINGS !== 'true') {
        throw new Error(
          `The build printed ${warnings.length} warning(s); see the log above`
        );
      }
    },
  };
}

// Every chunk but Monaco's editor core stays below 500 kB; see
// chunk-limits.js.
function limitChunkSizes() {
  return {
    name: 'limit-chunk-sizes',
    apply: 'build',
    generateBundle(options, bundle) {
      const oversized = oversizedChunks(bundle);
      if (oversized.length) {
        logger.warn(
          `Chunks larger than ${chunkLimit / 1024} kB after minification: ${oversized.join(', ')}`
        );
      }
    },
  };
}

function resolveBasePath() {
  if (process.env.GITHUB_PAGES !== 'true') {
    return './';
  }

  const repository = process.env.GITHUB_REPOSITORY?.split('/').at(-1);
  return repository ? `/${repository}/` : './';
}

export default defineConfig({
  base: resolveBasePath(),
  worker: { format: 'es' },
  customLogger: logger,
  plugins: [react(), bundleThemeFiles(), limitChunkSizes(), failOnWarnings()],
  build: {
    outDir: 'dist',
    // Above Monaco's editor core; limitChunkSizes keeps 500 kB for the
    // rest.
    chunkSizeWarningLimit: 2048,
    emptyOutDir: true,
    rollupOptions: {
      output: { manualChunks: chunkFor },
    },
  },
  // The ui packages read their data (themes, catalogs) next to their
  // modules with new URL(…, import.meta.url): they are served as they are.
  optimizeDeps: {
    exclude: [
      'quickjs-emscripten',
      'quickjs-emscripten-core',
      '@jitl/quickjs-wasmfile-release-sync',
      '@link-foundation/ui-themes',
      '@link-foundation/ui-i18n',
      '@link-foundation/ui-tokens',
    ],
  },
  server: {
    fs: {
      allow: ['../..'],
    },
  },
});
