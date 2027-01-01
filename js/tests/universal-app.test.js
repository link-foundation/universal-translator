import { describe, it, expect } from 'test-anywhere';
import { existsSync, readFileSync } from 'node:fs';

const exampleRoot = 'examples/universal-app';
const packageJsonPath = `${exampleRoot}/package.json`;
const appSourcePath = `${exampleRoot}/src/App.js`;
const pairPath = 'js/src/live/translate-pair.js';
const viteConfigPath = `${exampleRoot}/vite.config.js`;
const capacitorConfigPath = `${exampleRoot}/capacitor.config.json`;
const workflowPath = '.github/workflows/example-app.yml';
const docsPath = `${exampleRoot}/README.md`;

function readText(filePath) {
  return readFileSync(filePath, 'utf8').replaceAll('\r\n', '\n');
}

function readJson(filePath) {
  return JSON.parse(readText(filePath));
}

it('translates a strict fragment through the app worker entry point', async () => {
  const { translatePair } = await import('../src/live/translate-pair.js');
  const result = translatePair({
    input: readText('examples/translation/sum-to.lean'),
    from: 'lean',
    to: 'rust',
    fragment: true,
    allOrNothing: true,
    mode: 'context-dependent',
  });
  expect(result.complete).toBe(true);
  expect(result.text).toBe(readText('examples/translation/sum-to.rs'));
});

describe('universal React example app', () => {
  it('defines the expected app package and build targets', () => {
    expect(existsSync(packageJsonPath)).toBe(true);

    const packageJson = readJson(packageJsonPath);

    expect(packageJson.private).toBe(true);
    expect(packageJson.type).toBe('module');
    expect(packageJson.main).toBe('electron/main.cjs');
    expect(Boolean(packageJson.dependencies.react)).toBe(true);
    expect(Boolean(packageJson.dependencies['react-dom'])).toBe(true);
    expect(Boolean(packageJson.dependencies['@capacitor/core'])).toBe(true);
    expect(Boolean(packageJson.devDependencies.vite)).toBe(true);
    expect(Boolean(packageJson.devDependencies.electron)).toBe(true);
    expect(Boolean(packageJson.devDependencies['electron-builder'])).toBe(true);
    expect(Boolean(packageJson.devDependencies['@capacitor/cli'])).toBe(true);

    expect(packageJson.scripts.build).toBe('vite build');
    expect(packageJson.scripts['desktop:package']).toContain(
      'electron-builder --dir'
    );
    expect(packageJson.scripts['mobile:sync']).toContain('cap sync');
    expect(packageJson.scripts['mobile:android:build']).toContain(
      'cap build android'
    );
    expect(packageJson.scripts['mobile:ios:run']).toContain('cap run ios');
  });

  it('renders the translator with every language and fragments', () => {
    const appSource = readText(appSourcePath) + readText(pairPath);
    const workflow = readText(workflowPath);

    expect(appSource).toContain("from '../../../js/src/translator.js'");
    expect(readText(`${exampleRoot}/src/languages.js`)).toContain(
      'translator.languages()'
    );
    expect(readText(`${exampleRoot}/src/languages.js`)).toContain(
      'baseNaturalLanguageIds()'
    );
    expect(appSource).toContain('languageEntries(translator)');
    expect(appSource).toContain("role: 'alert'");
    // Auto-detection, partial translation and the rules editor.
    expect(appSource).toContain("from: 'auto'");
    expect(appSource).toContain('translatePartial');
    expect(readText(`${exampleRoot}/src/Options.js`)).toContain(
      "id: 'all-or-nothing'"
    );
    expect(appSource).toContain('h(RulesEditor');
    expect(workflow).toContain('web-e2e:');
    expect(workflow).toContain('examples/universal-app/e2e/translate.e2e.mjs');
    expect(workflow).toContain(
      'examples/universal-app/e2e/file-protocol.e2e.mjs'
    );
  });
});

