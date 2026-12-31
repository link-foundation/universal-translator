#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { binaries } from './fixture-binaries.mjs';
import greeting from '../../examples/rosetta/19.json' with { type: 'json' };
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { probeProblems } from '../../scripts/check-rosetta.mjs';

// The independently written Hello world/Text programs supply the native
// output statements. No translator output participates in fixture generation.
const escape = '\x1b';
const csi = `${escape}[`;
// Use character names for punctuation, SPACE and DEL so every cell is
// unambiguous in plain text and no delimiter needs language-specific escapes.
function asciiTable() {
  const punctuation = new Map([
    [
      32,
      [
        'SPACE',
        'EXCLAMATION MARK',
        'QUOTATION MARK',
        'NUMBER SIGN',
        'DOLLAR SIGN',
        'PERCENT SIGN',
        'AMPERSAND',
        'APOSTROPHE',
        'LEFT PARENTHESIS',
        'RIGHT PARENTHESIS',
        'ASTERISK',
        'PLUS SIGN',
        'COMMA',
        'HYPHEN-MINUS',
        'FULL STOP',
        'SOLIDUS',
      ],
    ],
    [
      58,
      [
        'COLON',
        'SEMICOLON',
        'LESS-THAN SIGN',
        'EQUALS SIGN',
        'GREATER-THAN SIGN',
        'QUESTION MARK',
        'COMMERCIAL AT',
      ],
    ],
    [
      91,
      [
        'LEFT SQUARE BRACKET',
        'REVERSE SOLIDUS',
        'RIGHT SQUARE BRACKET',
        'CIRCUMFLEX ACCENT',
        'LOW LINE',
        'GRAVE ACCENT',
      ],
    ],
    [
      123,
      [
        'LEFT CURLY BRACKET',
        'VERTICAL LINE',
        'RIGHT CURLY BRACKET',
        'TILDE',
        'DELETE',
      ],
    ],
  ]);
  const cells = Array.from({ length: 96 }, (_, i) =>
    String.fromCharCode(i + 32)
  );
  for (const [first, names] of punctuation) {
    cells.splice(first - 32, names.length, ...names);
  }
  const column = (i) => `${String(i + 32).padStart(3)}  ${cells[i]}`;
  return Array.from(
    { length: 48 },
    (_, i) => `${column(i).padEnd(27)}${column(i + 48)}`
  ).join('\n');
}

// Orthographic projection along +z. A sphere is the zero-major-radius
// case of the same circular profile. Sample twice per horizontal unit
// for terminal cells that are twice as tall as they are wide.
function shadedSurface(major, minor) {
  const radius = major + minor;
  const shades = '.:-=+*#';
  const rows = [];
  for (let y = -radius; y <= radius; y++) {
    let line = '';
    for (let x = -radius; x <= radius; x += 0.5) {
      const radial = Math.hypot(x, y);
      const distance = radial - major;
      if (Math.abs(distance) > minor) {
        line += ' ';
        continue;
      }
      const z = Math.sqrt(minor ** 2 - distance ** 2);
      const scale = radial ? distance / radial : 0;
      // Unit normal dotted with the unit light direction (-1,-2,2)/3.
      const light = (2 * z - scale * (x + 2 * y)) / (3 * minor);
      line += shades[Math.round(Math.max(0, light) * (shades.length - 1))];
    }
    rows.push(line.trimEnd());
  }
  return rows.join('\n');
}

