// End-to-end check of the web demo in a real browser: translations between
// languages and their versions, changing either language without editing
// the opposite pane, contextual issue reports, the shared meta language, random examples (program,
// function, statement), the comment language, the Standards tab (a
// vocabulary saved as a standard of one's own, words defined through other
// words), the settings panel (skin, scheme, interface language), the source
// language detected by default, untranslatable parts listed (or failing the
// whole text when all-or-nothing is on) and rules from the Rules tab
// applied, as rows or as Links Notation. Issue 12: panes of equal height
// that do not move the title and the pickers, word wrap, skins that change
// the look and the Monaco editor coloured from the meta language. Issue 14:
// Monaco is the default editor, the check boxes are below the editors, the
// comment and identifier languages are chosen on both sides, and the
// editors are linked through the line map of the translation (colours,
// selection, cursor, scrolling and folding). Most checks use the plain
// editor (a setting), which is quicker to type into.
//
// Usage: node examples/universal-app/e2e/translate.e2e.mjs <url> [screenshot.png]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { interfaceLocales } from '../src/i18n.js';
import { previewEditorsReady } from '../preview-readiness.mjs';
import { checkBusyExample, checkRecomputation } from './recompute.e2e.mjs';
import { responsiveTranslation } from './responsive.e2e.mjs';
import { checkPartialSelection } from './selection.e2e.mjs';

async function loadChromium() {
  try {
    return (await import('playwright')).chromium;
  } catch {
    return (await import('playwright-core')).chromium;
  }
}

const [url = 'http://127.0.0.1:4173/', screenshot] = process.argv.slice(2);
// The preview server may still be starting: wait up to a minute for it.
async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      if ((await fetch(url)).ok) {
        return;
      }
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`${url} did not answer within a minute`);
}

await waitForServer();
const chromium = await loadChromium();
// CHROMIUM_EXECUTABLE picks a browser when the installed one has another build.
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  locale: 'en-GB',
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));

const output = () =>
  page.locator('.translator-panel[aria-busy="false"] #target-text');
const settled = () => output().waitFor();
const translationOnly = process.env.VITE_UT_TRANSLATION_ONLY === '1';
const ran = () => page.waitForSelector('#execution-output[aria-busy="false"]');

// A language of the picker on one side, and one of its versions.
async function choose(side, language, version) {
  await page.selectOption(`#${side}-language`, language);
  if (version) {
    await page.selectOption(`#${side}-version`, version);
  }
}

async function translation(from, to, source) {
  await choose('source', ...[from].flat());
  await choose('target', ...[to].flat());
  await page.fill('#source-text', source);
  await output().waitFor();
  return {
    text: await output().inputValue(),
    failed: (await page.locator('#target-text-error').count()) > 0,
  };
}

async function translatesBetweenVersions() {
  const ids = await page.$$eval('#source-language option', (options) =>
    options.map((option) => option.value)
  );
  assert.ok(ids.length >= 60, `only ${ids.length} languages are listed`);
  for (const id of ['javascript', 'python', 'rust', 'english']) {
    assert.ok(ids.includes(id), `${id} is not listed`);
  }
  // One entry per language: versions are chosen next to it.
  assert.ok(!ids.includes('minimal-english'), 'versions are listed apart');

  const statement = await translation(
    'javascript',
    'python',
    'console.log("Hi");\n'
  );
  assert.equal(statement.failed, false, statement.text);
  assert.match(statement.text, /print\("Hi"\)/);
  const python2 = await translation(
    'javascript',
    ['python', 'python@2'],
    'console.log("Hi");\n'
  );
  assert.match(python2.text, /print "Hi"/);

  const program = await translation(
    'rust',
    'go',
    'fn main() {\n    println!("{}", 6 * 7);\n}\n'
  );
  assert.equal(program.failed, false, program.text);
  assert.match(program.text, /fmt\.Println\(6 \* 7\)/);

  // The browser asks for British English: it is the version chosen.
  await choose('source', 'english');
  assert.equal(await page.inputValue('#source-version'), 'english-british');
  const sentence = await translation(
    ['english', 'english'],
    'javascript',
    'Write “Hello World!” and end the line.\n'
  );
  assert.equal(sentence.failed, false, sentence.text);
  assert.match(sentence.text, /console\.log\("Hello World!"\)/);

  await page.check('#all-or-nothing');
  const broken = await translation(
    'javascript',
    'python',
    'function open(n) {\n  return n;\n'
  );
  assert.equal(
    broken.failed,
    true,
    `no error for an open function: ${broken.text}`
  );
  await page.uncheck('#all-or-nothing');
}

