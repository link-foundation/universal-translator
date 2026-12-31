#!/usr/bin/env node

import { readFileSync, readSync, realpathSync } from 'node:fs';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';

import { makeConfig } from 'lino-arguments';
import { cppMacroStrategies } from '../js/src/formal/c-macros.js';
import { questionOptions } from '../js/src/live/request.js';
import { discoverRequest } from '../js/src/questions/discovery.js';
import { liveRequest } from '../js/src/live/api.js';
import { runSync } from './sync.js';

import {
  add,
  checkEquivalence,
  checkText,
  createProgramTranslator,
  createSourceSyntaxCodec,
  createTranslationServer,
  createTranslator,
  formatMeta,
  multiply,
  nestGrammars,
  readRules,
  readSourceDocument,
  writeSourceDocument,
} from '../js/src/index.js';
import { translationLanguage } from '../js/src/translation/detect.js';
import { linoValue } from '../js/src/translation/rules-notation.js';

const COMMANDS = {
  add,
  multiply,
};

const GRAMMAR_ENGINE =
  'Set UNIVERSAL_TRANSLATOR_META_LANGUAGE to override the bundled Meta Language module';
const GRAMMAR_COMMANDS = ['encode-cst', 'decode-cst', 'translate-program'];
const TRANSLATION_COMMANDS = [
  'translate',
  'meta',
  'languages',
  'check-words',
  'coverage',
  'detect',
];
const SOURCE_COMMANDS = [
  'encode-source',
  'decode-source',
  ...GRAMMAR_COMMANDS,
  ...TRANSLATION_COMMANDS,
  'check-equivalence',
  'translate-batch',
  'translate-checked-batch',
  'sync',
];

