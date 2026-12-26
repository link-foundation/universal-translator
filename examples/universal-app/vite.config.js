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
// own and Rolldown's, and fail the build after the bundle is written, so the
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

// The data in the portable sources.js table is also available to Vite
// as separate raw modules. This lets Rolldown split the indented catalogue
// without changing the table or requiring filesystem access in the browser.
function naturalSources() {
  return {
    name: 'natural-sources',
    apply: 'build',
    load(id) {
      if (!/[\\/]js[\\/]src[\\/]natural[\\/]sources\.js$/u.test(id)) {
        return undefined;
      }
      return `const files = import.meta.glob('../../../data/natural/*.lino',
        { eager: true, import: 'default', query: '?raw' });
        export const naturalSources = Object.fromEntries(
          Object.entries(files).map(([path, text]) => [path.split('/').pop(), text])
        );`;
    },
  };
}

// WABT ships one Emscripten module. Its unreachable Node-only branch
// imports fs even for a browser worker (AssemblyScript/wabt.js#49).
export function browserWabt() {
  return {
    name: 'browser-wabt',
    enforce: 'pre',
    transform(code, id) {
      if (/[\\/]wabt[\\/]index\.js$/u.test(id)) {
        return code.replace('require("fs")', 'undefined');
      }
      return undefined;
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

// Defer loading the translation catalog until the main bundle is written.
// Worker builds never generate HTML. The static pages also work from disk.
function landingPages() {
  return {
    name: 'translator-landing-pages',
    apply: 'build',
    async writeBundle({ dir }) {
      const repository =
        process.env.GITHUB_REPOSITORY ?? 'link-foundation/universal-translator';
      const [owner, project] = repository.split('/');
      const origin =
        process.env.VITE_SITE_URL ?? `https://${owner}.github.io/${project}/`;
      const generator = new URL('./landing-pages.js', import.meta.url);
      const { writePages } = await import(generator.href);
      await writePages(dir, origin);
    },
  };
}

export default defineConfig({
  base: resolveBasePath(),
  worker: { format: 'es', plugins: () => [browserWabt(), naturalSources()] },
  customLogger: logger,
  plugins: [
    react(),
    landingPages(),
    naturalSources(),
    bundleThemeFiles(),
    limitChunkSizes(),
    failOnWarnings(),
  ],
  build: {
    outDir: 'dist',
    // Above Monaco's editor core; limitChunkSizes keeps 500 kB for the
    // rest.
    chunkSizeWarningLimit: 2048,
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        // Independent groups can import each other during initialization.
        strictExecutionOrder: true,
        codeSplitting: {
          groups: [
            {
              name: chunkFor,
              debugName: 'translator modules',
              includeDependenciesRecursively: false,
            },
          ],
        },
      },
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