const tasks = [
  [5908, 414173, `${csi}2J${csi}H`],
  [5909, 420338, `${csi}6;3HHello`],
  [5994, 415095, '\x07'],
  [6076, 420915, `${csi}?25l${csi}?25h`],
  [6077, 415091, '£'],
  [6078, 415093, `${csi}7mreverse${csi}0m normal`],
  // Oblique projection. Each model unit spans four columns horizontally,
  // two rows vertically, or two columns and one row on the receding axis.
  [
    6439,
    419314,
    [
      '    +---------------+',
      '  /.............../ |',
      '+---------------+:::|',
      '|               |:::|',
      '|               |:::|',
      '|               |:::|',
      '|               |:::+',
      '|               | /',
      '+---------------+',
    ].join('\n'),
  ],
  [
    6452,
    417742,
    [
      '   ++++++++++      ++++++++++',
      '  /::::::::/|     /::::::::/|',
      ' /::::::::/ |    /::::::::/ |',
      '##########  |   ##########  |',
      '## |     | /    ## |    ##  |',
      '## |  +++++++   ## |    ##  |',
      '## | /:::::/|   ## |    ##  |',
      '## |/:::::/ |   ## |    ##  |',
      '##  ######  |   ## |    ##  |',
      '## +++++##  |   ## +++++##  |',
      '##/:::::##  /   ##/:::::##  /',
      '##::::::## /    ##::::::## /',
      '##########/     ##########/',
    ].join('\n'),
  ],
  // Return home before the implicit line feed so even a full display
  // cannot scroll. DECSET 1049 saves the normal screen and cursor state.
  [6803, 413246, `${csi}?1049h${csi}2J${csi}Htemporary${csi}?1049l${csi}H`],
  [6812, 417253, shadedSurface(0, 8)],
  [7349, 420483, 'Å A\u030a Ελληνικά 東京 🌍'],
  // Position away from the edges for all four relative movements.
  // VT terminals clamp oversized absolute coordinates to the display.
  [
    7396,
    416084,
    ['2;2H', 'D', 'C', 'A', 'B', '1G', '9999G', 'H', '9999;9999H', 'H']
      .map((command) => csi + command)
      .join(''),
  ],
  [
    7753,
    417718,
    `${
      [31, 32, 33, 34, 35, 36].map((n) => `${csi + n}mcolour`).join(' ') + csi
    }0m`,
  ],
  [12043, 419391, asciiTable()],
  [21840, 417254, shadedSurface(7, 3)],
  [
    21846,
    420692,
    [
      '            *',
      '         *.....*',
      '      *...........*',
      '   *.................*',
      '*.......................*',
      ' ++*.................*##',
      '  ++++*...........*####',
      '   ++++++*.....*######',
      '    ++++++++*########',
      '     +++++++|#######',
      '      ++++++|######',
      '       +++++|#####',
      '        ++++|####',
      '         +++|###',
      '          ++|##',
      '           +|#',
      '            *',
    ].join('\n'),
  ],
  [
    22292,
    417255,
    [
      '            |',
      '            |',
      '           =+=',
      '            |',
      '           [I]',
      '           [I]',
      '          _[I]_',
      '         |:|I|:|',
      '        _|:|I|:|_',
      '       |:|:|I|:|:|',
      '      _|:|:|I|:|:|_',
      '     |:|:|:|I|:|:|:|',
      '     |:|:|:|I|:|:|:|',
      '     |:|:|:|I|:|:|:|',
      '     |:|:|:|I|:|:|:|',
      '     |:|:|:|I|:|:|:|',
      '    _|:|:|:|I|:|:|:|_',
      '   |:|:|:|:|I|:|:|:|:|',
      '  _|:|:|:|:|I|:|:|:|:|_',
      ' |:|:|:|:|:|I|:|:|:|:|:|',
      ' |:|:|:|:|:|I|:|:|:|:|:|',
      '_|_|_|_|_|_[ ]_|_|_|_|_|_',
    ].join('\n'),
  ],
];

function moduleText(bytes) {
  return `(module
  (import "env" "print_text" (func $print (param i32 i32)))
  (import "env" "print_newline" (func $newline))
  (memory (export "memory") 1)
  (data (i32.const 16) "${bytes}")
  (func (export "main")
    i32.const 16
    i32.const ${bytes.length / 3}
    call $print
    call $newline
  )
)
`;
}