describe('production Vite configuration', () => {
  it('bundles skin data and fails the build on any warning', () => {
    const viteConfig = readText(viteConfigPath);
    // node:fs/promises is an empty module in the browser build, which broke
    // every skin of the desktop app (file://).
    expect(viteConfig).toContain('bundleThemeFiles()');
    expect(readText(`${exampleRoot}/src/theme-files.js`)).toContain(
      'import.meta.glob('
    );
    expect(viteConfig).toContain('failOnWarnings()');
    expect(viteConfig).toContain('customLogger: logger');
    expect(viteConfig).toContain('name: chunkFor');
    expect(viteConfig).toContain('strictExecutionOrder: true');
    expect(viteConfig).toContain('includeDependenciesRecursively: false');
    // Vite's chunk limit is raised above Monaco's editor core only;
    // limitChunkSizes keeps 500 kB for every other chunk.
    expect(viteConfig).toContain('limitChunkSizes()');
  });

  it('shares the Vite build output with Capacitor and GitHub Pages', () => {
    const viteConfig = readText(viteConfigPath);
    const capacitorConfig = readJson(capacitorConfigPath);

    expect(viteConfig).toContain('GITHUB_PAGES');
    expect(viteConfig).toContain('base: resolveBasePath()');
    expect(viteConfig).toContain("outDir: 'dist'");
    expect(capacitorConfig.webDir).toBe('dist');
    expect(capacitorConfig.appId).toBe('foundation.link.template.example');
  });

  it('adds root scripts and a workflow for web, desktop, and mobile checks', () => {
    const rootPackageJson = readJson('package.json');
    const workflow = readText(workflowPath);

    expect(rootPackageJson.scripts['example:web:build']).toBe(
      'npm --prefix examples/universal-app run build'
    );
    expect(rootPackageJson.scripts['example:desktop:package']).toBe(
      'npm --prefix examples/universal-app run desktop:package'
    );
    expect(rootPackageJson.scripts['example:mobile:sync']).toBe(
      'npm --prefix examples/universal-app run mobile:sync'
    );

    expect(workflow).toContain(
      'npm ci --prefix examples/universal-app --no-audit --no-fund'
    );
    expect(workflow).toContain('npm run example:web:build');
    expect(workflow).toContain('npm run example:desktop:package');
    const release = readText('.github/workflows/release.yml');
    expect(workflow).not.toContain('id-token: write');
    expect(release).toContain('actions/configure-pages@v6');
    expect(release).toContain('actions/upload-pages-artifact');
    expect(release).toContain(
      'node --throw-deprecation scripts/deploy-pages.mjs'
    );
    expect(release).toContain('id-token: write');
    expect(workflow).toContain('EXAMPLE_APP_ENABLE_ANDROID_BUILD');
    expect(workflow).not.toContain('EXAMPLE_APP_ENABLE_IOS_BUILD');
  });

  it('documents local validation without store credentials', () => {
    const docs = readText(docsPath);

    expect(docs).toContain('npm install --prefix examples/universal-app');
    expect(docs).toContain('npm run example:web:build');
    expect(docs).toContain('npm run example:desktop:package');
    expect(docs).toContain('npm run example:mobile:sync');
    expect(docs).toContain('Apple Developer Program');
    expect(docs).toContain('Google Play Console');
  });

  it('regenerates preview screenshots with browser-commander on every push to main', () => {
    const rootPackageJson = readJson('package.json');
    const workflow = readText(workflowPath);
    const script = readText('scripts/update-preview-images.mjs');
    const rootReadme = readText('README.md');

    expect(rootPackageJson.scripts['example:web:preview-images']).toBe(
      'node scripts/update-preview-images.mjs'
    );
    expect(existsSync('scripts/update-preview-images.mjs')).toBe(true);

    expect(workflow).toContain('preview-regen:');
    // Pinned by digest; the tag lives in the trailing comment.
    expect(workflow).toMatch(
      /image: mcr\.microsoft\.com\/playwright@sha256:[0-9a-f]{64} # v1\.66\.1-noble/
    );
    expect(workflow).toContain('browser-commander');
    expect(workflow).not.toContain('npx playwright install');
    expect(workflow).toContain('node scripts/update-preview-images.mjs');
    expect(workflow).toContain(
      'git commit -m "chore(preview): regenerate example-app preview images"'
    );
    expect(workflow).not.toContain(
      'git commit -m "chore(preview): regenerate example-app preview images [skip ci]"'
    );

    expect(script).toContain("from 'browser-commander'");
    expect(script).toContain("from 'playwright'");
    expect(script).toContain('docs/screenshots/example-app');

    expect(rootReadme).toContain('Auto-regenerated preview screenshots');
    expect(rootReadme).toContain('npm run example:web:preview-images');
  });

  // The preview job runs only on main; a selector from another app (the
  // template's #calculator-title) timed out there after every merge.
  it('waits for preview selectors that the app renders', () => {
    const script = readText('scripts/update-preview-images.mjs');
    const listed = script.match(/const READY_SELECTORS = \[([^\]]*)\]/);
    expect(Boolean(listed)).toBe(true);
    const selectors = [...listed[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(selectors.length > 0).toBe(true);
    const app =
      readText(appSourcePath) + readText(`${exampleRoot}/src/AppHeader.js`);
    for (const selector of selectors) {
      const name = selector.slice(1);
      const rendered = selector.startsWith('#')
        ? app.includes(`id: '${name}'`)
        : app.includes(`className: '${name}'`);
      expect(`${selector} ${rendered}`).toBe(`${selector} true`);
    }
    expect(script).not.toContain('calculator');
  });
});

describe('the web build of the example app', () => {
  it('keeps every chunk but Monaco below 500 kB', async () => {
    const { chunkLimit, oversizedChunks } = await import(
      `../../${exampleRoot}/chunk-limits.js`
    );
    const chunk = (fileName, size, moduleIds) => ({
      type: 'chunk',
      fileName,
      code: 'x'.repeat(size),
      moduleIds,
    });
    const monaco =
      '/app/node_modules/monaco-editor/esm/vs/editor/editor.api.js';
    const bundle = {
      editor: chunk('editor.js', 3 * chunkLimit, [monaco]),
      app: chunk('app.js', chunkLimit + 1, ['/app/src/App.js']),
      mixed: chunk('mixed.js', chunkLimit + 1, [monaco, '/app/src/monaco.js']),
      small: chunk('small.js', chunkLimit, ['/app/src/main.js']),
      style: { type: 'asset', fileName: 'big.css', source: 'x' },
    };
    expect(oversizedChunks(bundle)).toEqual([
      'app.js (500 kB)',
      'mixed.js (500 kB)',
    ]);
  });
});

describe('the language pickers of the example app', () => {
  it('lists assembly and intermediate languages in a group of their own', async () => {
    const { languageEntries } =
      await import('../../examples/universal-app/src/languages.js');
    const { createGrammarTranslator } = await import('../src/translator.js');
    const entries = languageEntries(createGrammarTranslator());
    const machine = entries.filter((entry) => entry.machine).map((it) => it.id);
    expect(machine).toEqual([
      'arm64',
      'cil',
      'jvm',
      'llvm',
      'wat',
      'gas',
      'nasm',
    ]);
    expect(entries.find((it) => it.id === 'python').machine).toBe(undefined);
    const picker = readText(`${exampleRoot}/src/LanguagePicker.js`);
    expect(picker).toContain("t('picker.machine')");
  });
});

it('remembers independent function and variable styles without saving source text', async () => {
  const { styleOptions, savedStyle, saveStyle } =
    await import('../../examples/universal-app/src/style-options.js');
  let value;
  const storage = {
    getItem: () => value,
    setItem: (_, data) => {
      value = data;
    },
  };
  const state = {
    functionNaming: 'pascal',
    variableNaming: 'snake',
    indent: '3',
    input: 'private',
  };
  value = JSON.stringify(state);
  expect(savedStyle(storage)).toEqual({
    functionNaming: 'pascal',
    variableNaming: 'snake',
    indent: '3',
  });
  saveStyle(storage, state);
  expect(value).toBe(
    'indent: 3\nfunctionNaming: pascal\nvariableNaming: snake\n'
  );
  const options = styleOptions(savedStyle(storage));
  expect(options).toEqual({
    functionNaming: 'pascal',
    variableNaming: 'snake',
    indent: 3,
  });
  const { translatePair } = await import('../src/live/translate-pair.js');
  const result = translatePair({
    from: 'javascript',
    to: 'python',
    input: 'function addOne(someValue) { return someValue + 1; }',
    ...options,
  });
  expect(result.text).toContain('def AddOne(some_value):');
  value = "indent: 2\n'indent': 3";
  expect(savedStyle(storage)).toEqual({});
  saveStyle(storage, { braces: 'next-line', indent: '2\nindent: 4' });
  expect(value).toBe('braces: next-line\n');
  expect(savedStyle(storage)).toEqual({ braces: 'next-line' });
  value = '{"functionNaming":"__proto__","indent":"500"}';
  expect(savedStyle(storage)).toEqual({});
});
