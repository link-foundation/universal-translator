import { readTreeSitterMapping } from './tree-sitter-coverage.js';
import { rewriteSyntax } from './rewrite.js';
import { composeGrammar } from './substitutions.js';
import { mergeGrammarSyntax } from './roundtrip.js';
import { reconstructConcrete } from '../translation/concrete-syntax.js';
import {
  Grammar,
  GrammarParseError,
  createGrammarParser,
  grammarEmitter,
  grammarImporter,
  mergeGrammars,
  parseGrammarLinks,
  renderGrammarLinks,
} from './engine.js';
import { grammarConcrete, sourceNode } from './concrete.js';

const stages = [
  'beforeImport',
  'afterImport',
  'beforeCompile',
  'afterParse',
  'beforeExport',
  'afterExport',
];
const asList = (value) =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];
const limits = {
  maxDepth: 256,
  stepLimit: 1_000_000,
  memoLimit: 100_000,
  memoryLimit: 200_000,
};

function text(value, role) {
  if (typeof value !== 'string' || /\p{Surrogate}/u.test(value)) {
    throw new TypeError(`Expected ${role} as Unicode text`);
  }
  return value;
}

function checkedGrammar(value) {
  if (!(value instanceof Grammar)) {
    throw new TypeError('A grammar transform must return a Grammar');
  }
  return value;
}

function exporter(format) {
  return format === 'links'
    ? (grammar) => ({
        source: renderGrammarLinks(grammar),
        report: { lossy: [] },
      })
    : grammarEmitter(format);
}

function validateHooks(hooks) {
  for (const [stage, callbacks] of Object.entries(hooks)) {
    if (stage !== 'trace' && !stages.includes(stage)) {
      throw new Error(`Unknown grammar stage ${stage}`);
    }
    if (asList(callbacks).some((callback) => typeof callback !== 'function')) {
      throw new TypeError(`Grammar stage ${stage} needs functions`);
    }
  }
}

function readGrammar(workspace, source, options, lower) {
  const result = workspace.parse(source, options);
  if (!result.ok) {
    throw new GrammarParseError(result.rejection);
  }
  const tree = lower(result.tree, {
    source,
    syntax: result.syntax,
    node: (kind, fields, range) => sourceNode(source, kind, fields, range),
  });
  if (!tree || tree.kind !== 'SourceProgram' || !Array.isArray(tree.items)) {
    throw new TypeError(
      'A grammar reader must return a SourceProgram with items'
    );
  }
  return { ...tree, language: result.syntax.language, syntax: result.syntax };
}

function parserDecorator(workspace, readers, options = {}) {
  return (next) => (source, syntax) => {
    const lower = readers[syntax.id];
    return lower
      ? workspace.read(source, { ...options, language: syntax.id }, lower)
      : next(source, syntax);
  };
}

function provenance(ids, get) {
  return ids.map((id) => {
    const { revision, url } = get(id);
    return { id, revision, url };
  });
}

function mergedGroup(groups, language, edition) {
  const group = groups.find(
    (entry) => entry.language === language && entry.edition === edition
  );
  if (!group) {
    throw new Error(`No imported grammar for ${language}@${edition}`);
  }
  return group;
}

/** Import, update and execute grammars without discarding their provenance. */
export function createGrammarWorkspace(hooks = {}) {
  return buildWorkspace(hooks).workspace;
}

function prepareGrammar(group, options, get, run) {
  const context = {
    ...options,
    language: group.language,
    provenance: provenance(group.sources, get),
  };
  const grammar = checkedGrammar(run('beforeCompile', group.grammar, context));
  const mapping =
    options?.mapping === undefined
      ? undefined
      : readTreeSitterMapping(
          { name: group.language, rules: Object.fromEntries(grammar.rules) },
          options.mapping
        );
  const parser = createGrammarParser(grammar, {
    ...limits,
    ...options?.limits,
    resolveGrammar: (id) => get(id).grammar,
  });
  return (source) => {
    text(source, 'source');
    const outcome = run('afterParse', parser.parseTree(source), {
      ...context,
      source,
    });
    return {
      ...outcome,
      syntax: grammarConcrete(
        source,
        group.language,
        outcome,
        context.provenance.map((entry) => ({ ...entry })),
        mapping
      ),
    };
  };
}

