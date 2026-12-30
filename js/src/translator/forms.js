// Explicit forms are serializable, including source layout by default.
// Legacy toMeta calls keep the typed tree with non-enumerable layout.
import {
  dictionaryMeta,
  materializeMeta,
  retainLayout,
} from '../meta/source-layout.js';
import { generalize } from '../meta/library.js';
import { markImprecision } from '../meta/imprecision.js';

// Internal path for writing a tree already typed by this translator.
export const writeTyped = Symbol('writeTyped');

export function metaForms({
  toMeta,
  parseMeta,
  understand,
  adapt,
  write,
  complete,
}) {
  return {
    toMeta(text, from, options) {
      if (options?.form === 'specialized') {
        const { syntax, ...tree } = parseMeta(text, from);
        return materializeMeta(retainLayout(tree, text, from, syntax), options);
      }
      if (options?.form !== undefined && options.form !== 'generalized') {
        throw new Error(`Unknown Meta form ${options.form}`);
      }
      const program = toMeta(text, from);
      if (options?.form === 'generalized') {
        return materializeMeta(generalize(program), options);
      }
      return options ? materializeMeta(program, options) : program;
    },
    generalizeMeta(parsed, options) {
      if (parsed.kind !== 'SourceProgram' || !parsed.language) {
        throw new Error('Expected a specialized SourceProgram');
      }
      const syntax = parsed.layout?.syntax;
      const typed = markImprecision(understand(dictionaryMeta(parsed)));
      const tree = generalize(typed);
      if (syntax) {
        retainLayout(tree, undefined, parsed.language, syntax);
      }
      return materializeMeta(tree, options);
    },
    specializeMeta(meta, to, options = {}) {
      const from = options.from ?? meta.layout?.syntax?.language;
      const typed = complete(meta, to, from);
      return adapt(typed, to, { ...options, from: from ?? to });
    },
    emitMeta(meta, to, options = {}) {
      return write(meta, to, options.from, options);
    },
  };
}
