#!/usr/bin/env node
import {
  productionCoverage,
  validateCatalogCoverage,
  writeProductionCoverage,
} from './grammar-production-coverage.mjs';
import { restrictIdentifiers } from './scalar-keywords.mjs';
import { composeRocqGrammar } from './rocq-grammar.mjs';
import { importNasmGrammar } from './nasm-grammar.mjs';
import { importCilGrammar } from './cil-grammar.mjs';
import { importScalaTreeSitterGrammar } from './scala-tree-sitter-grammar.mjs';
import { importPerlTreeSitterGrammar } from './perl-tree-sitter-grammar.mjs';
import { importBashTreeSitterGrammar } from './bash-tree-sitter-grammar.mjs';
import { importRubyTreeSitterGrammar } from './ruby-tree-sitter-grammar.mjs';
import { importVbTreeSitterGrammar } from './vb-tree-sitter-grammar.mjs';
import { importSwiftTreeSitterGrammar } from './swift-tree-sitter-grammar.mjs';
import { importKotlinTreeSitterGrammar } from './kotlin-tree-sitter-grammar.mjs';
import { importNimTreeSitterGrammar } from './nim-tree-sitter-grammar.mjs';
import { importMatlabTreeSitterGrammar } from './matlab-tree-sitter-grammar.mjs';
import { importGameMakerGrammar } from './gml-grammar.mjs';
import { importJasminGrammar } from './jasmin-grammar.mjs';
import { importFortranTreeSitterGrammar } from './fortran-tree-sitter-grammar.mjs';
import { importPhpTreeSitterGrammar } from './php-tree-sitter-grammar.mjs';
import { importCSharpTreeSitterGrammar } from './csharp-tree-sitter-grammar.mjs';
import { importRTreeSitterGrammar } from './r-tree-sitter-grammar.mjs';
import { artifact, safeName } from './grammar-cache.mjs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from './tree-sitter-native.mjs';
import { createGrammarWorkspace, grammarEngine } from '../js/src/index.js';
import { importAntlrParts } from './antlr-grammar.mjs';
import {
  importTreeSitterData,
  readTreeSitterData,
} from '../js/src/grammar/tree-sitter-data.js';
import { importParserGenerator } from './parser-generator-grammar.mjs';
import { importPegjsGrammar } from './pegjs-grammar.mjs';
import { importCppTreeSitterGrammar } from './cpp-tree-sitter-grammar.mjs';
import { importDartTreeSitterGrammar } from './dart-tree-sitter-grammar.mjs';
import { importGnuAssemblyGrammar } from './gnu-assembly-grammar.mjs';
import { importDTreeSitterGrammar } from './d-tree-sitter-grammar.mjs';
import { importJuliaTreeSitterGrammar } from './julia-tree-sitter-grammar.mjs';
import { importPythonTreeSitterGrammar } from './python-tree-sitter-grammar.mjs';
import { importLuaTreeSitterGrammar } from './lua-tree-sitter-grammar.mjs';
import {
  composeEcmaScriptGrammar,
  importEcmaScriptGrammar,
} from './ecmascript-tree-sitter-grammar.mjs';
import {
  composeRustGrammar,
  importRustTreeSitterGrammar,
} from './rust-tree-sitter-grammar.mjs';
import { importSqlTreeSitterGrammar } from './sql-tree-sitter-grammar.mjs';

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

const generatedNames = new Set([
  'executable.lino',
  'production-coverage.lino',
  'production-mapping.lino',
  'translator.LICENSE',
  'source.json',
  'conversion.json',
  'grammar-data.lino',
  'node-types-data.lino',
]);

function treeSitterDiagnostics(source) {
  const grammar = JSON.parse(source);
  const fields = Object.keys(grammar).filter(
    (key) => !['name', 'rules', 'extras'].includes(key)
  );
  // Retain generator features independently from the native lowering report.
  const features = new Set();
  const pending = Object.values(grammar.rules);
  while (pending.length) {
    const value = pending.pop();
    if (!value || typeof value !== 'object') {
      continue;
    }
    if (
      value.type &&
      ![
        'BLANK',
        'STRING',
        'SYMBOL',
        'SEQ',
        'CHOICE',
        'REPEAT',
        'REPEAT1',
      ].includes(value.type)
    ) {
      features.add(value.type);
    }
    pending.push(...Object.values(value));
  }
  return {
    generatorFields: fields.sort(),
    expressionFeatures: [...features].sort(),
  };
}