function usage() {
  return [
    'Usage: universal-translator <command> [arguments]',
    '',
    'Commands:',
    '  add       Add two numbers',
    '  multiply  Multiply two numbers',
    '  translate <from> <to> [file|-] [--mode <mode>] [--trace] [--common-library] [--fragment] [--check-equivalence] [--question-api <api>] [--layout source|target] [--braces same-line|next-line] [--indent <n|tab>]  Translate through the meta language',
    '            --common-library prints through common-library/ calls',
    '            --fragment translates statements or definitions on their own',
    '            --comment-language <natural> translates the comments too (only them when <from> is <to>)',
    '            --comment-from <natural> names the language of the comments (detected otherwise)',
    '            --identifier-language <natural> translates the declared names too (only them, in place, when <from> is <to>)',
    '            --identifier-from <natural> names the language of the declared names (detected otherwise)',
    '            --candidates prints the candidate translations, the most probable first:',
    '            (text ...) (probability p) (frequency f) (roundTrip r) (coverage c)',
    '            --layout source|target keeps the spaces and blank lines of the source',
    '            (source, the default) or writes the layout of the target',
    '            --braces same-line|next-line puts the brace that opens a block on',
    '            the line of its statement or on a line of its own',
    '            --indent <n|tab> indents each block by n spaces or by a tab',
    '            --function-naming and --variable-naming accept camel, pascal, snake, ada or screaming-snake',
    '            <to> may name a version: python@2',
    '            Parts that cannot be translated become comments and are listed',
    '            on standard error; --all-or-nothing fails instead',
    '            --cpp-macros preserve|auto|constexpr|values|visitor|inline selects C++ macro output',
    '            The source language may be "auto" to detect it',
    '            Use "wasm" for the supported WebAssembly version 1 binary subset',
    '            Use "jvm-class" for the supported JVM class file subset',
    '            --rules <file.lino> adds source, templates, names and output rules',
    '            (indented Links Notation; JSON files are read too)',
    '  translate-program <from|cst> <to> [file|-]  Translate checked JavaScript, Rust, Lean or Rocq',
    '  meta <language> [file|-] [--json] [--shallow] [--nested] [--generalized|--specialized]  Print the typed meta program',
    '            --json prints it as JSON instead',
    '            comments and strings are read with the grammars they are written in',
    '            (prose, quoted code). --shallow leaves them as plain text.',
    '            --generalized and --specialized show the shared or source tree with concrete layout.',
    '            --nested also indents the attributes in Links Notation.',
    '  translate-batch [file|-]  Translate a JSON array of {source, from, to} as complete programs',
    '  translate-checked-batch [file|-]  Check a JSON array of {source, from, to} in literal mode',
    '  check-equivalence <from> <to> [file|-] [translation] [--json]  Check that a translation',
    '            does what its source does: both read into the same meta program once',
    '            comments, imports, blank lines, types and mutability are left out',
    '            The translation is written by the translator unless a file is given;',
    '            the exit code is 1 when they differ',
    '  coverage <language> [file|-] [--json]  Print which parts of a text can be read',
    '            as indented Links Notation; --json prints JSON',
    '  detect [file|-] [--json]  Print the most likely languages of a text, one per line',
    '            as Links Notation; --json prints JSON',
    '  encode-source <language> [file|-]  Write a Links Notation source document',
    '  decode-source [file|-]  Restore source from a Links Notation document',
    '  encode-cst <language> [file|-]  Parse source into a Meta Language CST',
    '  decode-cst [file|-]  Restore source from a Meta Language CST',
    '  languages [--json]  List language identifiers (programming, then controlled natural)',
    '  check-words <natural> [file|-]  Check text against the rules of a controlled language',
    '  sync [--root <repository>] [--manifest <file>] [--json]  Report module drift against a parity inventory',
    '  rules [file|-]  Validate and export rules from a JSON request',
    '  standards [file|-]  Read or edit a vocabulary or word standard from JSON',
    '  discover [file|-]  Verify a question against model examples in a trusted JSON request',
    '  live [file|-]  Read an editor request as JSON, translate and run both texts',
    '  execute <from> [file|-] [--backend meta|wasm|javascript] [--timeout-ms n]  Run one program and print JSON',
    '  simplify sql|graphql [file|-]  Simplify a query without executing it',
    '  serve [--port <port>] [--host <host>]  Serve GET /languages and POST /translate, /live, /execute, /simplify, /rules and /standards as JSON',
    '            PORT, HOST or a .lenv file set the defaults (8080, 0.0.0.0)',
    '',
    'A language may be a controlled natural language (english, russian,',
    'english-asd-ste100, minimal-english, ...): translate reads and writes',
    'its sentences like any programming language.',
    '',
    'Modes: context-dependent (default), literal, same-effect',
    'Omit the file or pass - to read standard input.',
    `${GRAMMAR_ENGINE} for the grammar commands.`,
    '',
    'Options:',
    '  --help     Show this help',
    '  --version  Show package version',
  ].join('\n');
}

function readVersion() {
  const packageUrl = new URL('../package.json', import.meta.url);
  const packageJson = JSON.parse(readFileSync(packageUrl, 'utf8'));
  return packageJson.version;
}

function parseNumber(value, label) {
  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    throw new Error(`${label} must be a finite number`);
  }

  return parsed;
}

// Standard input read to its end. A pipe may be non-blocking, so a read
// can fail with EAGAIN before the writer has written: wait a little and
// read again (readFileSync(0) gives up there).
export function readStandardInput(read = readSync) {
  const chunks = [];
  const buffer = Buffer.alloc(1 << 16);
  const pause = new Int32Array(new SharedArrayBuffer(4));
  for (;;) {
    let count;
    try {
      count = read(0, buffer, 0, buffer.length, null);
    } catch (error) {
      if (error.code === 'EAGAIN') {
        Atomics.wait(pause, 0, 0, 10);
        continue;
      }
      if (error.code === 'EOF') {
        break;
      }
      throw error;
    }
    if (count === 0) {
      break;
    }
    chunks.push(Buffer.from(buffer.subarray(0, count)));
  }
  return Buffer.concat(chunks);
}

