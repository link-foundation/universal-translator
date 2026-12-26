// Languages whose statements and program layout follow a grammar of their
// own. Each dialect extends the shared parser and emitter classes and keeps
// their expressions, names and token helpers.

import { ada } from './ada.js';
import { bash } from './bash.js';
import { fortran } from './fortran.js';
import { gml } from './gml.js';
import { go } from './go.js';
import { lean } from './lean.js';
import { matlab } from './matlab.js';
import { pascal } from './pascal.js';
import { rocq } from './rocq.js';
import { ruby } from './ruby.js';
import { scalarReader } from './scalar-reader.js';
import { scalarWriter } from './scalar-writer.js';
import { scala } from './scala.js';
import { vb } from './vb.js';
import { zig } from './zig.js';
import { sql } from './sql.js';
import { objc } from './objc.js';
import { withCppLibrary } from '../cpp-library.js';
import { withBorrows, withOwnedTexts } from '../rust-texts.js';
import { withPerlStandardError } from '../standard-error.js';

export const dialects = {
  sql,
  go,
  objc,
  cpp: { emitter: withCppLibrary },
  rust: { emitter: withOwnedTexts, parser: withBorrows },
  perl: { parser: withPerlStandardError },
  ruby,
  crystal: {
    emitter: ruby.emitter,
    parser: (Base) => scalarReader(ruby.parser(Base)),
  },
  agda: { parser: scalarReader, emitter: scalarWriter },
  blood: { parser: scalarReader, emitter: scalarWriter },
  elixir: { parser: scalarReader, emitter: scalarWriter },
  kova: { parser: scalarReader, emitter: scalarWriter },
  rattle: {
    emitter: withOwnedTexts,
    parser: (Base) => scalarReader(withBorrows(Base)),
  },
  scala,
  pascal,
  fortran,
  ada,
  vb,
  bash,
  matlab,
  zig,
  lean,
  rocq,
  gml,
};