async function preserveTreeSitter(source, nodes, directory) {
  if (nodes === undefined) {
    throw new Error('Missing node-types artifact');
  }
  const data = importTreeSitterData(source, nodes);
  const copy = readTreeSitterData(data.grammar, data.nodeTypes);
  if (
    !isDeepStrictEqual(copy, {
      grammar: JSON.parse(source),
      nodeTypes: JSON.parse(nodes),
    })
  ) {
    throw new Error('Generator data round-trip changed');
  }
  await writeFile(join(directory, 'grammar-data.lino'), data.grammar);
  await writeFile(join(directory, 'node-types-data.lino'), data.nodeTypes);
}

function requireLicense(entry, inputs) {
  if (!entry.license || !inputs.has(entry.license)) {
    throw new Error('Missing license artifact');
  }
}

function grammarParts(entry, inputs) {
  const parts = [];
  for (const name of entry.parts ?? [entry.source]) {
    if (!inputs.has(name)) {
      throw new Error(`Missing grammar artifact ${name}`);
    }
    parts.push(inputs.get(name));
  }
  requireLicense(entry, inputs);
  return parts;
}

const ecmaCorrections = [
  {
    rule: 'identifier',
    issue: 'https://github.com/link-foundation/meta-language/issues/271',
  },
  {
    rule: 'export_statement',
    issue: 'https://github.com/link-foundation/meta-language/issues/275',
  },
];

export async function prepareLinks(entry, source, result = {}) {
  if (entry.id === 'rocq') {
    result.diagnostics = {
      syntaxCorrections: [
        {
          rule: 'unary_minus',
          issue: 'https://github.com/link-foundation/meta-language/issues/274',
        },
      ],
    };
    return { ...entry, source: await composeRocqGrammar(source) };
  }
  if (['native-javascript', 'native-typescript'].includes(entry.id)) {
    result.diagnostics = { syntaxCorrections: ecmaCorrections };
    return { ...entry, source: await composeEcmaScriptGrammar(source) };
  }
  if (entry.id === 'native-rust') {
    result.diagnostics = {
      syntaxCorrections: [
        {
          rule: 'raw_string_literal',
          issue: 'https://github.com/link-foundation/meta-language/issues/270',
        },
      ],
    };
    return { ...entry, source: await composeRustGrammar(source) };
  }
  return { ...entry, source };
}

const scannerImporters = new Map([
  ['gas', importGnuAssemblyGrammar],
  ['nasm', importNasmGrammar],
  ['arm64', importGnuAssemblyGrammar],
  ['dart', importDartTreeSitterGrammar],
  ['d', importDTreeSitterGrammar],
  ['julia', importJuliaTreeSitterGrammar],
  ['python', importPythonTreeSitterGrammar],
  ['scala', importScalaTreeSitterGrammar],
  ['perl', importPerlTreeSitterGrammar],
  ['bash', importBashTreeSitterGrammar],
  ['ruby', importRubyTreeSitterGrammar],
  ['vb', importVbTreeSitterGrammar],
  ['swift', importSwiftTreeSitterGrammar],
  ['kotlin', importKotlinTreeSitterGrammar],
  ['nim', importNimTreeSitterGrammar],
  ['matlab', importMatlabTreeSitterGrammar],
  ['fortran', importFortranTreeSitterGrammar],
  ['php', importPhpTreeSitterGrammar],
  ['csharp', importCSharpTreeSitterGrammar],
  ['r', importRTreeSitterGrammar],
]);

function importGeneratorSyntax({ format, id }, source, inputs) {
  if (format === 'bison' && id === 'cil') {
    return importCilGrammar(source, inputs);
  }
  if (format === 'pegjs') {
    return id === 'gml'
      ? importGameMakerGrammar(source)
      : importPegjsGrammar(source);
  }
  if (format === 'java-cup' && id === 'jvm') {
    return importJasminGrammar(source, inputs);
  }
  return importParserGenerator(source, format);
}