function readBytes(file) {
  return file === '-' || file === undefined
    ? readStandardInput()
    : readFileSync(file);
}

function readSource(file) {
  return new globalThis.TextDecoder('utf-8', {
    fatal: true,
    ignoreBOM: true,
  }).decode(readBytes(file));
}

// Options with a value, and the translation option each one sets.
const valueOptions = {
  '--mode': 'mode',
  '--cpp-macros': 'cppMacros',
  '--comment-language': 'commentLanguage',
  '--comment-from': 'commentFrom',
  '--identifier-language': 'identifierLanguage',
  '--identifier-from': 'identifierFrom',
  '--question-api': 'questionApi',
  '--layout': 'layout',
  '--braces': 'braces',
  '--indent': 'indent',
  '--function-naming': 'functionNaming',
  '--variable-naming': 'variableNaming',
};

// Options without a value, and the translation option each one turns on.
const flagOptions = {
  '--trace': 'trace',
  '--common-library': 'commonLibrary',
  '--fragment': 'fragment',
  '--all-or-nothing': 'allOrNothing',
  '--check-equivalence': 'checkEquivalence',
  '--candidates': 'candidates',
};

function setTranslationOption(options, key, argument, value) {
  if (!value || value.startsWith('-') || options[key] !== undefined) {
    throw new Error(`Expected a single value for ${argument}`);
  }
  if (key === 'cppMacros' && !cppMacroStrategies.includes(value)) {
    throw new Error(`Unknown C++ macro strategy: ${value}`);
  }
  options[key] = value;
}

function translationArguments(
  args,
  values = valueOptions,
  flags = flagOptions
) {
  const options = {};
  let file;
  for (let index = 0; index < args.length; index++) {
    const argument = args[index];
    if (Object.hasOwn(flags, argument)) {
      options[flags[argument]] = true;
    } else if (argument === '--rules') {
      const value = args[++index];
      if (!value || options.rules !== undefined) {
        throw new Error('Expected a single rules file for --rules');
      }
      options.rules = readRules(readFileSync(value, 'utf8'));
    } else if (Object.hasOwn(values, argument)) {
      const key = values[argument];
      const value = args[++index];
      setTranslationOption(options, key, argument, value);
    } else if (
      file === undefined &&
      (argument === '-' || !argument.startsWith('-'))
    ) {
      file = argument;
    } else {
      throw new Error(`Unexpected argument ${argument}`);
    }
  }
  return { file, options };
}

function languageList(translator, json) {
  const languages = translator.languages();
  const naturalLanguages = translator.naturalLanguages();
  if (json) {
    return `${JSON.stringify({ languages, naturalLanguages })}\n`;
  }
  const lines = [
    ...languages.map(({ id, label }) => `${id}\t${label}`),
    ...naturalLanguages.map(({ id, label }) => `${id}\t${label} (natural)`),
  ];
  return lines.map((line) => `${line}\n`).join('');
}

function checkWords(text, language) {
  const problems = checkText(text, language);
  if (problems.length) {
    throw new Error(problems.join('\n'));
  }
  return `The text keeps the rules of ${language}\n`;
}

const binaryTranslation = new Map([
  [
    'wasm',
    [
      'translateWasm',
      'WebAssembly binary translation requires a complete module and one reading',
    ],
  ],
  [
    'jvm-class',
    [
      'translateJvmClass',
      'JVM class translation requires a complete class and one reading',
    ],
  ],
]);

function validateWholeProgram(options, binary) {
  if (options.fragment || options.candidates) {
    if (options.checkEquivalence) {
      throw new Error('--check-equivalence requires one complete program');
    }
    if (binary) {
      throw new Error(binary[1]);
    }
  }
}

function checkedOutput(translator, source, from, to, options) {
  const result = checkEquivalence(translator, { source, from, to, options });
  if (!result.equivalent) {
    throw new Error(
      `Ontology read-back differs: ${JSON.stringify(result.differences)}`
    );
  }
  return result.translation;
}