// Use one statement per row in languages without multiline literals.
// Keep the bytes of a single string for the machine data sections.
function outputLines(id, template, message) {
  const marker = 'Hello world!';
  if (!message.includes('\n') || id === 'rocq') {
    return template.replace(marker, message);
  }
  if (id === 'nasm') {
    return template.replace(marker, message.replaceAll('\n', '", 10, "'));
  }
  if (
    [
      'arm64',
      'gas',
      'jvm',
      'cil',
      'lean',
      'swift@1',
      'lua',
      'lua@5.1',
      'nim',
      'zig',
      'typescript',
      'dart',
    ].includes(id)
  ) {
    return template.replace(marker, message.replaceAll('\n', '\\n'));
  }
  const rows = message.split('\n');
  return template
    .split('\n')
    .flatMap((line) =>
      line.includes(marker)
        ? rows.map((row) => line.replace(marker, row))
        : [line]
    )
    .join('\n');
}

function independentSources(message) {
  const sources = {};
  const bytes = Buffer.from(message);
  const encoded = Array.from(
    bytes,
    (byte) => `\\${byte.toString(16).padStart(2, '0')}`
  ).join('');
  const alias = {
    'csharp@5': 'csharp',
    'lua@5.1': 'lua',
    'php@5': 'php',
    'python@3.5': 'python',
    'python@3.12': 'python',
    'python@3.13': 'python',
    'scala@2.9': 'scala',
  };
  for (const [id, program] of Object.entries(greeting.sources)) {
    const template = greeting.sources[alias[id]] ?? program;
    if (template.includes('Hello world!')) {
      sources[id] = outputLines(id, template, message);
    }
  }
  sources['javascript@es5'] = outputLines(
    'javascript@es5',
    'console.log("Hello world!");\n',
    message
  );
  sources.llvm = greeting.sources.llvm
    .replace('[13 x i8]', `[${bytes.length + 1} x i8]`)
    .replace('Hello world!', encoded);
  sources.wat = moduleText(encoded);
  if (message.includes(escape) || message.includes('\x07')) {
    const octal = Array.from(
      bytes,
      (v) => `\\${v.toString(8).padStart(3, '0')}`
    );
    // Spell terminal controls explicitly in Ada and Zig strings.
    // Keep a leading string operand in Ada even for a lone BEL.
    sources.ada = sources.ada
      .replace('\n', '\nwith Ada.Characters.Latin_1;\n')
      .replaceAll(escape, '" & Ada.Characters.Latin_1.ESC & "')
      .replaceAll('\x07', '" & Ada.Characters.Latin_1.BEL & "')
      .replaceAll(' & "");', ');');
    sources.zig = sources.zig
      .replaceAll(escape, '\\x1b')
      .replaceAll('\x07', '\\x07');
    for (const id of ['swift', 'swift@1']) {
      sources[id] = sources[id]
        .replaceAll(escape, '\\u{1b}')
        .replaceAll('\x07', '\\u{7}');
    }
    sources.sql = `.print "${octal.join('')}"\n`;
  }
  if (bytes.length !== message.length) {
    sources['python@2'] = `# coding: utf-8\n${sources['python@2']}`;
  }
  return sources;
}

const catalog = await readCatalog();
const pages = process.argv.slice(2).filter((arg) => arg !== '--check');
assert.ok(
  pages.every((id) => tasks.some(([page]) => String(page) === id)),
  'Expected terminal task IDs'
);
for (const [pageid, revision, message] of tasks) {
  if (pages.length && !pages.includes(String(pageid))) {
    continue;
  }
  const task = catalog.find((t) => t.pageid === pageid);
  const sources = independentSources(message);
  const contract = {
    revision,
    source: message
      .split('\n')
      .map((line) => `console.log("${line}");\n`)
      .join(''),
    sources,
    runs: [{ stdout: `${message}\n` }],
    binaries: await binaries(sources),
  };
  assert.deepEqual(probeProblems(contract, task), []);
  const path = new URL(
    `../../examples/rosetta/${pageid}.json`,
    import.meta.url
  );
  if (process.argv.includes('--check')) {
    assert.deepEqual(JSON.parse(await readFile(path)), contract);
  } else {
    await writeFile(path, `${JSON.stringify(contract, null, 2)}\n`);
  }
  console.log(pageid, task.title);
}