function componentSource(component, entry, inputs) {
  const source = grammarParts(
    { ...component, license: component.license ?? entry.license },
    inputs
  ).join('\n');
  if (component.reserved === undefined) {
    return source;
  }
  if (component.format !== 'links' || !inputs.has(component.reserved)) {
    throw new Error('Expected a Links lexicon and a reserved word artifact');
  }
  return restrictIdentifiers(source, inputs.get(component.reserved));
}

function prepareComposition(entry, inputs, result) {
  const { language, edition = '', components, substitutions } = entry;
  if (
    !Array.isArray(components) ||
    components.length < 2 ||
    !inputs.has(substitutions)
  ) {
    throw new Error(
      'Expected multiple grammar components and a substitution artifact'
    );
  }
  requireLicense(entry, inputs);
  const workspace = createGrammarWorkspace();
  const ids = new Set();
  for (const component of components) {
    if (!safeName(component.id) || ids.has(component.id)) {
      throw new Error(`Invalid or duplicate component ${component.id}`);
    }
    ids.add(component.id);
    if (
      (component.language ?? language) !== language ||
      (component.edition ?? edition) !== edition
    ) {
      throw new Error('Cannot compose across languages or editions');
    }
    const source = componentSource(component, entry, inputs);
    workspace.import({ ...component, language, edition, source });
  }
  const {
    groups: [group],
    failures,
  } = workspace.merge({
    requiredEquivalences: entry.requiredEquivalences,
  });
  result.diagnostics = {
    components: group.sources,
    componentLicenses: Object.fromEntries(
      components.map(({ id, license }) => [id, license ?? entry.license])
    ),
    substitutions,
    shared: group.decisions
      .filter(({ kind }) => kind === 'merged')
      .map(({ name, members }) => ({ name, members })),
    alternatives: group.alternatives,
    failures,
  };
  if (failures.length) {
    throw new Error('Unresolved required grammar equivalence');
  }
  const grammar = workspace.compose(inputs.get(substitutions), {
    language,
    edition,
  });
  const source = grammarEngine.renderGrammarLinks(grammar);
  const restored = grammarEngine.parseGrammarLinks(source);
  if (!isDeepStrictEqual(restored.normalized(), grammar.normalized())) {
    throw new Error('Composed grammar round-trip changed');
  }
  return { ...entry, format: 'links', source };
}