function translateBatch(input, checked) {
  const tasks = JSON.parse(input);
  const fields = ['source', 'from', 'to'];
  if (
    !Array.isArray(tasks) ||
    tasks.some((task) => fields.some((key) => typeof task?.[key] !== 'string'))
  ) {
    throw new Error('Expected an array of {source, from, to} strings');
  }
  const translator = createTranslator();
  return tasks.map(({ source, from, to }) => {
    try {
      const translation = checked
        ? checkedOutput(translator, source, from, to, { mode: 'literal' })
        : translator.translate(source, from, to);
      return { translation };
    } catch (error) {
      return { error: error.message };
    }
  });
}

// --fragment translates statements, definitions or a
// whole program into the same kind of fragment. By default every part that
// can be translated is, and the others are marked and listed on standard
// error; --all-or-nothing throws at the first part it cannot read.
function translateCommand(
  translator,
  { from, to, file, options },
  { read, write, stderr }
) {
  const settings = {
    mode: options.mode,
    cppMacros: options.cppMacros,
    commonLibrary: options.commonLibrary,
    fragment: options.fragment,
    commentLanguage: options.commentLanguage,
    commentFrom: options.commentFrom,
    identifierLanguage: options.identifierLanguage,
    identifierFrom: options.identifierFrom,
    ...questionOptions(options),
    layout: options.layout,
    braces: options.braces,
    indent: options.indent,
    functionNaming: options.functionNaming,
    variableNaming: options.variableNaming,
  };
  const binary = binaryTranslation.get(from);
  validateWholeProgram(options, binary);
  function writeChecked(source, language) {
    write(checkedOutput(translator, source, language, to, settings));
  }
  if (binary) {
    const [method] = binary;
    if (options.checkEquivalence) {
      writeChecked(readBytes(file), from);
    } else {
      write(translator[method](readBytes(file), to, settings));
    }
    return;
  }
  const source = read(file);
  const { language, detected } = translationLanguage(
    translator,
    source,
    from,
    to,
    options
  );
  if (detected) {
    stderr(`Detected language: ${detected}`);
  }
  if (options.checkEquivalence) {
    writeChecked(source, language);
    return;
  }
  if (options.candidates) {
    write(
      candidatesReport(translator, [source, language, to], options, settings)
    );
    return;
  }
  if (options.allOrNothing) {
    const translation = options.fragment
      ? translator.translateFragment
      : translator.translate;
    write(translation(source, language, to, settings));
    return;
  }
  const result = translator.translatePartial(source, language, to, settings);
  write(result.text);
  if (!result.complete) {
    stderr(
      `Translated ${result.readLines} of ${result.lines} lines; ${result.errors.length} part(s) could not be translated:`
    );
    for (const { line, endLine, message } of result.errors) {
      stderr(
        `  ${endLine > line ? `lines ${line}-${endLine}` : `line ${line}`}: ${message}`
      );
    }
  }
}

// A record as one line of links: (field value) (field value) ...
const linoLinks = (record) =>
  Object.entries(record)
    .map(([field, value]) => `(${field} ${linoValue(value)})`)
    .join(' ');

// A report as indented Links Notation: every field is unique, so it is
// "name: value"; a list gets one record per line under its name, and an
// empty list writes nothing.
function linoReport(report) {
  const lines = [];
  for (const [field, value] of Object.entries(report)) {
    if (!Array.isArray(value)) {
      lines.push(`${field}: ${linoValue(value)}`);
    } else if (value.length) {
      lines.push(`${field}:`, ...value.map((item) => `  ${linoLinks(item)}`));
    }
  }
  return lines.length ? `${lines.join('\n')}\n` : '';
}

