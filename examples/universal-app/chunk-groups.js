// One 1.2 MB bundle made Vite warn on every build. Each group below is
// below the 500 kB warning limit and changes on its own schedule, so a
// browser keeps the others cached across releases. A group must not import
// a group that imports it back (Vite warns about a circular chunk): the
// machine backends import the formal and ontology chunks. Their language
// descriptions, I/O operation definitions and signed range analysis are shared
// with the grammar rules and the lifting stage.
// Runtime graphs and ontology sources are independent, data-only chunks.
// Natural imports meta and source records too, so it has a chunk of its own,
// and its generated vocabulary data one more. Source records depend only on
// each other, allowing parsers and writers to share their positions. Prose
// readings and code detection both read corpus frequencies from a shared chunk.
const chunkGroups = [
  ['interface-locales', /[\\/]src[\\/]locales[\\/][^\\/]+\.lino\?raw$/],
  ['react', /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/],
  [
    'ui-components',
    /[\\/]node_modules[\\/](@link-foundation[\\/]ui-components|@floating-ui)[\\/]/,
  ],
  [
    'ui',
    /[\\/]node_modules[\\/](@link-foundation[\\/]ui-[^\\/]+|@material)[\\/]/,
  ],
  ['links-notation', /[\\/]node_modules[\\/](links-notation|lino-i18n)[\\/]/],
  [
    'translator-source',
    /[\\/]js[\\/]src[\\/]translation[\\/](comment-syntax|concrete-syntax|source-syntax|source-origins|source-spans)\.js$/,
  ],
  [
    // Layout identifies generated runtime headings. Keep its dependency
    // on formal operations out of the source records used by the ontology.
    'translator-layout',
    /[\\/]js[\\/]src[\\/]translation[\\/](emission-map|layout)\.js$/,
  ],
  [
    'translator-machine',
    /[\\/]js[\\/]src[\\/]formal[\\/](machine(?:-(?!(?:targets|io|stepped-range|power)\.)[^\\/]+)?|lowering)\.js$/,
  ],
  ['translator-runtime-data', /[\\/]data[\\/]runtime[\\/].*\.json$/],
  [
    'translator-formal-data',
    /[\\/]js[\\/]src[\\/]meta[\\/]ontology-sources\.js$/,
  ],
  ['translator-ontology', /[\\/]js[\\/]src[\\/]meta[\\/]/],
  // Keep syntax tables, number handling and runtime headers with the lexer.
  // They depend on each other and on metadata, never on the parsers.
  [
    'translator-lexer',
    /[\\/]js[\\/]src[\\/]formal[\\/](lexer(?:[\\/][^\\/]+)?|languages|machine-targets|versions|numbers|power|rattle-macros|rocq-runtime|dialects[\\/]objc)\.js$/,
  ],
  // SQLite readers and writers can share the dialect registry chunk.
  [
    'translator-dialects',
    /[\\/]js[\\/]src[\\/]formal[\\/](parser|emitter|c-macros|rattle-(?:contracts|blocks)|function-forms|c-array-(?:lengths|storage)|(?:array|evaluation|exception|function|question|record|source)-parser|(?:objpak|query|record)-writer|regex-(?:operations|sql|lowering)|sqlite-[^\\/]+|dialects[\\/](?!objc\.)[^\\/]+)\.js$/,
  ],
  ['translator-formal', /[\\/]js[\\/]src[\\/]formal[\\/]/],
  [
    'translator-corpus',
    /[\\/]js[\\/]src[\\/]translation[\\/]corpus-frequencies\.js$/,
  ],
  [
    'natural-vocabulary',
    /[\\/]js[\\/]src[\\/]natural[\\/]sources-vocabulary\.js$/,
  ],
  ['translator-natural', /[\\/]js[\\/]src[\\/]natural[\\/]/],
  ['translator', /[\\/]js[\\/]src[\\/]/],
];

export function chunkFor(id) {
  const natural = /[\\/]data[\\/]natural[\\/]([\w-]+)\.lino\?raw$/u.exec(id);
  if (natural) {
    if (natural[1] === 'vocabulary') {
      return 'natural-vocabulary';
    }
    return natural[1] < 'k' ? 'natural-a-j' : 'natural-k-z';
  }
  const reader = /[\\/]rust-python-([01])\.json$/u.exec(id);
  if (reader) {
    return `rust-python-${reader[1]}`;
  }
  // The skin data stays in the lazy theme-files chunk.
  if (/theme-files\.js$|ui-themes[\\/]themes[\\/]/.test(id.split('?')[0])) {
    return undefined;
  }
  return chunkGroups.find(([, pattern]) => pattern.test(id))?.[0];
}