async function translatesCMacros() {
  await choose('source', 'c');
  await choose('target', 'cpp');
  await page.uncheck('#fragment');
  await page.fill(
    '#source-text',
    '#define ROWS(X) X(one, Pair(1,2)) X(two, Pair(3,4))'
  );
  assert.match(await output().inputValue(), /#define ROWS/u);
  await page.selectOption('#cpp-macros', 'constexpr');
  assert.match(await output().inputValue(), /"one", "Pair\(1,2\)"/u);
  await page.selectOption('#cpp-macros', 'preserve');
}

async function translatesRattleContracts() {
  await choose('source', 'rattle');
  await choose('target', 'rattle');
  await page.uncheck('#fragment');
  const text = readFileSync(
    new URL('../../rattle/identity/src/lib.rt', import.meta.url),
    'utf8'
  );
  await page.fill('#source-text', text);
  assert.match(await output().inputValue(), /ensures \{ result ≡ x \}/u);
  assert.match(
    await page.locator('#rattle-checks').textContent(),
    /AnTT proofs unchecked/u
  );
}

async function translatesLeanFragment() {
  const lean = readFileSync(
    new URL('../../translation/sum-to.lean', import.meta.url),
    'utf8'
  );
  const rust = readFileSync(
    new URL('../../translation/sum-to.rs', import.meta.url),
    'utf8'
  );
  await choose('source', 'lean');
  await choose('target', 'rust');
  await page.selectOption('#mode', 'context-dependent');
  await page.check('#fragment');
  await page.fill('#source-text', lean);
  assert.equal(await output().inputValue(), rust);
  assert.equal(await page.locator('#untranslated').count(), 0);
}

// The source language is detected by default, parts that cannot be
// translated are listed, and rules from the visual editor apply.
async function detectsAndTranslatesPartially() {
  await page.selectOption('#source-language', 'auto');
  await choose('target', 'python');
  await page.fill('#source-text', 'console.log("Auto");\n');
  assert.ok((await output().inputValue()).includes('print("Auto")'));
  assert.match(
    await page.locator('#source-language option[value="auto"]').textContent(),
    /Auto-detect \(JavaScript\)/
  );

  const lean = readFileSync(
    new URL('../../translation/sum-to.lean', import.meta.url),
    'utf8'
  );
  await choose('target', 'rust');
  await page.fill('#source-text', lean);
  assert.ok((await output().inputValue()).includes('return sum_to(k) + n;'));
  assert.match(
    await page.locator('#source-language option[value="auto"]').textContent(),
    /Auto-detect \(Lean\)/u
  );
  assert.equal(await page.locator('#untranslated').count(), 0);
  await choose('target', 'python');

  // Russian comparisons in words.
  await page.fill(
    '#source-text',
    'Если n меньше или равно 1, сделать это:\n  Ничего не делать\n'
  );
  assert.ok((await output().inputValue()).includes('if n <= 1:'));

  // Partial translation keeps what translates and lists the rest.
  const unread = await translation('python', 'javascript', '???\n');
  assert.equal(unread.failed, false, unread.text);
  assert.match(unread.text, /untranslated/u);
  assert.match(await page.locator('#untranslated').textContent(), /^0%/u);
  assert.match(await page.locator('#untranslated').textContent(), /Line 1:/u);
  const partial = await translation(
    'python',
    'javascript',
    'x = 1\nwith open(f) as g:\n    y = 2\nprint(x)\n'
  );
  assert.equal(partial.failed, false, partial.text);
  assert.match(partial.text, /console\.log\(x\)/);
  assert.match(partial.text, /untranslated \(line 2\)/);
  assert.match(await page.locator('#untranslated').textContent(), /Line 2: /);
  if (screenshot) {
    await page.screenshot({
      path: screenshot.replace(/\.png$/u, '-partial.png'),
      fullPage: true,
    });
  }

  // A rule from the Rules tab changes the translation, and the Translate
  // tab says that rules are in use.
  await page.click('#tab-rules');
  await page.click('#add-output');
  await page.fill('#rule-output-0-find', 'console.log');
  await page.fill('#rule-output-0-replace', 'print');
  if (screenshot) {
    await page.screenshot({
      path: screenshot.replace(/\.png$/u, '-rules.png'),
      fullPage: true,
    });
  }
  await page.click('#tab-translate');
  assert.ok((await output().inputValue()).includes('print(x)'));
  assert.match(await page.locator('#rules-note').textContent(), /1/);
  await page.click('#tab-rules');
  await page.click('button[data-action="remove-rule"]');
  await page.click('#tab-translate');
  assert.ok((await output().inputValue()).includes('console.log(x)'));
}

async function editsMetaRules() {
  await page.click('#tab-rules');
  const stages = ['parsed', 'generalized', 'adapted'];
  for (const stage of stages) {
    await page.click(`#add-${stage}`);
    const id = `#rule-${stage}-0`;
    await page.selectOption(
      `${id}-language`,
      stage === 'adapted' ? 'python' : 'javascript'
    );
    await page.fill(`${id}-concept`, 'Call');
    assert.equal(
      await page.locator(`${id}-fields option[value="callee"]`).count(),
      1
    );
    assert.equal(
      await page.locator(`${id}-fields option[value="arguments"]`).count(),
      0
    );
    await page.fill(`${id}-field`, 'callee');
    await page.fill(`${id}-find`, 'log');
    await page.fill(`${id}-replace`, 'console.log');
    assert.equal(await page.locator(`${id}-regex`).count(), 0);
  }
  const saved = await page.inputValue('#rules-text');
  await page.fill(
    '#rules-text',
    saved.replace('field callee', 'field arguments')
  );
  await page.click('#apply-rules');
  assert.equal(await page.locator('#rules-text-error').count(), 1);
  assert.equal(await page.inputValue('#rule-parsed-0-field'), 'callee');
  await page.fill('#rules-text', saved.replace('find log', 'find write'));
  await page.click('#apply-rules');
  assert.equal(await page.inputValue('#rule-parsed-0-find'), 'write');
  for (const stage of stages) {
    assert.equal(
      await page.inputValue(`#rule-${stage}-0-replace`),
      'console.log'
    );
    const remove = `#stage-${stage} button[data-action="remove-rule"]`;
    if (stage === 'adapted') {
      // Read the exact render that removed the last row, before the next paint.
      const text = await page.evaluate((selector) => {
        const doc = globalThis.document;
        return new Promise((resolve) => {
          const observer = new globalThis.MutationObserver(() => {
            if (!doc.querySelector(selector)) {
              observer.disconnect();
              resolve(doc.querySelector('#rules-text').value);
            }
          });
          observer.observe(doc.querySelector('#stage-adapted'), {
            childList: true,
            subtree: true,
          });
          doc.querySelector(selector).click();
        });
      }, remove);
      assert.equal(text, '');
    } else {
      await page.click(remove);
    }
  }
  assert.equal(await page.inputValue('#rules-text'), '');
  await page.click('#tab-translate');
}

// The rules as text are indented Links Notation, saved as such; a text
// that is not rules says why and changes nothing.
async function editsRulesAsLinksNotation() {
  await page.click('#tab-rules');
  await page.fill('#rules-text', 'output\n  find print\n');
  await page.click('#apply-rules');
  assert.match(
    await page.locator('#rules-text-error').textContent(),
    /source:, templates:, parsed:, generalized:, names:, adapted:, output:/
  );
  await page.fill(
    '#rules-text',
    'output:\n  (find console.log) (replace say)\n'
  );
  await page.click('#apply-rules');
  assert.equal(await page.locator('#rules-text-error').count(), 0);
  const saved = await page.evaluate(() =>
    globalThis.localStorage.getItem('rules')
  );
  assert.equal(
    saved,
    'output:\n  rule\n    find console.log\n    replace say\n',
    'rules are kept as nested Links Notation'
  );
  assert.doesNotMatch(saved, /^[[{]/u, 'not JSON');
  await page.click('#tab-translate');
  await translation('javascript', 'python', 'console.log("Hi");\n');
  await choose('target', 'javascript');
  assert.ok((await output().inputValue()).includes('say('));
  await page.click('#tab-rules');
  await page.fill('#rules-text', '');
  await page.click('#apply-rules');
  await page.click('#tab-translate');
  assert.ok((await output().inputValue()).includes('console.log('));
}

// The panes on both sides are as high as each other and grow with their
// text; the title and the pickers stay where they are meanwhile.
async function keepsTheLayoutStill() {
  // Where an element is on the page (not in the window, which scrolls).
  const box = (selector) =>
    page.$eval(selector, (element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y: y + globalThis.scrollY, width, height };
    });
  const title = await box('#translator-title');
  const picker = await box('#target-language');
  for (const text of ['x = 1\n', 'x = 1\n'.repeat(30)]) {
    await translation('python', 'javascript', text);
    const [source, target] = [
      await box('#source-text'),
      await box('#target-text'),
    ];
    assert.ok(
      Math.abs(source.height - target.height) < 1,
      `panes ${source.height} and ${target.height} differ`
    );
    assert.ok(source.height >= 250, 'a pane has room for a few lines');
    assert.ok(source.height <= 900 * 0.7 + 1, 'a pane stops growing');
    assert.ok(Math.abs(source.y - target.y) < 1, 'editor tops align');
    assert.ok(
      (await box('.about-panel')).y >= target.y + target.height,
      'the explanation follows the editors'
    );
    assert.deepEqual(await box('#translator-title'), title);
    assert.equal((await box('#target-language')).y, picker.y);
  }
  // The first control of every row starts at the same left edge.
  const left = (await box('#source-text')).x;
  for (const selector of ['#source-language', '#comment-from', '#mode']) {
    const { x } = await box(selector);
    assert.ok(
      Math.abs(x - left) < 1,
      `${selector} starts at ${x}, not ${left}`
    );
  }
}

// Word wrap is a check beside the options and a setting.
async function wrapsLongLines() {
  assert.equal(await page.getAttribute('html', 'data-wrap'), 'true');
  const long = `x = ${'1 + '.repeat(80)}1\n`;
  await translation('python', 'javascript', long);
  const wrapped = await page.locator('#target-text').boundingBox();
  await page.uncheck('#word-wrap');
  assert.equal(await page.getAttribute('html', 'data-wrap'), 'false');
  const unwrapped = await page.locator('#target-text').boundingBox();
  assert.ok(unwrapped.height <= wrapped.height, 'one line when not wrapped');
  assert.equal(
    await page.$eval(
      '#target-text',
      (pane) => globalThis.getComputedStyle(pane).whiteSpace
    ),
    'pre'
  );
  await page.check('#word-wrap');
}

async function changesTheLeftLanguage() {
  const source = 'console.log("Hi");\n';
  await translation('javascript', 'python', source);
  const target = await output().inputValue();
  await choose('source', 'rust');
  await settled();
  assert.match(await page.inputValue('#source-text'), /println!/u);
  assert.equal(await output().inputValue(), target);
  await choose('source', 'javascript');
  await settled();
  assert.equal(await page.inputValue('#source-text'), source);
  const report = new URL(await page.getAttribute('#report-issue', 'href'));
  const body = report.searchParams.get('body');
  assert.equal(
    report.pathname,
    '/link-foundation/universal-translator/issues/new'
  );
  assert.match(body, /from javascript to python/);
  assert.ok(body.includes(source));
  assert.match(body, /print\("Hi"\)/);

  const cpp = 'int main() { try { throw 8; } catch (int e) { return e; } }\n';
  await page.selectOption('#source-language', 'auto');
  await page.fill('#source-text', cpp);
  assert.ok((await output().inputValue()).includes('except BaseException'));
  assert.match(
    await page.locator('#source-language option[value="auto"]').textContent(),
    /Auto-detect \(C\+\+\)/
  );
  await choose('source', 'cpp');
  assert.equal(await page.inputValue('#source-text'), cpp);
  assert.ok((await output().inputValue()).includes('SystemExit'));
}

async function comparesMetaForms(form, tree) {
  assert.equal(await form.inputValue(), 'generalized');
  const source = await tree.textContent();
  assert.match(source, /^program/);
  assert.match(source, /^ +text Hi\n +type text$/m);
  assert.match(source, /^ +expression$/m);
  assert.match(source, /^ +arguments$/m);
  assert.match(source, /call print-line/u);
  assert.match(source, /concrete-syntax[\s\S]*language javascript/u);
  await page.selectOption('#inspect-side', '1');
  const target = await tree.textContent();
  assert.match(target, /call print-line/u);
  assert.match(target, /concrete-syntax[\s\S]*language python/u);
  await form.selectOption('specialized');
  const specializedTarget = await tree.textContent();
  assert.match(specializedTarget, /^ +call print$/mu);
  assert.match(specializedTarget, /concrete-syntax[\s\S]*language python/u);
  await page.selectOption('#inspect-side', '0');
  assert.equal(await form.inputValue(), 'specialized');
  const specializedSource = await tree.textContent();
  assert.match(specializedSource, /^ +call console\.log$/mu);
  assert.match(specializedSource, /concrete-syntax[\s\S]*language javascript/u);
  await form.selectOption('generalized');
  assert.equal(await tree.textContent(), source);
}

async function showsTheMetaLanguage() {
  await translation('javascript', 'python', 'console.log("Hi");\n');
  assert.equal(await page.inputValue('#backend'), 'meta');
  const form = page.locator('#meta-form');
  const tree = page.locator('#source-meta');
  await comparesMetaForms(form, tree);
  if (translationOnly) {
    assert.equal(await page.locator('#execution-output').textContent(), '');
    assert.equal(await page.locator('#run-status').textContent(), '');
  } else {
    await ran();
    assert.equal(await page.locator('#execution-output').textContent(), 'Hi\n');
    assert.match(
      await page.locator('#run-status').textContent(),
      /WebAssembly/u
    );
    await checkRecomputation(page);
    for (const [mode, pattern] of [
      ['javascript', /console\.log/u],
      ['wasm', /\(module/u],
    ]) {
      await page.selectOption('#backend', mode);
      assert.equal(await form.count(), 0);
      await ran();
      assert.match(await page.locator('#source-meta').textContent(), pattern);
      assert.equal(
        await page.locator('#execution-output').textContent(),
        'Hi\n'
      );
    }
    await page.selectOption('#backend', 'meta');
  }
  await page.fill('#target-text', 'print(1 + )');
  await settled();
  assert.equal(await page.inputValue('#target-text'), 'print(1 + )');
  assert.equal(
    (await page.inputValue('#source-text')).trim(),
    'console.log(1 + );'
  );
  await page.fill('#source-text', '');
  assert.equal(await output().inputValue(), '');
  await choose('source', 'auto');
  await page.fill('#source-text', 'console.log(12);');
  await page.fill('#source-text', 'console.log(1 + );');
  assert.equal((await output().inputValue()).trim(), 'print(1 + )');
  assert.match(await tree.textContent(), /missing/u);
  await form.selectOption('specialized');
  assert.match(await tree.textContent(), /missing/u);
  await page.fill('#source-text', '');
  assert.equal(await output().inputValue(), '');
  assert.equal(await tree.textContent(), '');
  await form.selectOption('generalized');
  assert.equal(await tree.textContent(), '');
  assert.equal(await page.locator('[role="alert"]').count(), 0);
  await page.click('#tab-simplify');
  assert.equal(
    await page.locator('#query-output').textContent(),
    'SELECT * FROM people WHERE active;'
  );
  await page.selectOption('#query-mode', 'graphql');
  assert.match(await page.locator('#query-output').textContent(), /id name/u);
  await page.click('#tab-translate');
}

async function rendersOutput() {
  await translation(
    'javascript',
    'python',
    'const ctx = canvas.getContext("2d");\nctx.fillStyle = "red";\nctx.fillRect(0, 0, 30, 20);'
  );
  await ran();
  const graphic = page.locator('#execution-output img').first();
  const pixel = await graphic.evaluate(async (img) => {
    await img.decode();
    const context = globalThis.document
      .createElement('canvas')
      .getContext('2d');
    context.drawImage(img, 0, 0);
    return [...context.getImageData(5, 5, 1, 1).data];
  });
  assert.deepEqual(pixel, [255, 0, 0, 255]);
  await page.fill(
    '#source-text',
    `console.log('<svg xmlns="http://www.w3.org/2000/svg" width="72" height="48"/>');`
  );
  await settled();
  await ran();
  assert.match(await graphic.getAttribute('src'), /^data:image\/svg\+xml/u);
  assert.equal(
    await graphic.evaluate(async (img) => {
      await img.decode();
      return img.naturalWidth;
    }),
    72
  );
}

async function writesCommentsInAnotherLanguage() {
  await translation(
    'javascript',
    'python',
    '// say hello\nconsole.log("Hi");\n'
  );
  assert.match(await output().inputValue(), /# say hello/);
  await page.selectOption('#comment-language', 'russian');
  await page.locator('#target-text').waitFor();
  const text = await output().inputValue();
  assert.match(text, /print\("Hi"\)/);
  assert.doesNotMatch(text, /say hello/);
  await page.selectOption('#comment-language', '');

  // The comment and identifier languages of both sides; any choice still
  // translates.
  for (const id of [
    'comment-from',
    'identifier-from',
    'comment-language',
    'identifier-language',
  ]) {
    assert.equal(await page.inputValue(`#${id}`), '', `${id} is not default`);
  }
  await page.selectOption('#comment-from', 'english');
  await page.selectOption('#identifier-language', 'russian');
  await output().waitFor();
  assert.equal(await page.locator('#target-text-error').count(), 0);
  assert.match(await output().inputValue(), /print\("Hi"\)/);
  // A swap swaps the languages of both sides.
  await page.click('.swap');
  assert.equal(await page.inputValue('#comment-language'), 'english');
  assert.equal(await page.inputValue('#identifier-from'), 'russian');
  await page.click('.swap');
  await page.selectOption('#comment-from', '');
  await page.selectOption('#identifier-language', '');
}

// Braces on lines of their own and a two-space indent, then back to the
// style the translation is written in.
async function writesTheStyleAskedFor() {
  const source =
    'function sign(a) {\n  if (a > 0) {\n    return 1;\n  }\n  return 0;\n}\n';
  await translation('javascript', 'java', source);
  await page.selectOption('#braces', 'next-line');
  await page.selectOption('#indent', '2');
  await page.waitForFunction(() => {
    const style = globalThis.localStorage.getItem('universal-translator.style');
    return (
      style?.includes('braces: next-line\n') && style.includes('indent: 2\n')
    );
  });
  await page.waitForFunction(() =>
    globalThis.document.querySelector('#target-text')?.value.includes('\n  {\n')
  );
  const text = await output().inputValue();
  assert.match(text, /^static int sign\(int a\)\n\{$/m);
  assert.match(text, /^ {2}if \(a > 0\)\n {2}\{\n {4}return 1;$/m);
  await page.selectOption('#braces', '');
  await page.selectOption('#indent', '');
  await page.waitForFunction(() =>
    globalThis.document.querySelector('#target-text')?.value.includes(') {')
  );
}

async function restoresRejectedExamples() {
  const original = await page.inputValue('#source-text');
  await page.evaluate(() => {
    const RealWorker = globalThis.Worker;
    globalThis.Worker = class extends RealWorker {
      constructor(url, options) {
        if (String(url).includes('execution-worker')) {
          throw new Error('Execution blocked');
        }
        super(url, options);
      }
    };
    globalThis.restoreWorker = () => {
      globalThis.Worker = RealWorker;
    };
  });
  try {
    await page.evaluate(async () => {
      for (const kind of ['Program', 'Function']) {
        globalThis.document
          .querySelector(`button[data-kind="${kind}"]`)
          .click();
        await new Promise((resolve) =>
          globalThis.requestAnimationFrame(resolve)
        );
      }
    });
    await page.waitForFunction(() =>
      globalThis.document
        .querySelector('#example-note')
        .textContent.includes('No example')
    );
    assert.equal(await page.inputValue('#source-text'), original);
  } finally {
    await page.evaluate(() => globalThis.restoreWorker());
  }
}

async function showsRandomExamples() {
  assert.deepEqual(
    await page
      .locator('button[data-kind]')
      .evaluateAll((buttons) => buttons.map((button) => button.dataset.kind)),
    ['Program', 'Function', 'Expression', 'Statement']
  );
  if (!translationOnly) {
    await restoresRejectedExamples();
  }
  await page.selectOption('#backend', 'wasm');
  for (const kind of ['Program', 'Function', 'Statement', 'Expression']) {
    await page.click(`button[data-kind="${kind}"]`);
    await page.waitForSelector('#example-note[aria-busy=false]');
    const note = await page.locator('#example-note').textContent();
    assert.match(note, new RegExp(kind));
    assert.notEqual(await page.inputValue('#source-text'), '');
    await output().waitFor();
    await ran();
    assert.equal(
      await page.locator('.run-warning, #untranslated').count(),
      0,
      note
    );
    assert.notEqual(await output().inputValue(), '');
    assert.equal(
      await page.locator('#target-text-error').count(),
      0,
      `${kind}: ${await output().inputValue()}`
    );
  }
  assert.equal(await page.locator('button[data-kind="Sentence"]').count(), 0);
  for (const locale of [
    ...interfaceLocales.filter((code) => code !== 'en'),
    'en',
  ]) {
    const direction = ['he', 'ar', 'fa', 'ur'].includes(locale) ? 'rtl' : 'ltr';
    await page.selectOption('#quick-locale', locale);
    await page.waitForSelector(`html[lang="${locale}"][dir="${direction}"]`);
    assert.equal(await page.locator('#mode option').count(), 3);
    assert.equal(await page.locator('button[data-kind]').count(), 4);
    const label = await page
      .locator('button[data-kind="Expression"]')
      .textContent();
    const note = await page.locator('#example-note').textContent();
    assert.ok(label && note.includes(label), locale);
  }
}

async function savesAStandard() {
  await page.click('#tab-standards');
  await page.waitForSelector('#vocabulary');
  await page.fill('#vocabulary-filter', 'print');
  const field = page.locator('#vocabulary textarea').first();
  await field.fill('say');
  await page.fill('#standard-name', 'Spoken Python');
  await page.click('#save-standard');
  const status = await page.locator('#standard-status').textContent();
  assert.match(status, /python@spoken-python/);
  assert.match(
    await page.locator('#saved-standards').textContent(),
    /Spoken Python/
  );

  // A word defined from the pre-cached Wikidata definitions.
  const before = await page.locator('#standard-size').textContent();
  await page.fill('#new-word', 'twice');
  await page.click('#define-word');
  await page.locator('#word-status').waitFor();
  assert.notEqual(await page.locator('#standard-size').textContent(), before);
  assert.match(await page.locator('#composite-words').textContent(), /twice/);

  // The saved standard is a version of Python on the translate tab.
  await page.click('#saved-standards button >> nth=0');
  await page.waitForSelector('#source-version');
  assert.equal(
    await page.inputValue('#source-version'),
    'python@spoken-python'
  );
  await page.fill('#source-text', 'say("Hi")\n');
  await choose('target', 'javascript');
  assert.match(await output().inputValue(), /console\.log\("Hi"\)/);
}

// How the translator panel looks: a skin changes it.
const look = () =>
  page.$eval('.translator-panel', (panel) => {
    const style = globalThis.getComputedStyle(panel);
    return {
      background: style.backgroundColor,
      radius: style.borderRadius,
      filter: style.backdropFilter,
    };
  });

async function checksNavigationAndPreferences() {
  const { version } = JSON.parse(
    readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')
  );
  const release = page.locator('#release-version');
  assert.equal(await release.textContent(), `v${version}`);
  assert.ok(
    (await release.getAttribute('href')).endsWith(`/releases/tag/v${version}`)
  );
  await page.setViewportSize({ width: 320, height: 740 });
  await page.selectOption('#quick-locale', 'de');
  await page.selectOption('#quick-scheme', 'dark');
  await page.selectOption('#quick-theme', 'glass');
  await page.waitForSelector('#ui-theme', { state: 'attached' });
  await page.goto(url);
  await page.reload();
  await page.locator('#tab-translate').waitFor();
  assert.equal(await page.getAttribute('html', 'lang'), 'de');
  assert.equal(await page.inputValue('#quick-theme'), 'glass');
  assert.equal(await page.inputValue('#quick-scheme'), 'dark');
  assert.equal(
    await page.evaluate(
      () =>
        globalThis.getComputedStyle(globalThis.document.body).backgroundImage
    ),
    'none'
  );
  await page.locator('#tab-translate').focus();
  for (const [key, tab] of [
    ['ArrowRight', 'rules'],
    ['End', 'docs'],
    ['ArrowLeft', 'standards'],
    ['Home', 'translate'],
  ]) {
    await page.keyboard.press(key);
    const selected = page.locator('[role="tab"][aria-selected="true"]:focus');
    assert.equal(await selected.getAttribute('aria-controls'), `panel-${tab}`);
    assert.equal(await selected.getAttribute('tabindex'), '0');
    assert.equal(await page.locator('[role="tabpanel"]:visible').count(), 1);
    assert.ok(
      await page.evaluate(
        () =>
          globalThis.document.documentElement.scrollWidth <=
          globalThis.innerWidth
      ),
      `overflow on ${tab}`
    );
  }
  await page.click('#settings-link');
  const panel = page.locator('#settings-panel');
  assert.equal(
    await panel
      .locator('[data-key="theme"] [data-part="value"]')
      .first()
      .textContent(),
    'Glass'
  );
  await page.keyboard.press('Escape');
  // Some ui-themes entries only define shape or opacity. Every choice
  // must still have a usable palette after its stylesheet has loaded.
  const skins = await page
    .locator('#quick-theme option')
    .evaluateAll((options) => options.map((option) => option.value));
  assert.ok(skins.includes('chat-cards'));
  for (const skin of skins) {
    await page.selectOption('#quick-theme', skin);
    await page.waitForFunction((id) => {
      const css = globalThis.document.querySelector('#ui-theme');
      return id === 'app'
        ? !css
        : css?.textContent.includes(`[data-theme="${id}"]`);
    }, skin);
    assert.ok(
      await page.evaluate(() => {
        const style = globalThis.getComputedStyle(
          globalThis.document.documentElement
        );
        return [
          'primary',
          'on-primary',
          'surface',
          'on-surface',
          'on-surface-variant',
          'outline',
        ].every((token) => style.getPropertyValue(`--color-${token}`).trim());
      }),
      `missing palette for ${skin}`
    );
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

async function changesTheSettings() {
  const app = await look();
  await page.click('#settings-link');
  const panel = page.locator('#settings-panel');
  await panel.waitFor();
  // The skin is the first choice: a listbox of @link-foundation/ui-components.
  await panel.locator('[role="combobox"]').first().click();
  await panel.locator('ui-option[data-value="glass"]').click();
  await page.waitForSelector('#ui-theme', { state: 'attached' });
  assert.equal(await page.getAttribute('html', 'data-theme'), 'glass');
  // The skin is seen, in the light and the dark scheme alike.
  await page.waitForFunction(
    (before) =>
      globalThis.getComputedStyle(
        globalThis.document.querySelector('.translator-panel')
      ).backgroundColor !== before,
    app.background
  );
  const glass = await look();
  assert.notDeepEqual(glass, app, 'the glass skin changes the panel');
  await page.emulateMedia({ colorScheme: 'dark' });
  assert.notDeepEqual(await look(), glass, 'the dark glass skin differs');
  assert.notEqual((await look()).radius, app.radius);
  await page.emulateMedia({ colorScheme: 'light' });
  // Saved for the next visit (a visit without the shared settings of the
  // first page, which come before the saved ones).
  await page.goto(url);
  await page.waitForSelector('#ui-theme', { state: 'attached' });
  await page.goto(
    `${url}#settings=(settings%20(version%201)%20(theme%20app)%20(scheme%20dark)%20(locale%20ru))`
  );
  await page.reload();
  await page.waitForFunction(
    () => globalThis.document.documentElement.lang === 'ru'
  );
  assert.equal(await page.locator('#tab-translate').textContent(), 'Перевод');
  assert.equal(await page.getAttribute('html', 'data-scheme'), 'dark');
}

// The Monaco editor, chosen in the settings: both panes, coloured from the
// meta language with the colours of the skin, and the text still
// translates.
async function editsInMonaco() {
  await page.goto(
    `${url}#settings=(settings%20(version%201)%20(theme%20app)%20(editor%20monaco))`
  );
  await page.reload();
  await page.waitForSelector('#source-text .monaco-editor', {
    timeout: 60000,
  });
  await page.waitForSelector('#target-text .monaco-editor');
  await choose('source', 'python');
  await choose('target', 'javascript');
  await page.click('#source-text .view-lines');
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText('print(gcd(48, 18))');
  await page.waitForSelector(
    '#target-text[data-value*="console.log(gcd(48, 18))"]'
  );
  // gcd is a function and 48 a number: coloured, and not alike. Monaco
  // draws the lines a moment after the text is set.
  const colour = async (word) => {
    const span = await page.waitForFunction(
      (text) =>
        [
          ...globalThis.document.querySelectorAll(
            '#target-text .view-line > span > span'
          ),
        ].find((it) => it.textContent === text),
      word
    );
    return span.evaluate((it) => globalThis.getComputedStyle(it).color);
  };
  const [fn, number] = [await colour('gcd'), await colour('48')];
  assert.notEqual(fn, number);
  assert.notEqual(fn, 'rgb(0, 0, 0)');
  const [source, target] = [
    await page.locator('#source-text').boundingBox(),
    await page.locator('#target-text').boundingBox(),
  ];
  assert.ok(Math.abs(source.height - target.height) < 1, 'equal panes');
  if (screenshot) {
    await page.screenshot({
      path: screenshot.replace(/\.png$/u, '-monaco.png'),
      fullPage: true,
    });
  }
}

// Issue 14, on a first visit (no settings): Monaco, the check boxes below
// the editors, and both editors linked through the line map.
async function linksTheEditors() {
  const fresh = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    locale: 'en-GB',
  });
  const tab = await fresh.newPage();
  const editorDownload = Promise.withResolvers();
  tab.on('pageerror', (error) => errors.push(error.message));
  try {
    await tab.route('**/assets/editor.api-*.js', async (route) => {
      await editorDownload.promise;
      await route.continue();
    });
    await tab.goto(url, { waitUntil: 'domcontentloaded' });
    await tab.locator('#translator-title').waitFor();
    assert.equal(await tab.evaluate(previewEditorsReady), false);
    editorDownload.resolve();
    await tab.waitForFunction(previewEditorsReady, undefined, {
      timeout: 60000,
    });
    assert.equal(await tab.getAttribute('html', 'data-editor'), 'monaco');
    await wrapsInFreshMonaco(tab);
    // The options are below both editors.
    const editors = await tab.locator('#target-text').boundingBox();
    for (const id of ['#mode', '#fragment', '#backend', '#word-wrap']) {
      const { y } = await tab.locator(id).boundingBox();
      assert.ok(y > editors.y + editors.height, `${id} is above the editors`);
    }
    // Comment and identifier languages on both sides, under the pickers.
    const pickers = await tab.locator('#target-language').boundingBox();
    for (const id of [
      '#comment-from',
      '#identifier-from',
      '#comment-language',
      '#identifier-language',
    ]) {
      const { y } = await tab.locator(id).boundingBox();
      assert.ok(y > pickers.y && y < editors.y, `${id} is not under a picker`);
    }

    await linkedLines(tab);
    await linkedFolding(tab);
    await linkedScrolling(tab);
    await linkedSemanticRegions(tab);
    await linkedCommentHeaders(tab);
    await linkedSublineRegions(tab);
    await linkedLanguageNames(tab);
  } finally {
    editorDownload.resolve();
    await fresh.close();
  }
}

async function wrapsInFreshMonaco(tab) {
  assert.equal(await tab.getAttribute('html', 'data-wrap'), 'true');
  assert.ok(await tab.isChecked('#word-wrap'));
  const source = `const message = "${'Long text wraps in the source editor. '.repeat(8).trimEnd()}";`;
  await typeInMonaco(tab, source);
  await tab.waitForFunction((text) => {
    const pane = globalThis.document.querySelector('#source-text');
    return (
      pane.dataset.value === text &&
      pane.querySelectorAll('.view-line').length > 1
    );
  }, source);
}

async function tracesTheGutterOnlyInDebugMode() {
  const tab = await context.newPage();
  const topic = '[universal-translator:gutter]';
  let logged = false;
  tab.on('pageerror', (error) => errors.push(error.message));
  tab.on('console', (message) => {
    if (message.text().startsWith(topic)) {
      logged = true;
    }
  });
  try {
    const clickGutter = () =>
      tab.locator('#source-text .margin').click({ position: { x: 8, y: 90 } });
    const visit = async (debug) => {
      const address = new URL(url);
      if (debug) {
        address.searchParams.set('debug', '');
      }
      address.hash = 'settings=(settings%20(version%201)%20(editor%20monaco))';
      await tab.goto(address.href);
      await tab.waitForSelector('#source-text .monaco-editor');
      await typeInMonaco(tab, 'print(1)');
    };
    await visit(false);
    // Native page selection must skip the gutter even when a selection
    // begins outside Monaco. The gutter still handles line clicks.
    const margin = tab.locator('#source-text .margin');
    assert.equal(
      await margin.evaluate(
        (element) => globalThis.getComputedStyle(element).userSelect
      ),
      'none'
    );
    await clickGutter();
    await tab.evaluate(
      () =>
        new Promise((resolve) =>
          globalThis.requestAnimationFrame(() => resolve())
        )
    );
    assert.equal(logged, false);
    await visit(true);
    const [message] = await Promise.all([
      tab.waitForEvent('console', {
        predicate: async (entry) =>
          entry.text().startsWith(topic) &&
          (await entry.args()[1].jsonValue()).event === 'pointerup',
      }),
      clickGutter(),
    ]);
    const release = await message.args()[1].jsonValue();
    assert.equal(release.pane, 'source-text');
    assert.equal(release.lines, 1);
    assert.ok(release.y > release.lastLineBottom);
  } finally {
    await tab.close();
  }
}

async function linkedLanguageNames(tab) {
  await tab.selectOption('#target-language', 'perl');
  await typeInMonaco(tab, '// Leap year in JavaScript');
  await tab.waitForSelector('#target-text[data-value*="# Leap year in Perl"]');
  for (const [pane, letters] of [
    ['source', 10],
    ['target', 4],
  ]) {
    await tab.locator(`#${pane}-text .view-line`).first().click();
    await tab.keyboard.press('End');
    for (let i = 0; i < letters; i++) {
      await tab.keyboard.press('Shift+ArrowLeft');
    }
    // A matched word covers exactly 10 and 4 monospace cells, respectively.
    await tab.waitForFunction(() => {
      const width = (name) =>
        globalThis.document
          .querySelector(`#${name}-text .selected-text`)
          ?.getBoundingClientRect().width;
      return Math.abs(width('source') / 10 - width('target') / 4) < 0.3;
    });
  }
}

async function linkedSublineRegions(tab) {
  await tab.selectOption('#source-language', 'javascript');
  await tab.selectOption('#target-language', 'python');
  await tab.selectOption('#comment-from', '');
  await tab.selectOption('#comment-language', '');
  await typeInMonaco(
    tab,
    'const first = 1; console.log(first); const second = 2; console.log(second);'
  );
  await tab.waitForSelector('#target-text[data-value*="print(second)"]');
  await tab.waitForFunction(
    () =>
      Number(
        globalThis.document.querySelector('.map-strip')?.dataset.regionMap
      ) > 4
  );
  await tab.click('#source-text .view-lines');
  await tab.keyboard.press('ControlOrMeta+Home');
  for (let at = 0; at < 67; at++) {
    await tab.keyboard.press('ArrowRight');
  }
  for (let at = 0; at < 6; at++) {
    await tab.keyboard.press('Shift+ArrowRight');
  }
  // Monaco may still be painting an earlier Shift+ArrowRight. Compare the
  // final selection with the exact identifier in both editors in one frame.
  await tab.waitForFunction(() =>
    ['source', 'target'].every((side) => {
      const pane = globalThis.document.querySelector(`#${side}-text`);
      const active = pane.querySelector('.map-region.map-active');
      const selected = pane
        .querySelector('.selected-text')
        ?.getBoundingClientRect();
      if (active?.textContent !== 'second' || !selected) {
        return false;
      }
      const name = active.getBoundingClientRect();
      return (
        Math.abs(selected.left - name.left) < 1 &&
        Math.abs(selected.right - name.right) < 1
      );
    })
  );
  assert.equal(await lineAt(tab, '#target-text', '.selected-text'), 4);
  const classes = await Promise.all(
    ['source', 'target'].map((side) =>
      tab.$eval(
        `#${side}-text .map-region.map-active`,
        (node) => node.className.match(/map-c\d/)[0]
      )
    )
  );
  assert.equal(classes[0], classes[1]);
  if (screenshot) {
    await tab.screenshot({
      path: screenshot.replace(/\.png$/u, '-regions.png'),
      fullPage: true,
    });
  }
  await checkPartialSelection(tab);
}

// Type unindented snippets, but paste complete files as a single edit.
// Typing their leading spaces after Monaco has auto-indented each line can
// wrap the mapped expression out of the editor's visible range.
async function pasteFile(tab, text) {
  await tab.click('#source-text .view-lines');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.evaluate((value) => {
    const clipboardData = new globalThis.DataTransfer();
    clipboardData.setData('text/plain', value);
    globalThis.document.activeElement.dispatchEvent(
      new globalThis.ClipboardEvent('paste', {
        clipboardData,
        bubbles: true,
        cancelable: true,
      })
    );
  }, text);
  await tab.waitForFunction(
    (source) =>
      globalThis.document.querySelector('#source-text').dataset.value ===
      source,
    text
  );
}

async function linkedSemanticRegions(tab) {
  await tab.selectOption('#source-language', 'java');
  await tab.selectOption('#target-language', 'bash');
  const source = readFileSync(
    new URL('../../translation/mapping.java', import.meta.url),
    'utf8'
  );
  await pasteFile(tab, source);
  await tab.keyboard.press('ControlOrMeta+End');
  await tab.waitForSelector('#target-text[data-value*="echo"]');
  const colours = await mappedColours(tab, [
    ['print', '#source-text', 'System.out.println'],
    ['call', '#target-text', 'fibonacci "$index"'],
    ['echo', '#target-text', 'echo "fibonacci('],
  ]);
  assert.equal(colours.print, colours.call);
  assert.equal(colours.print, colours.echo);
}

// Fortran puts the entry point before its functions. Translated comments
// share colours with the corresponding translated meaning.
async function linkedCommentHeaders(tab) {
  await tab.selectOption('#source-language', 'fortran');
  await tab.selectOption('#target-language', 'python');
  await tab.selectOption('#comment-from', 'russian');
  await tab.selectOption('#comment-language', 'english');
  await pasteFile(
    tab,
    readFileSync(
      new URL('../../translation/comment-headers.f90', import.meta.url),
      'utf8'
    )
  );
  await tab.keyboard.press('ControlOrMeta+Home');
  await tab.waitForSelector('#target-text[data-value*="# sequence"]');
  const colours = await mappedColours(tab, [
    ['file', '#source-text', '! число'],
    ['function', '#source-text', '! последовательность'],
    ['entry', '#source-text', '! итеративно'],
    ['fileTarget', '#target-text', '# number'],
    ['functionTarget', '#target-text', '# sequence'],
    ['entryTarget', '#target-text', '# iteratively'],
  ]);
  for (const key of ['file', 'function', 'entry']) {
    assert.equal(colours[key], colours[`${key}Target`]);
  }
  assert.equal(new Set(Object.values(colours)).size, 3);
}

async function mappedColours(tab, selections) {
  const mapped = await tab.waitForFunction((selections) => {
    const find = (id, text) => {
      const editor = globalThis.document.querySelector(id);
      const line = [...editor.querySelectorAll('.view-line')].find((line) =>
        line.textContent.replaceAll('\u00a0', ' ').includes(text)
      );
      if (!line) {
        return undefined;
      }
      const top = line.getBoundingClientRect().top;
      return [...editor.querySelectorAll('.map-line')]
        .find((item) => Math.abs(item.getBoundingClientRect().top - top) < 1)
        ?.className.match(/map-c\d/)?.[0];
    };
    const colours = selections.map(([key, id, text]) => [key, find(id, text)]);
    return colours.every(([, colour]) => colour) && Object.fromEntries(colours);
  }, selections);
  return mapped.jsonValue();
}

// Types a text into the source Monaco editor. Monaco indents after a
// bracket itself, so the text is given without indentation.
async function typeInMonaco(tab, text) {
  await tab.click('#source-text .view-lines');
  await tab.keyboard.press('ControlOrMeta+A');
  await tab.keyboard.press('Delete');
  await tab.keyboard.insertText(text);
}

const program = [
  '// Greets',
  'function greet(name) {',
  'if (name) {',
  'console.log("Hello " + name);',
  '}',
  'return name;',
  '}',
  'greet("World");',
  '',
].join('\n');

// The colours of the lines that match, the strip joining them, the
// selection and the group under the cursor on the other side.
async function linkedLines(tab) {
  await tab.selectOption('#target-language', 'python');
  await typeInMonaco(tab, program);
  await tab.waitForSelector('#target-text[data-value*="def greet(name):"]');
  await tab.waitForFunction(
    () =>
      globalThis.document.querySelectorAll('#target-text .map-line').length >=
        5 &&
      globalThis.document.querySelectorAll('.map-strip path').length >= 5,
    null,
    { timeout: 15000 }
  );
  assert.ok(
    (await tab.locator('#source-text .map-line').count()) >= 5,
    'the source lines are coloured'
  );
  // Line 4 (console.log) is selected: line 4 of the translation (print) is
  // selected too, and coloured the same, stronger: the group under the
  // cursor.
  await tab.click('#source-text .view-line >> nth=3');
  await tab.keyboard.press('Home');
  await tab.keyboard.press('Shift+End');
  await tab.waitForSelector('#target-text .selected-text', { timeout: 5000 });
  await tab.waitForSelector('#target-text .map-line.map-active');
  assert.equal(await lineAt(tab, '#target-text', '.selected-text'), 4);
  assert.equal(await lineAt(tab, '#target-text', '.map-line.map-active'), 4);
  assert.equal(await lineAt(tab, '#source-text', '.map-line.map-active'), 4);
  const colour = (id) =>
    tab.$eval(
      `${id} .map-line.map-active`,
      (it) => it.className.match(/map-c\d/)[0]
    );
  assert.equal(await colour('#source-text'), await colour('#target-text'));
  if (screenshot) {
    await tab.screenshot({
      path: screenshot.replace(/\.png$/u, '-mapping.png'),
    });
  }
}

// The line number beside the first element `selector` of an editor.
async function lineAt(tab, id, selector) {
  // Monaco can replace a selection while Playwright resolves an element
  // handle. Measure both the selection and its gutter in a single frame.
  const line = await tab.waitForFunction(
    ([id, selector]) => {
      const pane = globalThis.document.querySelector(id);
      const box = pane.querySelector(selector)?.getBoundingClientRect();
      if (!box) {
        return undefined;
      }
      const middle = box.top + box.height / 2;
      const number = [...pane.querySelectorAll('.line-numbers')].find(
        (item) => {
          const rect = item.getBoundingClientRect();
          return rect.top <= middle && rect.bottom >= middle;
        }
      );
      return Number(number?.textContent);
    },
    [id, selector]
  );
  return line.jsonValue();
}

// Folding the function on the left folds it on the right.
async function linkedFolding(tab) {
  await tab.locator('#target-text .codicon-folding-expanded').first().waitFor();
  const arrows = tab.locator('#source-text .codicon-folding-expanded');
  await tab.locator('#source-text .monaco-editor').hover();
  await arrows.first().click({ force: true });
  await tab.waitForSelector('#target-text .codicon-folding-collapsed', {
    timeout: 5000,
  });
  // And unfolding it unfolds it there.
  await tab
    .locator('#source-text .codicon-folding-collapsed')
    .first()
    .click({ force: true });
  await tab.waitForFunction(
    () =>
      !globalThis.document.querySelector(
        '#target-text .codicon-folding-collapsed'
      ),
    null,
    { timeout: 5000 }
  );
}

// Scrolling a long text on the left scrolls the right to the same lines.
async function linkedScrolling(tab) {
  const lines = Array.from({ length: 80 }, (_, i) => `console.log(${i});`);
  await typeInMonaco(tab, `${lines.join('\n')}\n`);
  await tab.waitForSelector('#target-text[data-value*="print(79)"]');
  // The first line number seen in an editor.
  const firstLine = (id) =>
    tab.$eval(id, (pane) => {
      const top = pane
        .querySelector('.monaco-scrollable-element')
        .getBoundingClientRect().top;
      const seen = [...pane.querySelectorAll('.line-numbers')]
        .filter((it) => it.getBoundingClientRect().top >= top - 1)
        .map((it) => Number(it.textContent));
      return Math.min(...seen);
    });
  const shadow = tab.locator('#source-text .scroll-decoration');
  assert.equal(
    await shadow.evaluate(
      (node) => globalThis.getComputedStyle(node).pointerEvents
    ),
    'none'
  );
  await tab.click('#source-text .view-line >> nth=0');
  await tab.keyboard.press('ControlOrMeta+Home');
  const box = await tab.locator('#source-text .monaco-editor').boundingBox();
  await tab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  // Monaco makes its own steps of a wheel turn: turn it until the source
  // has scrolled past a few lines, a few times at most.
  let left = await firstLine('#source-text');
  for (let turn = 0; turn < 10 && left <= 20; turn += 1) {
    await tab.mouse.wheel(0, 400);
    await tab.waitForTimeout(300);
    left = await firstLine('#source-text');
  }
  assert.ok(left > 20, `the source did not scroll (line ${left})`);
  const right = await firstLine('#target-text');
  assert.ok(Math.abs(left - right) <= 1, `lines ${left} and ${right}`);
}

try {
  await page.goto(
    `${url}?seed=7#settings=(settings%20(version%201)%20(editor%20plain))`
  );
  await page.waitForSelector('#source-language option[value="python"]', {
    state: 'attached',
  });
  await translatesBetweenVersions();
  await translatesCMacros();
  await translatesRattleContracts();
  await translatesLeanFragment();
  await detectsAndTranslatesPartially();
  await editsMetaRules();
  await editsRulesAsLinksNotation();
  await keepsTheLayoutStill();
  await wrapsLongLines();
  await changesTheLeftLanguage();
  await showsTheMetaLanguage();
  if (!translationOnly) {
    await rendersOutput();
  }
  await writesCommentsInAnotherLanguage();
  await writesTheStyleAskedFor();
  await showsRandomExamples();
  if (screenshot) {
    await page.screenshot({ path: screenshot, fullPage: true });
  }
  await savesAStandard();
  await changesTheSettings();
  await editsInMonaco();
  await checksNavigationAndPreferences();
  await page.close();
  if (!translationOnly) {
    await checkBusyExample(browser, url);
  }
  await tracesTheGutterOnlyInDebugMode();
  await linksTheEditors();
  await responsiveTranslation(browser, url, errors);
  assert.deepEqual(errors, []);
  console.log(
    'The web demo translates between languages and versions, detects the source language, translates partially, applies rules (rows and Links Notation), keeps equal panes still, wraps lines, shows the meta language, examples, standards, settings with skins, the Monaco editor by default with linked editors (line colours, selection, folding, scrolling), the options below the editors and the comment and identifier languages on both sides'
  );
} finally {
  await browser.close();
}