// What `translate --candidates` prints: one candidate per line, the most
// probable first.
function candidatesReport(translator, [source, from, to], options, settings) {
  if (options.allOrNothing || options.fragment) {
    throw new Error('--candidates takes no --all-or-nothing or --fragment');
  }
  return translator
    .translateCandidates(source, from, to, settings)
    .map((candidate) => `${linoLinks(candidate)}\n`)
    .join('');
}

const jsonReport = (value) => `${JSON.stringify(value, null, 2)}\n`;

// What `coverage` prints: the summary and where each part starts and ends.
function coverageReport({ parts, ...summary }, { json }) {
  const located = parts.map((part) => {
    const rest = { ...part };
    delete rest.source;
    return rest;
  });
  const report = { ...summary, parts: located };
  return json ? jsonReport(report) : linoReport(report);
}

// What `check-equivalence` prints; it fails when the two differ.
function equivalenceReport(translator, [from, to, file, translation], options) {
  const result = checkEquivalence(translator, {
    source: binaryTranslation.has(from) ? readBytes(file) : options.read(file),
    from,
    to,
    ...(translation === undefined
      ? {}
      : { translation: options.read(translation) }),
  });
  const report = {
    equivalent: result.equivalent,
    metaLines: result.metaLines,
    differences: result.differences,
  };
  options.write(options.json ? jsonReport(report) : linoReport(report));
  if (!result.equivalent) {
    throw new Error(
      `The ${to} translation does not do what the ${from} source does`
    );
  }
}

// What `detect` prints: the likeliest languages first, one per line.
const detectionReport = (detections, { json }) =>
  json
    ? jsonReport(detections)
    : detections.map((detection) => `${linoLinks(detection)}\n`).join('');

// The commands that read a text in a language: what each one writes.
const textCommands = {
  'check-words': (translator, text, from) => checkWords(text, from),
  meta: (translator, text, from, { json, nested, shallow, form }) => {
    if (form) {
      const shown = translator.toMeta(text, from, { form });
      return json
        ? jsonReport(shown)
        : formatMeta(shown, { nested, form, layout: true });
    }
    const meta = translator.toMeta(text, from);
    const shown = shallow ? meta : nestGrammars(meta, from, translator);
    return json ? jsonReport(shown) : formatMeta(shown, { nested });
  },
  coverage: (translator, text, from, { json }) =>
    coverageReport(translator.parsePartial(text, from), { json }),
};

// --trace reports every pipeline stage as JSON, so a translation can be
// followed rule layer by rule layer.
const translatorFor = ({ trace, rules = {} }, stderr) =>
  createTranslator({
    ...(trace
      ? { trace: (stage, tree) => stderr(`[${stage}] ${JSON.stringify(tree)}`) }
      : {}),
    rules,
  });

// The report flags of a command and the arguments without them. Only the
// reports take --json; every other command reads it as a file name.
function reportFlags(command, allArgs) {
  const json =
    ['meta', 'coverage', 'detect', 'check-equivalence', 'languages'].includes(
      command
    ) && allArgs.includes('--json');
  const nested = command === 'meta' && allArgs.includes('--nested');
  const shallow = command === 'meta' && allArgs.includes('--shallow');
  const selected =
    command === 'meta'
      ? ['generalized', 'specialized'].filter((name) =>
          allArgs.includes(`--${name}`)
        )
      : [];
  if (selected.length > 1) {
    throw new Error('Choose one Meta form');
  }
  const [form] = selected;
  const args = allArgs.filter(
    (arg) =>
      !(form && arg === `--${form}`) &&
      !(json && arg === '--json') &&
      !(nested && arg === '--nested') &&
      !(shallow && arg === '--shallow')
  );
  return { json, nested, shallow, form, args };
}

// check-equivalence <from> <to> [file|-] [translation] [--json]
function runEquivalence(allArgs, read, write) {
  const { json, args } = reportFlags('check-equivalence', allArgs);
  if (args.length < 2 || args.length > 4) {
    throw new Error(usage());
  }
  equivalenceReport(createTranslator(), args, { read, write, json });
}