async function prepareGrammar(entry, inputs, directory, result) {
  if (entry.format === 'composition') {
    return prepareComposition(entry, inputs, result);
  }
  const parts = grammarParts(entry, inputs);
  const source = parts.join('\n');
  if (entry.format === 'antlr') {
    const native = await importAntlrParts(entry, parts);
    result.diagnostics = native.diagnostics;
    result.lowering = native.report;
    return { ...entry, format: 'links', source: native.links };
  }
  if (['bison', 'java-cup', 'pegjs'].includes(entry.format)) {
    const native = await importGeneratorSyntax(entry, source, inputs);
    result.diagnostics = native.diagnostics;
    result.lowering = native.lowering;
    return { ...entry, format: 'links', source: native.links };
  }
  if (entry.format === 'links') {
    return prepareLinks(entry, source, result);
  }
  if (entry.format !== 'tree-sitter-json') {
    return { ...entry, source };
  }
  await preserveTreeSitter(source, inputs.get(entry.nodeTypes), directory);
  result.diagnostics = treeSitterDiagnostics(source);
  const importWithScanners = scannerImporters.get(entry.id);
  if (importWithScanners) {
    const native = await importWithScanners(source, entry.id);
    result.lowering = native.report;
    return { ...entry, format: 'links', source: native.links };
  }
  if (['javascript', 'typescript'].includes(entry.id)) {
    const native = await importEcmaScriptGrammar(source, entry.id);
    result.diagnostics.syntaxCorrections = ecmaCorrections;
    result.lowering = native.report;
    return { ...entry, format: 'links', source: native.links };
  }
  if (entry.id === 'rust') {
    const native = await importRustTreeSitterGrammar(source);
    result.diagnostics.syntaxCorrections = [
      {
        rule: 'raw_string_literal',
        issue: 'https://github.com/tree-sitter/tree-sitter-rust/issues/325',
      },
    ];
    result.lowering = native.report;
    return { ...entry, format: 'links', source: native.links };
  }
  if (entry.id === 'lua') {
    const native = importLuaTreeSitterGrammar(source);
    result.lowering = native.report;
    result.diagnostics.syntaxCorrections = [
      {
        rule: '_block_string_start',
        issue:
          'https://github.com/tree-sitter-grammars/tree-sitter-lua/pull/83',
      },
    ];
    return { ...entry, format: 'links', source: native.links };
  }
  if (entry.id === 'cpp') {
    const native = importCppTreeSitterGrammar(source);
    result.lowering = native.report;
    result.diagnostics.syntaxCorrections = [
      {
        rule: 'raw_string_literal',
        issue: 'https://github.com/tree-sitter/tree-sitter-cpp/issues/371',
      },
      {
        rule: 'raw_string_literal',
        issue: 'https://github.com/tree-sitter/tree-sitter-cpp/issues/390',
      },
    ];
    return { ...entry, format: 'links', source: native.links };
  }
  if (entry.id === 'sql') {
    const native = importSqlTreeSitterGrammar(source);
    result.lowering = native.report;
    result.diagnostics.syntaxCorrections = [
      {
        rule: '_select_body',
        issue: 'https://github.com/derekstride/tree-sitter-sql/issues/438',
      },
      {
        rule: 'function_body',
        issue: 'https://github.com/derekstride/tree-sitter-sql/issues/409',
      },
      {
        rule: '_dollar_quoted_string',
        issue: 'https://github.com/derekstride/tree-sitter-sql/issues/434',
      },
      {
        rule: '_dollar_quoted_string_start_tag',
        issue: 'https://github.com/derekstride/tree-sitter-sql/issues/435',
      },
      {
        rule: '_function_return',
        issue: 'https://github.com/derekstride/tree-sitter-sql/issues/436',
      },
      {
        rule: 'create_function',
        issue: 'https://github.com/derekstride/tree-sitter-sql/issues/437',
      },
    ];
    return { ...entry, format: 'links', source: native.links };
  }
  const native = importTreeSitterNative(source);
  result.lowering = native.report;
  return { ...entry, format: 'links', source: renderTreeSitterNative(native) };
}

function describeConversion(grammar, lowering) {
  const undefinedRules = grammar.undefinedNonterminals();
  const incomplete =
    undefinedRules.length ||
    (lowering &&
      (lowering.unsupported.length || lowering.approximations.length));
  return {
    status: incomplete ? 'incomplete' : 'converted',
    lowering,
    startRule: grammar.startRule()?.name,
    rules: grammar.rules.size,
    undefinedRules,
    externalTokens: grammar.externalTokens(),
    importNotes: [...grammar.rules.values()]
      .filter((rule) => rule.doc)
      .map(({ name, doc }) => ({ name, doc })),
  };
}

function correctNativeGoIdentifier(grammar, source) {
  const native = importTreeSitterNative(source);
  const fixed = grammarEngine.parseGrammarLinks(renderTreeSitterNative(native));
  const identifier = grammar.rule('identifier');
  const expression = fixed.rule('identifier')?.expression;
  if (
    native.report.unsupported.length ||
    native.report.approximations.length ||
    identifier?.kind !== 'token' ||
    expression?.kind !== 'predicate' ||
    expression.item.kind !== 'token' ||
    !isDeepStrictEqual(expression.item.item, identifier.expression)
  ) {
    throw new Error('The pinned Go identifier rule changed');
  }
  grammar.rules.set('identifier', Object.freeze({ ...identifier, expression }));
}