function buildWorkspace(hooks) {
  validateHooks(hooks);
  const sources = new Map();
  let previous;
  const run = (stage, value, context) => {
    hooks.trace?.(stage, context);
    return asList(hooks[stage]).reduce(
      (current, hook) => hook(current, context),
      value
    );
  };
  const get = (id) => {
    const entry = sources.get(id);
    if (!entry) {
      throw new Error(`Unknown grammar source ${id}`);
    }
    return entry;
  };
  const merge = (options = {}) => {
    previous = mergeGrammars([...sources.values()], { ...options, previous });
    return previous;
  };
  const select = ({ language, edition = '', sourceId } = {}) => {
    if (sourceId) {
      const entry = get(sourceId);
      return {
        grammar: entry.grammar,
        language: entry.language,
        sources: [entry.id],
      };
    }
    return mergedGroup(merge().groups, language, edition);
  };
  const prepare = (options) =>
    prepareGrammar(select(options), options, get, run);
  const workspace = {
    import(descriptor) {
      const { id, language, format } = descriptor;
      if (!id || !language || id.includes(':')) {
        throw new Error(
          'A grammar source needs an id without colon and a language'
        );
      }
      const importer =
        format === 'links' ? parseGrammarLinks : grammarImporter(format);
      if (!importer) {
        throw new Error(`Unsupported grammar format ${format}`);
      }
      const context = {
        ...descriptor,
        edition: descriptor.edition ?? '',
        precedence: descriptor.precedence ?? 0,
      };
      const source = text(
        run('beforeImport', text(descriptor.source, 'grammar source'), context),
        'transformed grammar source'
      );
      const grammar = checkedGrammar(
        run('afterImport', importer(source), context)
      );
      const entry = Object.freeze({
        ...context,
        importedSource: source,
        grammar,
      });
      // An invalid update never replaces the last successfully imported value.
      sources.set(id, entry);
      return entry;
    },
    update(id, patch) {
      return workspace.import({ ...get(id), ...patch, id });
    },
    async refresh(id, load) {
      const entry = get(id);
      const patch = await load({ ...entry });
      return workspace.update(
        id,
        typeof patch === 'string' ? { source: patch } : patch
      );
    },
    remove(id) {
      get(id);
      sources.delete(id);
    },
    sources: () => [...sources.values()],
    merge,
    compose(document, { language, edition = '' }) {
      return composeGrammar(select({ language, edition }), document);
    },
    grammar: (options) => select(options).grammar,
    parse(source, options) {
      return prepare(options)(source);
    },
    rewriteSyntax(source, options) {
      return rewriteSyntax(prepare(options), source, options);
    },
    export(format, options) {
      const emitter = exporter(format);
      if (!emitter) {
        throw new Error(`Unsupported grammar format ${format}`);
      }
      const context = { ...options, format };
      const grammar = checkedGrammar(
        run('beforeExport', select(options).grammar, context)
      );
      const result = emitter(grammar);
      if (result.report.lossy.length) {
        throw new Error(
          `Grammar conversion would lose: ${result.report.lossy.join('; ')}`
        );
      }
      return text(
        run('afterExport', result.source, context),
        'exported grammar'
      );
    },
    read(source, options, lower) {
      return readGrammar(workspace, source, options, lower);
    },
    decorateParser(readers, options = {}) {
      return parserDecorator(workspace, readers, options);
    },
  };
  return { workspace, prepare };
}

/** Recompile each independent grammar from Links and replay its CST. */
export function createGrammarRoundTrip(descriptors, options = {}) {
  const { workspace: original, prepare: compileOriginal } = buildWorkspace({});
  const { workspace: restored, prepare: compileRestored } = buildWorkspace({});
  const links = new Map();
  const edition = descriptors[0]?.edition ?? '';
  for (const descriptor of descriptors) {
    if (
      descriptor.language !== descriptors[0].language ||
      (descriptor.edition ?? '') !== edition
    ) {
      throw new Error('Expected grammars for the same language and edition');
    }
    const { id } = descriptor;
    if (links.has(id)) {
      throw new Error(`Duplicate grammar source ${id}`);
    }
    original.import(descriptor);
    const serialized = original.export('links', { sourceId: id });
    links.set(id, serialized);
    restored.import({ ...descriptor, format: 'links', source: serialized });
  }
  const parsers = descriptors.map(({ id }) => {
    const selection = { sourceId: id, limits: options };
    const parse = compileOriginal(selection);
    const replay = compileRestored(selection);
    return (source) => {
      const before = parse(source);
      if (!before.ok) {
        throw new GrammarParseError(before.rejection);
      }
      const after = replay(reconstructConcrete(before.syntax));
      if (!after.ok) {
        throw new GrammarParseError(after.rejection);
      }
      if (
        ['children', 'productions', 'errors'].some(
          (key) =>
            JSON.stringify(before.syntax[key]) !==
            JSON.stringify(after.syntax[key])
        )
      ) {
        throw new Error(`Links changed the concrete syntax for ${id}`);
      }
      return after.syntax;
    };
  });
  return (source) => {
    const readings = parsers.map((parse) => parse(source));
    return {
      links: new Map(links),
      syntax: { ...mergeGrammarSyntax(readings), edition },
    };
  };
}

export function roundTripGrammars(descriptors, source, options = {}) {
  return createGrammarRoundTrip(descriptors, options)(source);
}