function runTranslation(command, allArgs, io) {
  const { read, write, stderr } = io;
  const { json, nested, shallow, form, args } = reportFlags(command, allArgs);
  const [from, to, ...trailing] = args;
  const { file, options = {} } =
    command === 'translate' ? translationArguments(trailing) : {};
  const translator = translatorFor(options, stderr);
  const textCommand = textCommands[command];
  if (command === 'languages' && args.length === 0) {
    write(languageList(translator, json));
  } else if (textCommand && from && args.length <= 2) {
    write(
      textCommand(translator, read(to), from, { json, nested, shallow, form })
    );
  } else if (command === 'detect' && args.length <= 1) {
    write(detectionReport(translator.detectLanguage(read(from)), { json }));
  } else if (command === 'translate' && from && to) {
    translateCommand(translator, { from, to, file, options }, io);
  } else {
    throw new Error(usage());
  }
}

// The server is configured like the other link-foundation tools: an
// option wins over the PORT and HOST variables, which win over a .lenv file.
export function serveConfiguration(
  args,
  { env = process.env, cwd = process.cwd() } = {}
) {
  const { port, host } = makeConfig({
    argv: ['node', 'universal-translator', ...args],
    env: { values: { ...env }, autoMap: true },
    cwd,
    yargs: ({ yargs }) =>
      yargs
        .exitProcess(false)
        .help(false)
        .version(false)
        .strict()
        .fail((message, error) => {
          throw error ?? new Error(message);
        })
        .option('port', { type: 'number', default: 8080 })
        .option('host', { type: 'string', default: '0.0.0.0' }),
  });
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('The port must be an integer from 0 to 65535');
  }
  return { port, host };
}

function startServer({ port, host }, stdout) {
  const server = createTranslationServer();
  server.listen(port, host, () => {
    stdout(`Listening on http://${host}:${server.address().port}`);
  });
  return server;
}

function runGrammarCommand(command, args, read, write, grammarEngine) {
  if (!grammarEngine) {
    throw new Error('Expected the Meta Language grammar engine');
  }
  const [from, to, file] = args;
  const codec = createSourceSyntaxCodec(grammarEngine.LinkNetwork);
  if (command === 'encode-cst' && from && args.length <= 2) {
    write(codec.write(from, read(to)));
  } else if (command === 'decode-cst' && args.length <= 1) {
    write(codec.read(read(from)).source);
  } else if (
    command === 'translate-program' &&
    from &&
    to &&
    args.length <= 3
  ) {
    const input = read(file);
    const document =
      from === 'cst' ? codec.read(input) : { language: from, source: input };
    write(createProgramTranslator(grammarEngine).translate(document, to));
  } else {
    throw new Error(usage());
  }
}

function runSourceCommand(
  command,
  args,
  { read, write, stderr, grammarEngine }
) {
  if (command === 'sync') {
    return runSync(args, { write, stderr });
  }
  const [language, file] = args;
  if (command === 'encode-source' && language && args.length <= 2) {
    write(`${writeSourceDocument(language, read(file))}\n`);
  } else if (command === 'decode-source' && args.length <= 1) {
    write(readSourceDocument(read(language)).source);
  } else if (GRAMMAR_COMMANDS.includes(command)) {
    runGrammarCommand(command, args, read, write, grammarEngine);
  } else if (TRANSLATION_COMMANDS.includes(command)) {
    runTranslation(command, args, { read, write, stderr });
  } else if (
    ['translate-batch', 'translate-checked-batch'].includes(command) &&
    args.length <= 1
  ) {
    write(
      `${JSON.stringify(translateBatch(read(language), command === 'translate-checked-batch'))}\n`
    );
  } else if (command === 'check-equivalence') {
    runEquivalence(args, read, write);
  } else {
    throw new Error(usage());
  }
  return 0;
}