/** Compile pinned sources serially. A failure never hides subsequent sources. */
export async function importGrammarCatalog(
  catalog,
  output,
  fetchResponse = fetch,
  token
) {
  const ids = new Set();
  for (const entry of catalog.sources) {
    if (!safeName(entry.id) || ids.has(entry.id)) {
      throw new Error(`Invalid or duplicate grammar id ${entry.id}`);
    }
    ids.add(entry.id);
  }
  await mkdir(output, { recursive: true });
  const contributions = await readFile(
    new URL('../data/grammars/LICENSE', import.meta.url)
  );
  const results = [];
  for (const entry of catalog.sources) {
    const directory = join(output, entry.id);
    await mkdir(directory, { recursive: true });
    await rm(join(directory, 'executable.lino'), { force: true });
    await rm(join(directory, 'production-coverage.lino'), { force: true });
    await rm(join(directory, 'production-mapping.lino'), { force: true });
    const result = {
      id: entry.id,
      language: entry.language,
      edition: entry.edition ?? '',
      revision: entry.revision,
      scope: entry.scope,
      semanticLowering: 'unverified',
    };
    try {
      const inputs = new Map();
      for (const file of entry.artifacts) {
        if (generatedNames.has(file.name)) {
          throw new Error(`Reserved grammar artifact ${file.name}`);
        }
        if (inputs.has(file.name)) {
          throw new Error(`Duplicate grammar artifact ${file.name}`);
        }
        inputs.set(
          file.name,
          await artifact(file, directory, fetchResponse, token)
        );
      }
      const descriptor = await prepareGrammar(entry, inputs, directory, result);
      const workspace = createGrammarWorkspace({
        afterImport(grammar) {
          if (entry.startRule !== undefined) {
            if (!grammar.rule(entry.startRule)) {
              throw new Error(`Unknown catalog start rule ${entry.startRule}`);
            }
            grammar.start = entry.startRule;
          }
          if (entry.id === 'native-go' && entry.format === 'links') {
            correctNativeGoIdentifier(grammar, inputs.get('grammar.json'));
            result.diagnostics = {
              syntaxCorrections: [
                {
                  rule: 'identifier',
                  issue:
                    'https://github.com/link-foundation/meta-language/issues/262',
                },
              ],
            };
          }
          return grammar;
        },
      });
      const imported = workspace.import(descriptor);
      const links = workspace.export('links', { sourceId: entry.id });
      const copy = grammarEngine.parseGrammarLinks(links);
      if (
        !isDeepStrictEqual(copy.normalized(), imported.grammar.normalized())
      ) {
        throw new Error('Executable grammar round-trip changed');
      }
      await writeFile(join(directory, 'translator.LICENSE'), contributions);
      result.licenses = {
        originalContributions: 'translator.LICENSE',
        sourceGrammar: entry.license,
      };
      const coverage = await productionCoverage(entry, inputs, copy);
      result.productionCoverage = await writeProductionCoverage(
        directory,
        coverage
      );
      validateCatalogCoverage(entry, coverage.report);
      await writeFile(join(directory, 'executable.lino'), links);
      Object.assign(result, describeConversion(copy, result.lowering));
    } catch (error) {
      result.status = 'failed';
      result.error = error.message;
    }
    await writeFile(join(directory, 'source.json'), json(entry));
    await writeFile(join(directory, 'conversion.json'), json(result));
    results.push(result);
  }
  const report = {
    sources: results,
    converted: results.filter(({ status }) => status === 'converted').length,
    failed: results.filter(({ status }) => status === 'failed').length,
    incomplete: results.filter(({ status }) => status === 'incomplete').length,
    unresolved: catalog.unresolved ?? [],
  };
  await writeFile(join(output, 'report.json'), json(report));
  return report;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  try {
    const [manifest, output] = process.argv.slice(2);
    if (!manifest || !output || process.argv.length !== 4) {
      throw new Error(
        'Usage: node scripts/import-grammar-catalog.mjs <catalog.json> <output-directory>'
      );
    }
    const report = await importGrammarCatalog(
      JSON.parse(await readFile(manifest, 'utf8')),
      resolve(output),
      fetch,
      process.env.GRAMMAR_GITHUB_TOKEN
    );
    console.log(
      `${report.converted} converted; ${report.incomplete} incomplete; ${report.failed} failed; semantic lowering requires independent verification. See ${join(output, 'report.json')}`
    );
    if (report.failed || report.incomplete || report.unresolved.length) {
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