async function runLiveCommand(command, args, { read, write }) {
  const [language, ...rest] = args;
  let request;
  if (
    ['discover', 'live', 'rules', 'standards'].includes(command) &&
    args.length <= 1
  ) {
    request = JSON.parse(read(language));
  } else if (command === 'simplify' && language && rest.length <= 1) {
    request = { language, source: read(rest[0]) };
  } else if (command === 'execute' && language) {
    const { file, options } = translationArguments(
      rest,
      {
        '--backend': 'backend',
        '--timeout-ms': 'timeoutMs',
      },
      {}
    );
    if (options.timeoutMs !== undefined) {
      options.timeoutMs = Number(options.timeoutMs);
    }
    request = { from: language, source: read(file), ...options };
  } else {
    throw new Error(usage());
  }
  const result =
    command === 'discover'
      ? await discoverRequest(request)
      : await liveRequest(command, request, { allowRegexRules: true });
  write(command === 'simplify' ? result.output : `${JSON.stringify(result)}\n`);
  return result.error ? 1 : 0;
}

function runArithmetic(command, left, right, { stdout, stderr }) {
  if (!Object.hasOwn(COMMANDS, command)) {
    stderr(`Unknown command: ${command}`);
    stderr(usage());
    return 1;
  }
  const operation = COMMANDS[command];
  const leftNumber = parseNumber(left, 'left');
  const rightNumber = parseNumber(right, 'right');
  stdout(String(operation(leftNumber, rightNumber)));
  return 0;
}

export function runCli(
  argv,
  {
    stderr = console.error,
    stdout = console.log,
    read = readSource,
    write = stdout,
    grammarEngine,
    serve = startServer,
  } = {}
) {
  const [command, left, right] = argv;

  if (!command || ['--help', '-h'].includes(command)) {
    stdout(usage());
    return 0;
  }

  if (command === '--version' || command === '-v') {
    stdout(readVersion());
    return 0;
  }

  try {
    if (
      [
        'discover',
        'live',
        'execute',
        'simplify',
        'rules',
        'standards',
      ].includes(command)
    ) {
      return runLiveCommand(command, argv.slice(1), { read, write }).catch(
        (error) => {
          stderr(error.message);
          return 1;
        }
      );
    }
    if (command === 'serve') {
      serve(serveConfiguration(argv.slice(1)), stdout);
      return 0;
    }
    if (SOURCE_COMMANDS.includes(command)) {
      return runSourceCommand(command, argv.slice(1), {
        read,
        write,
        stderr,
        grammarEngine,
      });
    }
    return runArithmetic(command, left, right, { stdout, stderr });
  } catch (error) {
    stderr(error.message);
    return 1;
  }
}

function isCliEntryPoint() {
  if (!process.argv[1]) {
    return false;
  }

  try {
    return (
      realpathSync(process.argv[1]) ===
      realpathSync(fileURLToPath(import.meta.url))
    );
  } catch {
    return false;
  }
}

async function cliGrammarEngine(command, moduleFile) {
  if (!GRAMMAR_COMMANDS.includes(command)) {
    return undefined;
  }
  if (moduleFile) {
    return import(pathToFileURL(moduleFile).href);
  }
  const [{ LinkNetwork }, { translateProgram }] = await Promise.all([
    import('../vendor/meta-language-grammar/src/network.js'),
    import('../vendor/meta-language-grammar/src/program-translation.js'),
  ]);
  return { LinkNetwork, translateProgram };
}

if (isCliEntryPoint()) {
  // A reader that stops early (`| head`) closes the pipe: stop quietly, as
  // other command line tools do.
  process.stdout.on('error', (error) => {
    if (error.code === 'EPIPE') {
      process.exit(process.exitCode ?? 0);
    }
    throw error;
  });
  try {
    const grammarEngine = await cliGrammarEngine(
      process.argv[2],
      process.env.UNIVERSAL_TRANSLATOR_META_LANGUAGE
    );
    process.exitCode = await runCli(process.argv.slice(2), {
      grammarEngine,
      write: (output) => process.stdout.write(output),
    });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
